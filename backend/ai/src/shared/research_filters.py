from __future__ import annotations

import re
from typing import Any
from urllib.parse import urlparse

_BAD_HOST_FRAGMENTS = (
    "zhihu.com",
    "baidu.com",
    "weibo.com",
    "douban.com",
    "tieba.baidu",
    "zhidao.baidu",
    "sohu.com",
    "sogou.com",
)

_NO_GROUNDED_PHRASES = (
    "does not contain",
    "do not contain",
    "doesn't contain",
    "cannot provide",
    "can't provide",
    "no information",
    "not include",
    "doesn't include",
    "does not include",
    "cannot find",
    "can't find",
    "no relevant",
    "not available in",
    "not in the provided",
    "not contained in",
    "provided context does not",
    "therefore i cannot",
    "i cannot provide",
)


def query_contains_cjk(q: str) -> bool:
    return bool(re.search(r"[\u3040-\u30ff\u3400-\u9fff\uf900-\ufaff]", q))


def text_cjk_ratio(s: str) -> float:
    if not s:
        return 0.0
    cjk = len(re.findall(r"[\u3040-\u30ff\u3400-\u9fff\uf900-\ufaff]", s))
    return cjk / max(len(s), 1)


def _bad_host(url: str) -> bool:
    host = (urlparse(url).netloc or urlparse(url).path or "").lower()
    return any(b in host for b in _BAD_HOST_FRAGMENTS)


def keep_search_row_for_query(row: dict[str, Any], query: str) -> bool:
    url = str(row.get("url") or "")
    title = str(row.get("title") or "")
    body = str(row.get("snippet") or "")
    if _bad_host(url) and not query_contains_cjk(query):
        return False
    if not query_contains_cjk(query):
        combined = f"{title}\n{body}"
        if text_cjk_ratio(combined) > 0.32:
            return False
    return bool(url.strip())


def keep_citation_for_query(cite: dict[str, Any], query: str) -> bool:
    url = str(cite.get("url") or "")
    title = str(cite.get("title") or "")
    snippet = str(cite.get("snippet") or "")
    if _bad_host(url) and not query_contains_cjk(query):
        return False
    if not query_contains_cjk(query):
        combined = f"{title}\n{snippet}"
        if text_cjk_ratio(combined) > 0.32:
            return False
    return bool(url.strip())


def summary_implies_no_grounded_info(summary: str) -> bool:
    s = summary.lower()
    return any(p in s for p in _NO_GROUNDED_PHRASES)


def filter_search_results(rows: list[dict[str, Any]], query: str) -> list[dict[str, Any]]:
    return [r for r in rows if keep_search_row_for_query(r, query)]


def filter_citations(cites: list[dict[str, Any]], query: str) -> list[dict[str, Any]]:
    return [c for c in cites if keep_citation_for_query(c, query)]
