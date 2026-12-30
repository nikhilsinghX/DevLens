from evaluate import CASES, HOLDOUT, portfolio_report


def test_full_rank_and_separate_holdout():
    report = portfolio_report(
        [
            {"split": "retrieval", "semantic": 1, "hybrid": 2},
            {"split": "retrieval", "semantic": 10, "hybrid": 1},
            {"split": "holdout", "semantic": 1, "hybrid": 1},
        ],
        10,
    )
    assert report["summary"]["semantic"] == {
        "hit@1": 0.5,
        "hit@5": 0.5,
        "mrr@5": 0.5,
        "mrr": 0.55,
    }
    assert report["summary"]["hybrid"]["mrr"] == 0.75
    assert len(report["holdout"]) == 1


def test_held_questions_have_distinct_labels():
    assert not {q for q, *_ in CASES}.intersection(q for q, *_ in HOLDOUT)
    assert len({q for q, *_ in HOLDOUT}) == 6
    assert sum(path is None for _, path, *_ in HOLDOUT) == 2
    for _, path, line, value in HOLDOUT:
        assert bool(path) == bool(line) == bool(value)
