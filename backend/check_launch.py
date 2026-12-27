"""Opt-in local checks: python -m pytest -qs check_launch.py"""
import asyncio
from time import perf_counter
from datetime import timedelta
from math import ceil

import httpx
import pytest

from test_whenly import isolated, separate_rate_limits
from game import DB, Daily, URL, engine, now
from main import app
from content import catalog, incident_text, schedule_levels

pytestmark = pytest.mark.skipif(
    engine.url.host not in {"localhost", "127.0.0.1", "::1"},
    reason="Local PostgreSQL only",
)


def test_calendar():
    start = now().date()
    days = [Daily(date=start + timedelta(days=i)) for i in range(365)]

    class Preview:
        def query(self, model):
            return self

        def filter(self, *args):
            return self

        def order_by(self, *args):
            return days

        def flush(self):
            pass

        def add(self, puzzle):
            pass

        def add_all(self, clues):
            pass

    with DB.begin() as db:
        facts = catalog(db)
        schedule_levels(Preview(), facts, start, len(days))
        openers = set()
        count = 0
        for day in days:
            assert len(day.levels) == len({l["year"] for l in day.levels}) == 3
            for level in day.levels:
                hints = [facts[k] for k in level["facts"]]
                texts = [incident_text(f) for f in hints]
                assert len(texts) == len(set(texts)) >= 4
                assert [f.category for f in hints] == level["categories"]
                assert all(f.year == level["year"] for f in hints)
                assert all(str(level["year"]) not in t for t in texts)
                openers.add(texts[0])
                count += len(hints)
        print("First week:", [incident_text(facts[l["facts"][0]]) for d in days[:7] for l in d.levels])
        print("365 days, 1095 rounds,", count, "clue slots,", len(openers), "unique openers")


@pytest.mark.parametrize("players", [10, 50, 100])
def test_burst(players):
    with DB.begin() as db:
        schedule_levels(db, catalog(db), now().date(), 1)
        category = db.query(Daily).filter_by(date=now().date()).one().levels[0]["categories"][1]

    async def run():
        # Include queue time, limit in-flight work below the local DB pool size.
        slots = asyncio.Semaphore(10)
        timings = {"daily": [], "clue": [], "guess": []}

        async def player(i):
            async with httpx.AsyncClient(
                transport=httpx.ASGITransport(app=app, client=(f"local-{i}", 1234)),
                base_url=URL + "/api/v1/",
                headers={"X-Whenly": "1"},
            ) as client:
                async def post(path, **data):
                    start = perf_counter()
                    async with slots:
                        res = await client.post(path, json=data)
                    timings[path.split("/")[-1]].append((perf_counter()-start)*1000)
                    assert res.status_code == 200, res.text[:120]
                    return res.json()

                game = await post("daily")
                path = "games/" + game["id"]
                assert len((await post(path+"/clue", stage=1, category=category))["clues"]) == 2
                assert (await post(path+"/guess", stage=1, year=1900))["guesses"][-1]["hint"] == "Later"
                return game["id"]

        start = perf_counter()
        results = await asyncio.gather(*(player(i) for i in range(players)), return_exceptions=True)
        errors = [r for r in results if isinstance(r, Exception)]
        print(players, "players,", len(errors), "errors,", round(players*3/(perf_counter()-start),1), "req/s")
        assert not errors, errors[:1]
        assert len(set(results)) == players
        for name, samples in timings.items():
            print(name, "p50/p95 ms", *(round(sorted(samples)[ceil(players*p)-1]) for p in (.5,.95)))

    asyncio.run(run())
