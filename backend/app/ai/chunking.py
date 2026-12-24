"""Lossless source windows with exact token counts and original source offsets."""

import os
import re
from bisect import bisect_right
from functools import lru_cache
from pathlib import Path

import tiktoken

VERSION = "v1"
ENCODING = "cl100k_base"
LIMIT = 384
OVERLAP = 32
STRATEGIES = ("structure", "fixed")


@lru_cache(maxsize=1)
def encoder():
    cache = Path(__file__).resolve().parents[3] / ".local" / "tokenizers"
    os.environ.setdefault("TIKTOKEN_CACHE_DIR", str(cache))
    try:
        return tiktoken.get_encoding(ENCODING)
    except Exception as exc:
        raise ValueError("Tokenizer unavailable") from exc


def tokens(text):
    # Source may contain literal special-token strings. Treat them as ordinary text.
    return encoder().encode_ordinary(text)


def regions(path, source, report, starts):
    """Partition source by innermost definition. Interstitial code belongs to its parent."""
    fallback = "text"
    if path.lower().endswith(".py"):
        if not report or report.get("status") != "ok":
            yield 0, len(source), "fallback", None
            return
        fallback = "module"
        spans = []
        for s in report.get("symbols", []):
            a, b = s.get("start", 0), s.get("end", 0)
            if 1 <= a <= b <= len(starts):
                spans.append(
                    (
                        starts[a - 1],
                        starts[b] if b < len(starts) else len(source),
                        s["kind"],
                        s["qualified"],
                    )
                )
        # Consume nested spans in source order, resuming the enclosing scope on exit.
        stack = [(len(source), fallback, None)]
        cursor = 0
        for a, b, kind, name in sorted(spans, key=lambda x: (x[0], -x[1])):
            while len(stack) > 1 and stack[-1][0] <= a:
                end, k, n = stack.pop()
                if cursor < end:
                    yield cursor, end, k, n
                cursor = end
            if cursor < a:
                yield cursor, a, *stack[-1][1:]
            stack.append((b, kind, name))
            cursor = a
        while stack:
            end, k, n = stack.pop()
            if cursor < end:
                yield cursor, end, k, n
            cursor = end
        return
    if path.lower().endswith(".md"):
        cursor = 0
        title = None
        fence = None
        for line in re.finditer(r"(?m)^.*$", source):
            text = line[0].strip()
            if text.startswith(("\x60\x60\x60", "~~~")):
                if not fence:
                    fence = text[:3]
                elif text.startswith(fence):
                    fence = None
            elif not fence and re.match(r"^#{1,6}\s+", text):
                if cursor < line.start():
                    yield cursor, line.start(), "markdown", title
                cursor = line.start()
                title = text.lstrip("# ").strip()[:160]
        yield cursor, len(source), "markdown", title
        return
    yield 0, len(source), fallback, None


def windows(text, structured):
    """Prefer paragraph, line and word breaks. Fall back to Unicode-safe cuts."""
    start = previous = 0
    while start < len(text):
        # Bound work on pathological single-line input.
        sample = text[start : start + 4096]
        ids = tokens(sample)
        if len(ids) <= LIMIT:
            stop = start + len(sample)
        else:
            prefix = (
                encoder().decode_bytes(ids[:LIMIT]).decode("utf-8", errors="ignore")
            )
            stop = start + len(prefix)
        if structured and stop < len(text):
            floor = max(previous + 1, start + (stop - start) // 2)
            for sep in ("\r\n\r\n", "\n\n", "\n", " "):
                pos = text.rfind(sep, floor, stop)
                if pos >= 0:
                    stop = pos + len(sep)
                    break
        if stop < len(text) and text[stop - 1 : stop + 1] == "\r\n":
            stop -= 1
        # A prefix can tokenize differently in isolation.
        count = len(tokens(text[start:stop]))
        while count > LIMIT:
            stop -= 1
            count = len(tokens(text[start:stop]))
        if stop <= previous:
            start = previous
            continue
        yield start, stop, count, len(tokens(text[start:previous]))
        if stop == len(text):
            return
        suffix = (
            encoder()
            .decode_bytes(tokens(text[start:stop])[-OVERLAP:])
            .decode("utf-8", errors="ignore")
        )
        new = max(start + 1, stop - len(suffix))
        while new < stop and len(tokens(text[new:stop])) > OVERLAP:
            new += 1
        if text[new - 1 : new + 1] == "\r\n":
            new += 1
        start, previous = new, stop


def split(path, source, report, strategy):
    if strategy not in STRATEGIES:
        raise ValueError("Unknown chunk strategy")
    starts = [0] + [
        m.end() for m in re.finditer(r"\r\n?|\n", source) if m.end() < len(source)
    ]
    structured = strategy == "structure"
    spans = (
        regions(path, source, report, starts)
        if structured
        else [(0, len(source), "fixed", None)]
    )
    for left, right, kind, name in spans:
        for part, (a, b, count, overlap) in enumerate(
            windows(source[left:right], structured), 1
        ):
            begin, end = left + a, left + b
            yield {
                "start": bisect_right(starts, begin),
                "end": bisect_right(starts, end - 1),
                "begin": begin,
                "stop": end,
                "kind": kind,
                "qualified": name,
                "part": part,
                "tokens": count,
                "overlap": overlap,
                "blank": not source[begin:end].strip(),
            }


if __name__ == "__main__":
    print("Tokenizer ready:", encoder().name)
