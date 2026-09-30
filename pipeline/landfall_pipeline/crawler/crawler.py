"""Whitelist crawler.

A failed fetch never advances a source's last_verified date, and after
CRAWL_FAILURE_ALERT_THRESHOLD consecutive failures on the same source the
review owner is alerted — both per docs/decisions.md.
"""

from __future__ import annotations

import subprocess
from dataclasses import dataclass, field
from datetime import date, datetime, timezone

import httpx

from landfall_pipeline.config import CRAWL_FAILURE_ALERT_THRESHOLD
from landfall_pipeline.crawler.whitelist import WhitelistEntry, is_allowed


@dataclass
class FetchResult:
    entry: WhitelistEntry
    ok: bool
    html: str | None
    fetched_at: datetime
    error: str | None = None


@dataclass
class SourceHealth:
    consecutive_failures: int = 0
    last_verified: date | None = None
    alerts_sent: int = 0



# Re-tested 2026-09-30 (docs/decisions.md item 24): the browser User-Agent
# adopted for SAA-73 now makes www.canada.ca and ircc.canada.ca time out
# (their bot filter flags a Chrome UA with a non-browser TLS handshake),
# while an honest crawler UA gets 200s there and on www2.gov.bc.ca.
# students.ubc.ca now answers 403 to httpx whatever the UA, but serves
# curl normally, so a 403 falls back to one curl fetch before counting as a
# failure. Both paths still only ever fetch whitelisted URLs.
# No contact URL in the UA: students.ubc.ca's WAF rejects any UA containing
# one ("+http..." is a common bot signature).
DEFAULT_USER_AGENT = "UnaContentPipeline/1.0"


def _fetch_with_curl(url: str) -> str | None:
    """Body on a 200, else None. Used only as the 403 fallback above."""
    try:
        proc = subprocess.run(
            ["curl", "-sS", "-L", "--max-time", "30", "-A", DEFAULT_USER_AGENT, "-w", "\n%{http_code}", url],
            capture_output=True,
            text=True,
            timeout=40,
        )
    except (OSError, subprocess.TimeoutExpired):
        return None
    body, _, status = proc.stdout.rpartition("\n")
    return body if proc.returncode == 0 and status == "200" else None


class Crawler:
    def __init__(self, client: httpx.Client | None = None) -> None:
        self._client = client or httpx.Client(
            timeout=30.0,
            follow_redirects=True,
            headers={"User-Agent": DEFAULT_USER_AGENT},
        )
        self._health: dict[str, SourceHealth] = {}

    def fetch(self, entry: WhitelistEntry) -> FetchResult:
        if not is_allowed(entry.url):
            raise ValueError(f"{entry.url} is not on the whitelist")

        health = self._health.setdefault(entry.url, SourceHealth())
        now = datetime.now(timezone.utc)

        try:
            response = self._client.get(entry.url)
            if response.status_code == 403:
                body = _fetch_with_curl(entry.url)
                if body is not None:
                    health.consecutive_failures = 0
                    health.last_verified = now.date()
                    return FetchResult(entry=entry, ok=True, html=body, fetched_at=now)
            response.raise_for_status()
        except httpx.HTTPError as exc:
            health.consecutive_failures += 1
            self._maybe_alert(entry, health)
            return FetchResult(entry=entry, ok=False, html=None, fetched_at=now, error=str(exc))

        health.consecutive_failures = 0
        health.last_verified = now.date()
        return FetchResult(entry=entry, ok=True, html=response.text, fetched_at=now)

    def _maybe_alert(self, entry: WhitelistEntry, health: SourceHealth) -> None:
        if health.consecutive_failures >= CRAWL_FAILURE_ALERT_THRESHOLD and health.alerts_sent == 0:
            health.alerts_sent += 1
            self.alert_review_owner(entry, health.consecutive_failures)

    def alert_review_owner(self, entry: WhitelistEntry, consecutive_failures: int) -> None:
        """Hook point: wire this to whatever the review owner actually
        checks (email, Slack, a dashboard). Left unimplemented — see
        docs/implementation-plan.md Week 1, "Crawl-failure tracking"."""
        raise NotImplementedError(
            f"Alert channel not configured: {entry.url} has failed "
            f"{consecutive_failures} consecutive crawls."
        )

    def crawl_all(self, entries: list[WhitelistEntry]) -> list[FetchResult]:
        return [self.fetch(entry) for entry in entries]
