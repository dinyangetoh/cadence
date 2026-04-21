"""RAGAS gate: faithfulness + answer relevancy on golden JSONL.

Run: ``uv sync --extra evals`` then ``python -m evals.run_ragas`` with ``OPENAI_API_KEY`` set.
"""

from __future__ import annotations

import json
import os
import sys
from pathlib import Path

THRESHOLD = 0.80


def _load_rows() -> list[dict]:
    p = Path(__file__).resolve().parent / "datasets" / "golden.jsonl"
    rows: list[dict] = []
    for line in p.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line:
            continue
        rows.append(json.loads(line))
    return rows


def main() -> int:
    if not os.environ.get("OPENAI_API_KEY", "").strip():
        print("ragas: OPENAI_API_KEY unset — skipping gate (set secret in CI to enforce)")
        return 0

    from datasets import Dataset

    try:
        from ragas import evaluate
        from ragas.metrics import answer_relevancy, faithfulness
    except ImportError as e:
        print(f"ragas: import failed ({e}); run uv sync --extra evals")
        return 1

    rows = _load_rows()
    contexts_col: list[list[str]] = []
    for r in rows:
        ctx = r["contexts"]
        if isinstance(ctx, str):
            contexts_col.append([ctx])
        else:
            contexts_col.append(list(ctx))

    ds = Dataset.from_dict(
        {
            "question": [r["question"] for r in rows],
            "answer": [r["answer"] for r in rows],
            "contexts": contexts_col,
        }
    )

    result = evaluate(ds, metrics=[faithfulness, answer_relevancy])
    df = result.to_pandas()
    faith = float(df["faithfulness"].mean())
    rel = float(df["answer_relevancy"].mean())
    score = (faith + rel) / 2.0
    print(f"ragas: faithfulness={faith:.3f} answer_relevancy={rel:.3f} composite={score:.3f} (min {THRESHOLD})")
    if score < THRESHOLD:
        print("ragas: FAIL composite below threshold")
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
