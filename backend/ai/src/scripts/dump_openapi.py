from __future__ import annotations

import json
from pathlib import Path

from api.main import create_app


def main() -> None:
    root = Path(__file__).resolve().parents[2]
    out = root / "openapi.json"
    spec = create_app().openapi()
    out.write_text(json.dumps(spec, indent=2), encoding="utf-8")
    print(f"wrote {out}")


if __name__ == "__main__":
    main()
