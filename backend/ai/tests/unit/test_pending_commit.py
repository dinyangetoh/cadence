from __future__ import annotations

from shared.pending_commit import pending_commit_redis_key, strip_pending_commit


def test_strip_pending_commit_removes_tag():
    raw = "Thanks for confirming.\n[PENDING_COMMIT:Follow up with Sam]"
    text, title = strip_pending_commit(raw)
    assert title == "Follow up with Sam"
    assert "PENDING" not in text
    assert "Thanks" in text


def test_pending_commit_redis_key():
    assert pending_commit_redis_key("01JXYZ").startswith("pc:")
