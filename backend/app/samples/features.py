def clean(value):
    if value is None:
        return 0
    return float(value)


def prepare(row):
    return {"score": clean(row.get("score"))}
