import unittest
from unittest.mock import patch

from flexhire_pages.spider import read_page, resolve, target


class CompanyPageTest(unittest.TestCase):
    url = "https://example.org/about"

    def test_public_only(self):
        for page in ["http://example.org/", "https://localhost/", "https://127.0.0.1/",
                     "https://a.test/", "https://admin@example.org/", self.url+"?key=x",
                     self.url+"/login", self.url+"/../a", self.url+"#note"]:
            with self.assertRaises(ValueError):
                target(page)

    def test_rebinding(self):
        for unsafe in ["10.0.0.1", "127.0.0.3", "169.254.169.254", "100.64.0.1", "224.0.0.1"]:
            replies = [(0, 0, 0, "", (ip, 443)) for ip in ["8.8.8.8", unsafe]]
            with patch("socket.getaddrinfo", return_value=replies), self.assertRaises(ValueError):
                resolve("example.org")

    @patch("flexhire_pages.spider.resolve", return_value="8.8.8.8")
    @patch("flexhire_pages.spider.download")
    def test_denied_robots(self, fetch, _):
        fetch.return_value = (200, "text/plain", b"User-agent: *\nDisallow: /about")
        with self.assertRaises(ValueError):
            read_page(self.url)
        self.assertEqual(fetch.call_count, 1)

    @patch("flexhire_pages.spider.resolve", return_value="8.8.8.8")
    @patch("flexhire_pages.spider.download")
    def test_single_page(self, fetch, _):
        facts = b"We build reliable software for payment retries."
        fetch.side_effect = [(404, "", b""), (200, "text/html", b"<main><p>"+facts+b"<script>bad</script></p><p>Demo contact person someone@example.com</p></main>")]
        self.assertEqual(read_page(self.url), {"url": self.url, "text": facts.decode()})
        self.assertEqual(fetch.call_count, 2)

    @patch("flexhire_pages.spider.resolve", return_value="8.8.8.8")
    @patch("flexhire_pages.spider.download")
    def test_javascript_shell(self, fetch, _):
        description = b"We run structured interviews by voice or text."
        fetch.side_effect = [(404, "", b""), (200, "text/html", b'<html><head><meta name="description" content="'+description+b'"></head><body></body></html>')]
        self.assertEqual(read_page(self.url)["text"], description.decode())

    @patch("flexhire_pages.spider.resolve", return_value="8.8.8.8")
    @patch("flexhire_pages.spider.download")
    def test_no_redirect(self, fetch, _):
        fetch.side_effect = [(404, "", b""), (302, "text/html", b"")]
        with self.assertRaises(ValueError):
            read_page(self.url)


if __name__ == "__main__":
    unittest.main()
