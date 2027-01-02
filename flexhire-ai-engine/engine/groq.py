"""Server-side Groq adapter for the local interview planner."""
import json
import math
import threading
from contextlib import nullcontext
from functools import lru_cache
from collections import deque
import re
import time
import httpx
from engine import gemini, assessment_wait

URL = "https://api.groq.com/openai/v1/chat/completions"
MODEL = "openai/gpt-oss-120b"
LABEL = "Groq · GPT-OSS 120B"


@lru_cache(maxsize=1)
def assessment_client():
    # Reuse TLS connections. Authorization is supplied per request only.
    return httpx.Client(timeout=httpx.Timeout(6,connect=2),trust_env=False,
                        limits=httpx.Limits(max_connections=2,max_keepalive_connections=2,
                                            keepalive_expiry=45))


# Local burst control. Provider headers remain authoritative for shared accounts.
usage = deque()
guard = threading.Lock()
blocked_until = 0.0

def reserve():
    with guard:
        now=time.monotonic()
        while usage and now-usage[0]>=60:
            usage.popleft()
        until=max(blocked_until,usage[0]+60 if len(usage)>=10 else 0)
        if until>now:
            raise ValueError(f"Groq limit reached. Retry in {math.ceil(until-now)} seconds or add questions manually.")
        usage.append(now)

def key():
    return gemini.key("STUDIO_GROQ_KEY") or gemini.key("GROQ_API_KEY")


def request(system, data, schema, limit, temperature):
    global blocked_until
    token = key()
    if not token:
        raise ValueError("Groq is not configured.")
    text = json.dumps(data, ensure_ascii=False)
    if token in text or re.search(r"gsk_[\w-]{16,}|AQ\.[\w-]{25,}|AIza[\w-]{30,}|gh[pousr]_[\w]{25,}|-----BEGIN .*PRIVATE KEY|sk-[\w-]{24,}", text):
        raise ValueError("Remove credentials from the draft before retrying.")
    # Fully required schemas allow constrained generation. ActionPlan has optional fields.
    constrained = schema.get("title") in {"Batch","MixedBatch","Quiz","Critique","Classification","Decision","Proposal","Choices","Recommendation","Assessment"}
    constrained = constrained or schema.get("title") == "Verdicts"
    payload = {
        "model": MODEL,
        "messages": [{"role": "system", "content": system},
                     {"role": "user", "content": text}],
        "response_format": {"type": "json_schema", "json_schema": {
            "name": "studio_result", "strict": constrained, "schema": schema}},
        "temperature": temperature,
        "reasoning_effort": "low",
        "max_completion_tokens": max(1500, limit + 900),
    }
    stats = gemini.metrics.get()
    # A live answer blocks the candidate. Keep longer retries for authoring only.
    live = schema.get("title") == "Assessment"
    with (nullcontext(assessment_client()) if live else httpx.Client(timeout=40,trust_env=False)) as client:
        for attempt in range(3):
            if stats is not None:
                stats["calls"] += 1
                stats["retries"] += int(attempt > 0)
            reserve()
            try:
                res = client.post(URL, headers={"Authorization": "Bearer " + token}, json=payload)
            except (httpx.ConnectError, httpx.ConnectTimeout):
                if not live and attempt < 2:
                    time.sleep(2**attempt)
                    continue
                raise ValueError("Groq connection interrupted. Check your network and retry.") from None
            except httpx.TimeoutException:
                raise ValueError("Groq timed out. Your draft is safe. Retry this request.") from None
            except httpx.HTTPError:
                raise ValueError("Groq connection interrupted. Retry when online.") from None
            if res.status_code == 429 or res.status_code >= 500:
                delay = res.headers.get("retry-after", "")
                match = re.fullmatch(r"(\d{1,8}(?:\.\d+)?)s?", delay.strip())
                seconds = math.ceil(float(match[1])) if match else 0
                wait = max(2**attempt, seconds)
                if not live and attempt < 2 and wait <= 8:
                    time.sleep(wait)
                    continue
                if res.status_code == 429:
                    if seconds:
                        with guard:blocked_until=max(blocked_until,time.monotonic()+seconds)
                    hint = f"in {seconds} seconds" if seconds else "later"
                    raise ValueError(f"Groq limit reached. Retry {hint} or add questions manually.")
                raise ValueError("Groq service is temporarily unavailable. Retry later.")
            if res.status_code in (401,403):
                raise ValueError("Check your Groq key and project access.")
            if res.status_code == 400 and "json_validate_failed" in res.text:
                end = assessment_wait.deadline.get()
                if live and not attempt and end is not None and end - time.monotonic() > 0.65:
                    # Do not replay the same rejected structured generation.
                    # The caller still validates every field and both reference IDs.
                    payload["response_format"] = {"type":"json_object"}
                    payload["messages"][0]["content"] += (
                        " Return one JSON object matching the following schema exactly. "
                        "Use short verbatim excerpts. Limit detail to 60 characters, "
                        "each quote to 120 characters and findings to two items. "
                        + json.dumps(schema, separators=(",",":"))
                    )
                    continue
                return {}
            if res.status_code != 200:
                raise ValueError("Groq rejected this request. Check model access and prompt length.")
            try:
                body = res.json()
                if stats is not None:
                    stats["tokens"] += body.get("usage", {}).get("total_tokens", 0)
                choice = body["choices"][0]
                if choice.get("finish_reason") == "length":
                    if not live and attempt == 0:
                        payload["max_completion_tokens"] += 1200
                        continue
                    raise RuntimeError("truncated")
                return json.loads(choice["message"]["content"])
            except RuntimeError:
                raise ValueError("Groq cut the reply short. Try a smaller batch of questions.") from None
            except (ValueError, TypeError, KeyError, IndexError):
                return {}
