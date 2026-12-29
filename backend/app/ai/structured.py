"""Constrained local output with server-owned references."""

import json
import re
from functools import lru_cache


@lru_cache(maxsize=3)
def grammar(count):
    from llama_cpp import LlamaGrammar

    ids = " | ".join(f'"{i}"' for i in range(1, count + 1))
    rules = (
        r'root ::= "{\"answer\":\"" [^"\\\x00-\x1f]+ "\",\"sources\":[" (id ("," id)? ("," id)?)? "]}"'
        + "\nid ::= "
        + ids
    )
    return LlamaGrammar.from_string(rules, verbose=False)


def decode(text, items):
    """Fail closed on malformed references and unsupported concrete literals."""
    try:
        data = json.loads(text)
    except ValueError:
        return None, "format"
    if not isinstance(data, dict) or set(data) != {"answer", "sources"}:
        return None, "format"
    body = data["answer"]
    refs = data["sources"]
    if not isinstance(body, str) or not body.strip() or not isinstance(refs, list):
        return None, "format"
    if body.strip().upper() == "UNKNOWN":
        return None, "model_abstained"
    if (
        len(body.split()) < 2
        or body.count(chr(96)) % 2
        or not any(c.isalpha() for c in body)
    ):
        return None, "format"
    if not 1 <= len(refs) <= 3 or any(
        type(i) is not int or not 1 <= i <= len(items) for i in refs
    ):
        return None, "citation_check"
    if re.search(r"\[\s*\d+[^\]]*\]", body):
        return None, "citation_check"
    sources = [dict(items[i - 1], id=i) for i in dict.fromkeys(refs)]
    evidence = "\n".join(s["path"] + "\n" + s["content"] for s in sources)
    pattern = r"(?<![\w.])-?\d+(?:\.\d+)?(?!\w)"
    if set(re.findall(pattern, body)) - set(re.findall(pattern, evidence)):
        return None, "unsupported_number"
    for name in re.findall(r"\x60([A-Za-z_]\w*)(?:\(\))?\x60", body):
        if not re.search(r"\b" + re.escape(name) + r"\b", evidence):
            return None, "unsupported_identifier"
    return {
        "status": "answered",
        "answer": body.strip() + " " + " ".join(f"[{s['id']}]" for s in sources),
        "sources": sources,
    }, None
