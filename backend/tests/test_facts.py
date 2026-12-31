from app.ai import rag
from app.ai.facts import lookup


def hit(code):
    return {
        "path": "sample.py",
        "content": code,
        "score": 0.9,
        "position": 0,
        "start": 1,
        "end": 1,
        "ordinal": 0,
    }


def test_literal():
    h = hit("send(retry_count=23)")
    answer = rag.answer("What value is retry_count set to?", [h])
    assert answer["sources"] == [dict(h, id=1)] and "`23`" in answer["answer"]
    assert answer["attempts"] == 0


def test_ambiguous():
    assert (
        lookup("Which value is LIMIT set to?", [hit("LIMIT=30"), hit("LIMIT=40")])[
            "status"
        ]
        == "insufficient"
    )


def test_ignore():
    for code in ["# LIMIT=23", "LIMIT=dynamic()", "LIMIT=(", "LIMIT_OTHER=33"]:
        assert lookup("What value is LIMIT set to?", [hit(code)]) is None
    assert lookup("Why set LIMIT?", [hit("LIMIT=3")]) is None


def test_encoding_needs_a_call():
    query = "Which encoding does parse use to decode data?"
    unrelated = hit("import tokenizer")
    assert rag.answer(query, [unrelated])["status"] == "insufficient"
    direct = hit("data.decode('latin-1')")
    direct["score"] = 0.1
    direct["qualified"] = "parse"
    wrong = dict(direct, qualified="other")
    assert rag.answer(query, [wrong])["status"] == "insufficient"
    answer = rag.answer(query, [unrelated, direct])
    assert (
        "latin-1" in answer["answer"]
        and answer["sources"][0]["content"] == direct["content"]
    )
