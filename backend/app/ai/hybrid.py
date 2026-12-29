"""Combine dense similarity with snapshot-local BM25 and identifier matches."""

import re
from collections import Counter
from math import log

STOP = {
    "a",
    "an",
    "and",
    "are",
    "as",
    "at",
    "be",
    "can",
    "do",
    "does",
    "for",
    "from",
    "how",
    "i",
    "in",
    "is",
    "it",
    "of",
    "on",
    "or",
    "that",
    "the",
    "this",
    "to",
    "what",
    "when",
    "where",
    "which",
    "who",
    "why",
    "with",
}


def terms(text):
    for raw in re.findall(r"\w+", text):
        word = raw.casefold()
        if word not in STOP:
            yield word
        pieces = re.sub(r"([a-z0-9])([A-Z])", r"\1 \2", raw).replace("_", " ").split()
        if len(pieces) > 1:
            for piece in pieces:
                if piece.casefold() not in STOP:
                    yield piece.casefold()


def hybrid(query, items):
    if not items:
        return []
    words = set(terms(query))
    exact = set(re.findall(r"\w+", query.casefold())) - STOP
    stats = []
    df = Counter()
    for item in items:
        name = item.get("qualified") or ""
        counts = Counter(terms(f"{item['path']} {name} {item['content']}"))
        matches = {w: counts[w] for w in sorted(words.intersection(counts))}
        df.update(matches.keys())
        stats.append((counts.total(), matches, name.split(".")[-1].casefold() in exact))
    n = len(items)
    avg = sum(length for length, _, _ in stats) / n or 1
    lexical = []
    for length, matches, _ in stats:
        norm = 1.2 * (0.25 + 0.75 * length / avg)
        lexical.append(
            sum(
                log(1 + (n - df[w] + 0.5) / (df[w] + 0.5)) * freq * 2.2 / (freq + norm)
                for w, freq in matches.items()
            )
        )
    peak = max(lexical) or 1
    ranked = []
    for item, raw, (_, matches, symbol) in zip(items, lexical, stats, strict=True):
        keyword = 0.35 * raw / peak
        bonus = 0.30 * symbol
        score = item["score"] + keyword + bonus
        ranked.append(
            dict(
                item,
                ranking=score,
                keyword_gain=keyword,
                symbol_gain=bonus,
                bm25=raw,
                matched=list(matches),
                symbol_match=symbol,
            )
        )
    return sorted(ranked, key=lambda x: (-x["ranking"], x["position"], x["ordinal"]))


def explain(hit):
    """Locate matching tokens only for the returned hits, after ranking."""
    wanted = set(hit["matched"])
    lines = []
    if wanted:
        for offset, line in enumerate(hit["content"].split("\n")):
            found = sorted(wanted.intersection(terms(line)))
            if found:
                lines.append({"line": hit["start"] + offset, "terms": found})
    return dict(
        hit,
        path_terms=sorted(wanted.intersection(terms(hit["path"]))),
        symbol_terms=sorted(wanted.intersection(terms(hit.get("qualified") or ""))),
        line_matches=lines,
    )
