"""One public page per job. Never send role, interview or candidate data."""
import ipaddress
import re
import socket
import ssl
from http.client import HTTPSConnection
from urllib.parse import urlsplit

import scrapy
from protego import Protego
from scrapy.http import HtmlResponse
from scrapy.utils.defer import maybe_deferred_to_future
from twisted.internet.threads import deferToThread

from .settings import USER_AGENT


def target(page):
    if not isinstance(page, str) or len(page) > 250 or not page.isascii():
        raise ValueError("Invalid page")
    url = urlsplit(page)
    host = url.hostname or ""
    if (
        url.scheme != "https"
        or page != f"https://{host}{url.path}"
        or not re.fullmatch(r"(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}", host)
        or host.endswith((".local", ".internal", ".localhost", ".test", ".onion", ".arpa", ".home", ".example", ".invalid"))
        or not re.fullmatch(r"/(?:[\w-]{1,48}(?:/[\w-]{1,48}){0,3}/?)?", url.path)
        or re.search(r"(?:^|[/_-])(?:token|secret|password|key|oauth|invite|verify)(?:[/_-]|$)", url.path, re.I)
        or re.search(r"/(?:admin|login|profile|account|auth|reset|invite|private|api|i)(?:/|$)", url.path, re.I)
    ):
        raise ValueError("Only public company pages are allowed")
    return host, url.path


def resolve(host):
    # Reject mixed public/private replies and pin the validated IPv4 address for
    # both requests. Keep TLS SNI, certificate verification and Host on the domain.
    answers = socket.getaddrinfo(host, 443, socket.AF_INET, socket.SOCK_STREAM)
    ips = [ipaddress.IPv4Address(item[4][0]) for item in answers]
    if not ips or any(not ip.is_global or ip.is_multicast or ip.is_reserved for ip in ips):
        raise ValueError("Non-public address")
    return str(ips[0])


class PinnedHTTPS(HTTPSConnection):
    def __init__(self, host, ip):
        super().__init__(host, timeout=7, context=ssl.create_default_context())
        self.ip = ip

    def connect(self):
        raw = socket.create_connection((self.ip, 443), timeout=self.timeout)
        try:
            self.sock = self._context.wrap_socket(raw, server_hostname=self.host)
        except Exception:
            raw.close()
            raise


def download(host, ip, path, limit):
    connection = PinnedHTTPS(host, ip)
    try:
        connection.request("GET", path, headers={"User-Agent": USER_AGENT, "Accept-Encoding": "identity"})
        response = connection.getresponse()
        data = response.read(limit + 1)
        if len(data) > limit or response.getheader("Content-Encoding", "identity") != "identity":
            raise ValueError("Unsupported response")
        return response.status, response.headers.get_content_type(), data
    finally:
        connection.close()


def read_page(page):
    host, path = target(page)
    ip = resolve(host)
    status, _, robots = download(host, ip, "/robots.txt", 512_000)
    if status == 200:
        rules = Protego.parse(robots.decode("utf-8-sig", "replace"))
        if not rules.can_fetch(page, USER_AGENT):
            raise ValueError("Page disallowed by robots.txt")
    elif status not in (404, 410):
        raise ValueError("Could not verify robots.txt")
    status, mime, body = download(host, ip, path, 1_500_000)
    if status != 200 or mime != "text/html":
        raise ValueError("Expected a public HTML page without redirects")
    doc = HtmlResponse(url=page, body=body)
    sections = doc.css("main, [role=main]") or doc.css("body")
    lines = []
    for block in sections.css("p, li, h1, h2, h3, dd, blockquote"):
        if block.xpath("ancestor-or-self::*[self::nav or self::footer or self::form or self::aside or @hidden or @aria-hidden='true']"):
            continue
        text = " ".join(block.xpath(".//text()[not(ancestor::script or ancestor::style or ancestor::noscript)]").getall())
        line = " ".join(text.split())
        if 25 <= len(line) <= 2000 and not re.search(r"@|(?:\d[ +().-]*){10,}", line):
            lines.append(line)
    if not lines:
        # JavaScript shells often publish only a description in their HTML.
        for value in doc.css('meta[name="description"]::attr(content), meta[property="og:description"]::attr(content)').getall():
            if 25 <= len(value) <= 2000 and not re.search(r"@|(?:\d[ +().-]*){10,}", value):
                lines.append(value.strip())
    return {"url": page, "text": "\n".join(dict.fromkeys(lines))[:30000]}


class CompanyPage(scrapy.Spider):
    name = "company_page"

    # Bootstrap without an outgoing Scrapy download. The worker implements
    # robots and the two pinned TLS requests, including on older cloud stacks.
    start_urls = ["data:text/plain,ready"]

    async def parse(self, response):
        yield await maybe_deferred_to_future(deferToThread(read_page, self.page))
