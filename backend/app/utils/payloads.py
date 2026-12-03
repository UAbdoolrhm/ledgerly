"""Payload hashing + audit sanitisation helpers."""

from __future__ import annotations

import hashlib
import json
from typing import Any

SENSITIVE_KEYS = {
    "password",
    "password_hash",
    "new_password",
    "current_password",
    "token",
    "access_token",
    "csrf_token",
    "secret",
    "secret_key",
    "authorization",
    "session",
    "reset_token",
}


def payload_hash(payload: Any) -> str:
    """Stable SHA-256 over the canonical JSON form of a request payload."""

    def default(o: Any) -> Any:
        if hasattr(o, "isoformat"):
            return o.isoformat()
        if hasattr(o, "hex") and len(str(o)) == 36:
            return str(o)
        return str(o)

    canonical = json.dumps(payload, sort_keys=True, separators=(",", ":"), default=default)
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def sanitize(data: Any) -> Any:
    """Strip secrets before persisting before/after snapshots to audit_logs."""
    if isinstance(data, dict):
        out: dict[str, Any] = {}
        for key, value in data.items():
            if str(key).lower() in SENSITIVE_KEYS:
                out[key] = "[redacted]"
            else:
                out[key] = sanitize(value)
        return out
    if isinstance(data, (list, tuple)):
        return [sanitize(v) for v in data]
    return data
