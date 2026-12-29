"""Conservative lexical checks. Matching evidence does not prove entailment."""

import re

from app.ai.hybrid import terms

GENERIC = {
    "code",
    "repo",
    "repository",
    "project",
    "file",
    "files",
    "function",
    "functions",
    "method",
    "class",
    "python",
    "explain",
    "describe",
    "show",
    "tell",
    "me",
    "about",
    "please",
    "work",
    "works",
    "use",
    "uses",
    "using",
    "used",
    "definition",
    "define",
    "main",
    "py",
    "js",
    "ts",
    "return",
    "returns",
    "value",
    "here",
    "there",
    "its",
    "get",
    "give",
    "my",
    "our",
    "your",
    "has",
    "have",
    "will",
    "would",
    "could",
    "should",
    "these",
    "those",
    "passage",
    "line",
    "lines",
    "source",
    "example",
    "implementation",
}


def anchors(text):
    words = set()
    for word in terms(text):
        if len(word) < 2 or word in GENERIC or word.isdecimal():
            continue
        words.add(word)
        if len(word) > 4 and word.endswith("s"):
            words.add(word[:-1])
    return words


def related(question, hit, *, focused=False):
    """Only the current question can establish relevance, never prior text."""
    wanted = anchors(question)
    if not wanted:
        return focused or bool(hit.get("symbol_match"))
    return bool(wanted & anchors(hit["path"] + " " + hit["content"]))


def supported(body, sources):
    """Each reference must contribute an observable term to the answer."""
    sentence = re.sub(r"\s*\[\d+\]", "", body).strip()
    if re.search(r"[.!?]\s+\S", sentence):
        return False
    claims = anchors(sentence)
    if not claims:
        return False
    for source in sources:
        if not claims.intersection(anchors(source["content"])):
            return False
    evidence = "\n".join(s["path"] + "\n" + s["content"] for s in sources)
    literals = re.findall(r"`([^`]+)`", body)
    for literal in literals:
        name = literal.removesuffix("()")
        if not name or not re.search(
            r"(?<!\w)" + re.escape(name) + r"(?!\w)", evidence
        ):
            return False
    return True
