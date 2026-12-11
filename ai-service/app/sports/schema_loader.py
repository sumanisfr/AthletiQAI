import json
from functools import lru_cache
from pathlib import Path
from typing import Any, Dict

from app.config import settings


def _resolve_shared_file(filename: str) -> Path:
    candidates = [
        settings.shared_dir / filename,
        Path(__file__).resolve().parents[3] / "shared" / filename,
        Path("/app/shared") / filename,
    ]
    for path in candidates:
        if path.exists():
            return path
    raise FileNotFoundError(f"Could not locate shared schema file: {filename}")


@lru_cache(maxsize=1)
def load_sport_schemas() -> Dict[str, Any]:
    path = _resolve_shared_file("sport-schemas.json")
    with path.open("r", encoding="utf-8") as f:
        return json.load(f)


@lru_cache(maxsize=1)
def load_constants() -> Dict[str, Any]:
    path = _resolve_shared_file("constants.json")
    with path.open("r", encoding="utf-8") as f:
        return json.load(f)
