"""Optional local-only report benchmark. Temp data rolls back on exit."""
from time import perf_counter
from db import engine, text
from insights import players


def benchmark():
    if engine.url.host not in ("127.0.0.1", "localhost", "::1"):
        raise RuntimeError("Use a local PostgreSQL database")
    with engine.connect() as conn:
        conn.execute(text("""
            create temporary table game_attempts on commit drop as
            select current_date - (n%30) as date, md5(n::text) as "user",
                   'daily'::text as mode, true as finished, 3000 as score,
                   0 as misses, 0 as extras,
                   '{"cleared": [1000,1000,1000]}'::json as run
            from generate_series(1,1000000) n
        """))
        conn.execute(text("analyze pg_temp.game_attempts"))
        start=perf_counter()
        rows=players(conn, conn.scalar(text("select current_date")))
        elapsed=perf_counter()-start
        assert sum(d["solved"] for d in rows.values()) == 1000000
        print("One million simulated profiles, one 30-day player query:",round(elapsed,2),"s")


if __name__ == "__main__":
    benchmark()
