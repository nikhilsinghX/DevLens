# Local reliability follow-up

Run from backend with the locked environment. Use python evaluate.py --portfolio --output ../.local/current.json to repeat the historical DevLens test. Of four answerable questions, three now passed the value and anchor checks (two source extractions and one generated response). The encoding question was declined. Both unrelated prompts were declined. These examples informed development, so this is a regression check. The historical report stays unchanged.

Run python evaluate_projects.py for a separate offline check. It reads selected Python files from three installed upstream projects at locked versions. Package code is neither copied into Git nor executed as benchmark input. The script measures hybrid top-one retrieval and checks a direct extraction against an expected value, file, line and evidence filter. It tests the literal path only, without generative fallback.

| Project | Top one | Verified literals | Absent key skipped |
| --- | --- | --- | --- |
| HTTPX 0.29.0 | 2/2 | 2/2 | 1/1 |
| Uvicorn 0.58.0 | 1/2 | 1/2 | 1/1 |
| Starlette 1.11.2 | 1/2 | 0/2 | 1/1 |

An anchor in a retrieved fragment can still be unusable when the Python fragment cannot be parsed independently. The extractor intentionally skips such fragments. The three missing-key checks measure abstention by the extractor only. These small samples cannot predict accuracy across repositories or free-form questions.
