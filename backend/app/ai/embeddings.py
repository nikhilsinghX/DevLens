"""Local, checksum-pinned MiniLM inference. Only the setup CLI accesses the network."""

import hashlib
from functools import lru_cache
from pathlib import Path

import httpx
import numpy as np
import onnxruntime as ort
from tokenizers import Tokenizer

REVISION = "1110a243fdf4706b3f48f1d95db1a4f5529b4d41"
MODEL = f"all-MiniLM-L6-v2/{REVISION}/quint8-mean-v1"
CACHE = Path(__file__).resolve().parents[3] / ".local" / "minilm"
WEIGHTS = "onnx/model_quint8_avx2.onnx"
FILES = {
    "tokenizer.json": "be50c3628f2bf5bb5e3a7f17b1f74611b2561a3a27eeab05e5aa30f411572037",
    WEIGHTS: "b941bf19f1f1283680f449fa6a7336bb5600bdcd5f84d10ddc5cd72218a0fd21",
}
DIM = 384
WINDOW = 254


def verify(download=False):
    for name, digest in FILES.items():
        path = CACHE / Path(name).name
        if path.exists() and hashlib.sha256(path.read_bytes()).hexdigest() == digest:
            continue
        if not download:
            raise ValueError("Run python -m app.ai.embeddings from backend")
        url = f"https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2/resolve/{REVISION}/{name}"
        response = httpx.get(url, follow_redirects=True, timeout=90)
        response.raise_for_status()
        if hashlib.sha256(response.content).hexdigest() != digest:
            raise ValueError("Unexpected model checksum")
        CACHE.mkdir(exist_ok=True, parents=True)
        path.write_bytes(response.content)


@lru_cache(maxsize=1)
def load():
    verify()
    tok = Tokenizer.from_file(str(CACHE / "tokenizer.json"))
    tok.no_truncation()
    tok.no_padding()
    options = ort.SessionOptions()
    options.intra_op_num_threads = 2
    session = ort.InferenceSession(
        str(CACHE / Path(WEIGHTS).name), options, providers=["CPUExecutionProvider"]
    )
    return tok, session


def embed(texts):
    """Pool all non-padding states across subwindows, then normalize once per input."""
    tok, session = load()
    totals = np.zeros((len(texts), DIM), dtype=np.float32)
    parts = []
    for i, text in enumerate(texts):
        ids = tok.encode(text, add_special_tokens=False).ids
        for start in range(0, max(len(ids), 1), WINDOW):
            parts.append(
                (
                    i,
                    [
                        tok.token_to_id("[CLS]"),
                        *ids[start : start + WINDOW],
                        tok.token_to_id("[SEP]"),
                    ],
                )
            )
    for start in range(0, len(parts), 8):
        batch = parts[start : start + 8]
        ids = np.zeros((len(batch), max(len(p) for _, p in batch)), dtype=np.int64)
        mask = np.zeros_like(ids)
        for j, (_, piece) in enumerate(batch):
            ids[j, : len(piece)] = piece
            mask[j, : len(piece)] = 1
        states = session.run(
            None,
            {
                "input_ids": ids,
                "attention_mask": mask,
                "token_type_ids": np.zeros_like(ids),
            },
        )[0]
        pooled = (states * mask[:, :, None].astype(np.float32)).sum(axis=1)
        for (i, _), vector in zip(batch, pooled, strict=True):
            totals[i] += vector
    norms = np.linalg.norm(totals, axis=1, keepdims=True)
    if not np.isfinite(norms).all() or (norms == 0).any():
        raise ValueError("Invalid embedding")
    return totals / norms


if __name__ == "__main__":
    verify(download=True)
    print(MODEL, embed(["DevLens"]).shape)
