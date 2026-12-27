"""Read-only, aggregate statistics. No per-player data leaves PostgreSQL."""
from datetime import timedelta
import hashlib
import os
import secrets
from threading import Lock
from time import monotonic

from sqlalchemy import text

# A player must have interacted with a puzzle. Expiration marks unused games
# finished as well, so finished alone is not evidence of play.
PLAY = text("""
with games as (
  select date, "user" collate "C" as profile, mode, finished, score, misses, extras,
    case when run is null then null
         else json_array_length(run->'cleared') end as rounds
  from game_attempts where date between :prior and :today
), per_player as (
  select date, profile,
    bool_or(mode='daily') as daily,
    bool_or(mode='daily' and finished and
      (rounds=3 or (rounds is null and score>0))) as solved
  from games
  where misses>0 or extras>0 or (finished and score>0) or rounds>0
  group by profile, date
), visits as (
  select date, daily, solved,
    lag(date) over (partition by profile order by date) as previous
  from per_player
)
select date, count(*) as players, count(*) filter (where previous=date-1) as returning,
  count(*) filter (where daily) as starters, count(*) filter (where solved) as solved
from visits where date>=:start group by date
""")

TRAFFIC = text("""
select day, case when event='page_view' or day>=:yesterday then event
                 else 'focus' end as bucket, sum(count)::bigint
from metrics where day between :start and :today and
 (event='page_view' or event ~ '^focus:([01][0-9]|2[0-3])[0-5][0-9]$')
group by day, bucket
""")


def players(db, today):
    start = today - timedelta(days=29)
    rows = db.execute(PLAY, dict(prior=start-timedelta(days=1), start=start, today=today))
    return {day: dict(players=p, returning=r, starters=s, solved=w)
            for day, p, r, s, w in rows}


def overview(db, stamp, games):
    today = stamp.date()
    days = {}
    for offset in reversed(range(30)):
        day = today - timedelta(days=offset)
        row = dict(day=day.isoformat(), views=0, seconds=0,
                   players=0, returning=0, starters=0, solved=0)
        row.update(games.get(day, {}))
        days[day] = row
    minute = stamp.replace(second=0, microsecond=0)
    series = {minute-timedelta(minutes=i): 0 for i in range(30, 0, -1)}
    for day, key, count in db.execute(TRAFFIC, dict(start=min(days), today=today, yesterday=today-timedelta(days=1))):
        if key == "page_view":
            days[day]["views"] += count
        else:
            days[day]["seconds"] += count
            if key == "focus":
                continue
            moment = minute.replace(year=day.year, month=day.month, day=day.day,
                                    hour=int(key[6:8]), minute=int(key[8:10]))
            if moment in series:
                series[moment] += count
    return dict(asOf=stamp.isoformat(), days=list(days.values()),
                minutes=[dict(at=t.isoformat(), seconds=s) for t, s in series.items()])

# Fingerprint of two immutable identifiers, not a password or login token.
# An empty override disables the dashboard.
OWNER = os.getenv("WHENLY_OWNER_SHA256", "d7c8ecfdfe06e301cc3bc8cab8affc67185ac4a490ddedf0868a46dfbd779e69")


def is_owner(user):
    if not user or not user.verified or not user.sub:
        return False
    key = f"whenly-owner:{user.id}:{user.sub}".encode()
    return secrets.compare_digest(hashlib.sha256(key).hexdigest(), OWNER)


_cache = None
_lock = Lock()


def snapshot(db, stamp):
    # Cache aggregates only. Authentication runs on every request.
    global _cache
    with _lock:
        if not _cache or _cache[0] != stamp.date() or monotonic() >= _cache[1]:
            summary = players(db, stamp.date())
            _cache = (stamp.date(), monotonic()+180, summary, stamp.isoformat())
        _, _, games, updated = _cache
    return dict(overview(db, stamp, games), playersAsOf=updated)
