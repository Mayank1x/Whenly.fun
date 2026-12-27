from fastapi import HTTPException
from pydantic import BaseModel, Field, ConfigDict
from db import *
from datetime import date as DateClass


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)


class Step(Strict):
    stage: int = Field(1, ge=1, le=3)


class Year(Step):
    year: int = Field(ge=1900, le=9999)


class Category(Step):
    category: int = Field(ge=0, le=7)
    step: int = Field(0, ge=0, le=7)


class Note(Category):
    note: str = Field(min_length=1, max_length=500, pattern=r"\S")


class Active(BaseModel):
    id: str
    mode: str
    number: int
    date: str
    max: int
    low: int
    high: int
    remaining: int
    clues: list[dict]
    guesses: list[dict]
    score: int
    opponent: int | None = None
    topic: int | None = None
    recent: bool | None = None
    ladder: dict | None = None
    profile: dict | None = None
    timing: bool = False
    memory: dict | None = None


class Completed(Active):
    result: dict


def check(condition, message="Game not found", code=404):
    if not condition:
        raise HTTPException(code, message)


def points(extras, misses):
    return max(0, 1000 - 60 * extras - 100 * misses) if misses < 5 else 0


def title(score):
    return next(
        name
        for n, name in [
            (950, "Time Lord"),
            (850, "Historian"),
            (750, "Time Traveller"),
            (600, "Investigator"),
            (400, "Explorer"),
            (1, "Survivor"),
            (0, "Lost in Time"),
        ]
        if score >= n
    )


def tick(a, t, *, pause=False):
    """Duration is unset until the first hint/guess. A paused clock has no anchor."""
    if a.finished:
        return
    if a.duration is None:
        a.duration = 0
    elif a.last_action is not None:
        t = max(t, a.last_action)
        elapsed = min(t - a.last_action, timedelta(seconds=60))
        a.duration += elapsed // timedelta(milliseconds=1)
    a.last_action = None if pause else t


def expire(db, t):
    db.query(Attempt).filter(
        Attempt.ranked_day < t.date(), Attempt.finished == False
    ).update(
        {
            Attempt.finished: True,
            Attempt.score: text("case when run is null then 0 else score end"),
            Attempt.duration: text(
                """case when duration is null then 0
                   when last_action is null then duration
                   else duration + greatest(0, least(60000, floor(extract(epoch from
                      (((ranked_day + 1)::timestamp at time zone 'UTC') - last_action)) * 1000)))::bigint end"""
            ),
        },
        synchronize_session=False,
    )


def stage(a):
    return a.run["stage"] if a.run else 1


def round_points(a):
    return points(a.extras - a.run["extras"], a.misses - a.run["misses"])


def new_attempt(u, p, mode, t, key=None, levels=None):
    if levels:
        p = levels[0]["id"]
    return Attempt(
        id=uid(), misses=0, extras=0, finished=False,
        user=u.id,
        puzzle=p,
        mode=mode,
        date=t.date(),
        ranked_day=t.date() if mode == "daily" else None,
        started=t,
        last_action=t,
        request=key,
        score=0 if levels else 1000,
        run=(
            dict(levels=levels, stage=1, cleared=[], misses=0, extras=0)
            if levels
            else None
        ),
    )


def start(db, u, p, mode, t, key=None, levels=None):
    a = new_attempt(u, p, mode, t, key, levels)
    db.add(a)
    db.flush()
    first = db.query(Clue).filter_by(puzzle=a.puzzle)
    if mode.startswith("topic:"):
        first = first.filter_by(category=int(mode.split(":")[1])).one()
    else:
        first = first.filter_by(position=0).one()
    db.add(Reveal(attempt=a.id, clue=first.id, pos=0))
    a._opening = first
    db.flush()
    return a


def daily(db, u, t):
    row = (
        db.query(Daily, Attempt)
        .join(Puzzle, Daily.id == Puzzle.id)
        .outerjoin(Attempt, (Attempt.user == u.id) & (Attempt.ranked_day == Daily.date))
        .filter(Daily.date == t.date(), Puzzle.verified)
        .first()
    )
    check(
        row,
        "No validated puzzle is scheduled. Please check back soon.",
        503,
    )
    d, a = row
    if not a:
        return start(db, u, d.id, "daily", t, levels=d.levels)
    if d.levels and not a.finished and not a.run:
        # Transition an open single-round game without erasing any guesses.
        levels = d.levels
        if a.misses or a.extras:
            original = db.get(Puzzle, a.puzzle)
            if original.year in [x["year"] for x in levels[1:]]:
                return a
            levels = [
                dict(id=a.puzzle, year=original.year, categories=list(range(8)))
            ] + levels[1:]
        else:
            a.puzzle = levels[0]["id"]
            first = db.query(Clue.id).filter_by(puzzle=a.puzzle, position=0).scalar()
            db.add(Reveal(attempt=a.id, clue=first, pos=0))
        a.score = 0
        a.run = dict(levels=levels, stage=1, cleared=[], misses=0, extras=0)
    return a


def load(db, u, aid, write=False):
    a = db.query(Attempt).filter_by(user=u.id, id=aid).with_for_update().first()
    check(a)
    if write:
        check(
            not a.ranked_day or a.date == now().date(),
            "Daily puzzle closed. Reload to play today.",
            409,
        )
    return a


def topic(a):
    return int(a.mode.split(":")[1]) if a.mode.startswith("topic:") else None


def advance(db, a, expected):
    check(a.run and not a.finished, "No active daily round.", 409)
    if expected < stage(a):
        return
    check(
        expected == stage(a) == len(a.run["cleared"]) < 3,
        "Solve this round first.",
        409,
    )
    level = a.run["levels"][expected]
    a.puzzle = level["id"]
    a.run = dict(a.run, stage=expected + 1, misses=a.misses, extras=a.extras)
    tick(a, now())
    first = db.query(Clue.id).filter_by(puzzle=a.puzzle, position=0).scalar()
    check(first, "Round unavailable.", 503)
    db.add(Reveal(attempt=a.id, clue=first, pos=0))


def reveal(db, a, k, step=0):
    if a.run:
        check(len(a.run["cleared"]) < stage(a), "Round complete.", 409)
        check(
            k in a.run["levels"][stage(a) - 1]["categories"], "Clue unavailable.", 422
        )
    category = topic(a)
    if category is not None:
        check(k == category and 1 <= step <= 2, "Choose a clue in this category.", 422)
        if step <= a.extras:
            return
        check(step == a.extras + 1, "Open the next clue first.", 409)
        # A pack consists of three immutable mixed editions of the same year.
        # Take just one matching event from each, even on friend challenges.
        from sqlalchemy.orm import aliased
        pack = aliased(Puzzle)
        other = (
            db.query(Clue)
            .join(Puzzle, Puzzle.id == Clue.puzzle)
            .join(pack, pack.id == a.puzzle)
            .filter(
                Puzzle.pool == pack.pool,
                Puzzle.verified,
                Puzzle.year == pack.year,
                Puzzle.id != pack.id,
                Clue.category == k,
            )
            .order_by(Clue.id)
            .limit(2)
            .all()
        )
        check(len(other) == 2, "Clue unavailable.", 409)
        c = other[step - 1]
    else:
        c, seen = (
            db.query(Clue, Reveal.id)
            .outerjoin(Reveal, (Reveal.attempt == a.id) & (Reveal.clue == Clue.id))
            .filter(Clue.puzzle == a.puzzle, Clue.category == k)
            .one()
        )
        if seen is not None:
            return
    check(not a.finished, "This game has ended.", 409)
    tick(a, now())
    a.extras += 1
    if not a.run:
        a.score = points(a.extras, a.misses)
    db.add(Reveal(attempt=a.id, clue=c.id, pos=a.extras))


def bounds(db, a):
    # One round trip for both histories, with no guesses x clues cross product.
    from sqlalchemy import null, select, union_all
    answers = (
        select(Puzzle.year, Guess.year, Guess.pos, null(), null())
        .outerjoin(Guess, (Guess.attempt == a.id) & (Guess.stage == stage(a)))
        .where(Puzzle.id == a.puzzle)
    )
    clues = (
        select(null(), null(), Reveal.pos, Clue.category, Clue.body)
        .join(Clue, Clue.id == Reveal.clue)
        .where(Reveal.attempt == a.id)
    )
    if a.run:
        clues = clues.where(Clue.puzzle == a.puzzle)
    rows = sorted(db.execute(union_all(answers, clues)), key=lambda r: r[2] or 0)
    target = next(row[0] for row in rows if row[0] is not None)
    shown = [dict(category=r[3], text=r[4]) for r in rows if r[3] is not None]
    low, high = (2000 if a.mode.endswith(":recent") else 1900), a.date.year
    guesses = []
    for _, year, *_ in rows:
        if year is None:
            continue
        if year < target:
            low = year + 1
        if year > target:
            high = year - 1
        guesses.append(
            dict(
                year=year,
                hint=(
                    "Correct"
                    if year == target
                    else "Earlier" if year > target else "Later"
                ),
            )
        )
    return target, low, high, guesses, shown


def guess(db, a, y, t):
    target, lo, hi, guesses, shown = bounds(db, a)
    if any(g["year"] == y for g in guesses):
        return target, lo, hi, guesses, shown
    check(not a.finished, "This game has ended.", 409)
    check(lo <= y <= hi, f"Choose a year from {lo} to {hi}.", 422)
    check(not a.run or len(a.run["cleared"]) < stage(a), "Round complete.", 409)
    tick(a, t)
    db.add(Guess(attempt=a.id, stage=stage(a), year=y, pos=len(guesses)))
    guesses.append(
        dict(
            year=y,
            hint="Correct" if y == target else "Earlier" if y > target else "Later",
        )
    )
    if y < target:
        lo = y + 1
    if y > target:
        hi = y - 1
    a.misses += int(y != target)
    if a.run:
        if y == target:
            earned = round_points(a)
            a.score += earned
            a.run = dict(a.run, cleared=a.run["cleared"] + [earned])
        finished = len(a.run["cleared"]) == 3 or a.misses - a.run["misses"] == 5
    else:
        a.score = points(a.extras, a.misses)
        finished = y == target or a.misses == 5
    if finished:
        a.finished = True

    return target, lo, hi, guesses, shown


def visible(db, a):
    return (
        db.query(Clue)
        .join(Reveal)
        .filter(Reveal.attempt == a.id, *([Clue.puzzle == a.puzzle] if a.run else []))
        .order_by(Reveal.pos)
        .all()
    )


def year_memory(db, year, shown):
    """Choose one memorable event from the solved year, outside the revealed clues."""
    from content import clue_priority, daily_quality, incident_text, prominence
    from sqlalchemy import case

    def key(text):
        return " ".join(text.casefold().split()).rstrip(".")

    seen = {key(c["text"]) for c in shown}
    candidates = (
        db.query(Fact)
        .filter(Fact.year == year, Fact.verified, Fact.source.isnot(None),
                Fact.difficulty <= 2, Fact.event.isnot(None))
        .order_by(
            case((Fact.id.like("Landmark-%"), 0),
                 (Fact.id.like("Story-%") | Fact.id.like("Focus-%"), 1), else_=2),
            Fact.difficulty, Fact.id,
        )
        .limit(32)
    )
    options = [
        f for f in candidates
        if daily_quality(f) is not None and clue_priority(f) < 3
        and key(incident_text(f)) not in seen
    ]
    if not options:
        # Only fall back to a verified clue from the round if its pool is exhausted.
        return dict(year=year, text=shown[0]["text"], recap=True) if shown else None
    best = min(options, key=lambda f: (clue_priority(f), prominence(f), f.difficulty))
    return dict(year=year, text=incident_text(best))


def response(db, a, t, opponent=None, state=None):
    opening = (
        getattr(a, "_opening", None)
        if not a.misses
        and not a.extras
        and not a.finished
        and not state
        and stage(a) == 1
        else None
    )
    if opening:
        shown = [dict(category=opening.category, text=opening.body)]
        del a._opening
        target, lo, hi, gs = (
            None,
            2000 if a.mode.endswith(":recent") else 1900,
            a.date.year,
            [],
        )
    else:
        target, lo, hi, gs, shown = state or bounds(db, a)
    category = topic(a)
    ladder = None
    if a.run:
        ladder = dict(
            stage=stage(a),
            cleared=a.run["cleared"],
            categories=a.run["levels"][stage(a) - 1]["categories"],
            available=round_points(a),
            guesses=a.misses + len(a.run["cleared"]),
            clues=a.extras + stage(a),
        )
        if stage(a) == 1 and not a.finished:
            ladder["decade"] = (a.run["levels"][0]["year"] // 10) * 10
    obj = dict(
        id=a.id,
        mode="category" if category is not None else a.mode,
        topic=category,
        recent=a.mode.endswith(":recent") if category is not None else None,
        ladder=ladder,
        number=(a.date - DateClass(2026, 1, 1)).days + 1,
        date=str(a.date),
        max=a.date.year,
        low=lo,
        high=hi,
        score=a.score,
        guesses=gs,
        remaining=max(1, int((day_end(t.date()) - t).total_seconds()) + 1),
        clues=shown,
        opponent=opponent,
        timing=a.duration is not None and not a.finished,
    )
    if a.mode == "daily" and gs and gs[-1]["hint"] == "Correct":
        obj["memory"] = year_memory(db, target, shown)
    if a.finished:
        from rankings import result

        return Completed(**obj, result=result(db, a, t, target))
    return Active(**obj)
