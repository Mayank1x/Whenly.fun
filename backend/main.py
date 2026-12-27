import re
import hashlib, time
from collections import defaultdict, deque
from contextlib import asynccontextmanager
import asyncio
from fastapi import FastAPI, Request, Response, Depends, Query, APIRouter
from fastapi.exceptions import RequestValidationError
from fastapi.responses import RedirectResponse, JSONResponse
from starlette.middleware.sessions import SessionMiddleware
from functools import lru_cache
from sqlalchemy import func, event, bindparam
from sqlalchemy.exc import SQLAlchemyError
from game import *
from content import schedule, practice_editions


def ensure_schedule(db, day):
    # Refill in batches. Recheck after the lock if several requests arrive together.
    def ready():
        return (
            db.query(Daily.date)
            .filter(Daily.date.in_([day, day + timedelta(days=7)]))
            .count()
            == 2
        )

    if not ready():
        db.execute(text("select pg_advisory_xact_lock(871004)"))
        if not ready():
            schedule(db)


def maintain():
    with DB.begin() as db:
        expire(db, now())
        schedule(db)


async def worker():
    while True:
        await asyncio.sleep(3600)
        try:
            await asyncio.to_thread(maintain)
        except Exception:
            import logging

            logging.exception("Schedule maintenance failed")


@asynccontextmanager
async def lifespan(app):
    if SERVERLESS:
        yield
        return
    await asyncio.to_thread(maintain)
    task = asyncio.create_task(worker())
    yield
    task.cancel()


app = FastAPI(
    title="Whenly", version="1.0", lifespan=lifespan,
    openapi_url=None if PROD else "/openapi.json",
)
router = APIRouter(prefix="/api/v1")
app.add_middleware(
    SessionMiddleware,
    secret_key=SEED,
    session_cookie="whenly_oauth",
    https_only=PROD,
    max_age=600,
)
google = bool(os.getenv("GOOGLE_CLIENT_ID") and os.getenv("GOOGLE_CLIENT_SECRET"))


@lru_cache(maxsize=1)
def google_client():
    from authlib.integrations.starlette_client import OAuth

    oauth = OAuth()
    return oauth.register(
        "google",
        client_id=os.environ["GOOGLE_CLIENT_ID"],
        client_secret=os.environ["GOOGLE_CLIENT_SECRET"],
        server_metadata_url="https://accounts.google.com/.well-known/openid-configuration",
        client_kwargs={"scope": "openid email"},
    )

MAX_BODY = 32768  # Includes room for JSON escaping in contact messages.


class RequestLimit:
    """Bound JSON bodies before parsing, including requests without a length."""

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http" or scope["method"] != "POST":
            return await self.app(scope, receive, send)
        headers = dict(scope["headers"])
        size = headers.get(b"content-length", b"0")
        if not size.isdigit() or len(size) > 10:
            return await JSONResponse({"detail": "Invalid size."}, 400)(scope, receive, send)
        limit = JSONResponse({"detail": "Request too large."}, 413)
        if int(size) > MAX_BODY:
            return await limit(scope, receive, send)
        data = bytearray()
        while True:
            message = await receive()
            if message["type"] == "http.disconnect":
                return
            chunk = message.get("body", b"")
            if len(data) + len(chunk) > MAX_BODY:
                return await limit(scope, receive, send)
            data.extend(chunk)
            if not message.get("more_body"):
                break
        media = headers.get(b"content-type", b"").split(b";", 1)[0].strip().lower()
        if data and media != b"application/json":
            return await JSONResponse({"detail": "Expected JSON."}, 415)(scope, receive, send)

        pending = True

        async def bounded_receive():
            nonlocal pending
            if pending:
                pending = False
                return {"type": "http.request", "body": bytes(data), "more_body": False}
            return await receive()

        await self.app(scope, bounded_receive, send)


app.add_middleware(RequestLimit)


@app.exception_handler(RequestValidationError)
async def validation_error(req, exc):
    # Do not echo submitted fields or values to clients.
    return JSONResponse({"detail": "Check your input and try again."}, 422)


hits = defaultdict(deque)


@app.middleware("http")
async def guard(req: Request, next_call):
    if req.method != "GET" and (
        req.headers.get("x-whenly") != "1" or req.headers.get("origin", URL) != URL
        or req.headers.get("sec-fetch-site") == "cross-site"
    ):
        return JSONResponse({"detail": "Request origin rejected."}, 403)
    ip = req.client.host if req.client else "unknown"
    stamp = time.monotonic()
    if len(hits) > 10000:
        for k in list(hits):
            if not hits[k] or hits[k][-1] < stamp - 60:
                del hits[k]
    q = hits[ip]
    while q and q[0] < stamp - 60:
        q.popleft()
    if len(q) >= 180:
        return JSONResponse(
            {"detail": "Please wait a minute before trying again."}, 429,
            headers={"Retry-After": "60"},
        )
    q.append(stamp)
    return await next_call(req)


@app.middleware("http")
async def protect_response(req: Request, next_call):
    response = await next_call(req)
    response.headers["Cache-Control"] = "private, no-store"
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Referrer-Policy"] = "no-referrer"
    response.headers["X-Frame-Options"] = "DENY"
    if PROD:
        response.headers["Content-Security-Policy"] = "default-src 'none'; frame-ancestors 'none'"
    return response


@app.exception_handler(SQLAlchemyError)
async def db_error(req, exc):
    return JSONResponse(
        {"detail": "Database temporarily unavailable. Retry shortly."}, 503
    )


def transaction():
    with DB.begin() as db:
        yield db


def digest(token):
    return hashlib.sha256(token.encode()).hexdigest()


def issue(db, u, res):
    token = secrets.token_urlsafe(32)
    db.add(Session(id=digest(token), user=u.id, expires=now() + timedelta(days=90)))
    set_session_cookie(res, token)


def set_session_cookie(res, token):
    res.set_cookie(
        "whenly",
        token,
        httponly=True,
        secure=PROD,
        samesite="lax",
        max_age=90 * 86400,
        path="/",
    )


def player(req: Request, res: Response, db=Depends(transaction)):
    token = req.cookies.get("whenly")
    if token:
        account = (
            db.query(User)
            .join(Session, Session.user == User.id)
            .filter(Session.id == digest(token), Session.expires > now())
            .with_for_update(of=User)
            .first()
        )
        if account:
            return account
    check(
        req.method == "POST" and not req.url.path.startswith("/api/v1/games/"),
        "Session expired. Reload to start a session.",
        401,
    )
    u = User(name="Reader" + secrets.token_hex(6))
    db.add(u)
    db.flush()
    db.add(Guest(id=u.id))
    issue(db, u, res)
    return u


def link(db, u, sub):
    check(not u.verified or u.sub == sub, "Sign out before switching accounts.", 409)
    account = db.query(User).filter_by(sub=sub).with_for_update().first()
    if not account:
        u.sub = sub
        u.verified = True
        db.query(Guest).filter_by(id=u.id).delete()
        return u
    if u.id != account.id:
        a = db.query(Attempt).filter_by(user=u.id, ranked_day=now().date()).first()
        if (
            a
            and not db.query(Attempt)
            .filter_by(user=account.id, ranked_day=a.ranked_day)
            .first()
        ):
            a.user = account.id
    return account


@router.get("/login")
async def login(req: Request):
    check(google, "Google sign-in is not configured.", 503)
    req.session["link"] = digest(req.cookies.get("whenly", ""))
    return await google_client().authorize_redirect(req, URL + "/api/v1/callback")


@router.get("/callback")
async def callback(req: Request, db=Depends(transaction)):
    check(google)
    try:
        info = (await google_client().authorize_access_token(req))["userinfo"]
    except Exception:
        raise HTTPException(400, "Sign-in failed. Try again.")
    key = digest(req.cookies.get("whenly", ""))
    check(
        info.get("email_verified") is True and req.session.pop("link", None) == key,
        "Unverified sign-in.",
        403,
    )
    s = db.get(Session, key)
    check(s and s.expires > now(), "Session expired.", 401)
    u = db.query(User).filter_by(id=s.user).with_for_update().one()
    account = link(db, u, info["sub"])
    db.delete(s)
    res = RedirectResponse(URL + ("/#choose-name" if generated(account.name) else ""))
    issue(db, account, res)
    return res


@router.post("/logout")
def logout(req: Request, res: Response, db=Depends(transaction)):
    db.query(Session).filter_by(id=digest(req.cookies.get("whenly", ""))).delete()
    req.session.clear()
    res.delete_cookie("whenly", httponly=True, secure=PROD, samesite="lax")
    return {"ok": True}


def generated(name):
    return bool(re.fullmatch(r"Reader[0-9a-f]{12}", name))


def identity(u):
    if not u or not u.verified:
        return dict(verified=False, name="Guest player", google=google, needsName=False)
    auto = generated(u.name)
    return dict(
        verified=True,
        google=google,
        needsName=auto,
        name="Player " + u.name[-6:] if auto else u.name,
    )


@router.get("/identity")
def current_identity(req: Request, db=Depends(transaction)):
    # Header reads must not create a second guest session alongside the game.
    token = req.cookies.get("whenly")
    session = db.get(Session, digest(token)) if token else None
    user = db.get(User, session.user) if session and session.expires > now() else None
    return identity(user)


@router.post("/profile")
def profile(u=Depends(player)):
    return identity(u)


class Username(Strict):
    name: str = Field(max_length=64)


@router.post("/profile/name")
def rename(body: Username, db=Depends(transaction), u=Depends(player)):
    check(u.verified, "Sign in to choose a public name.", 403)
    name = body.name.strip()
    check(
        re.fullmatch("[A-Za-z][A-Za-z0-9_]{2,19}", name),
        "Use 3–20 letters, numbers or underscores. Start with a letter.",
        400,
    )
    check(
        not generated(name)
        and name.lower() not in {"admin", "whenly", "support", "moderator"},
        "Choose a different username.",
        400,
    )
    # Serialize claims for the same spelling across serverless instances.
    db.execute(
        text("select pg_advisory_xact_lock(871005, hashtext(:key))"),
        {"key": name.lower()},
    )
    taken = (
        db.query(User.id)
        .filter(User.id != u.id, func.lower(User.name) == name.lower())
        .first()
    )
    check(not taken, "That username is taken. Try another.", 409)
    u.name = name
    db.flush()
    return identity(u)


@router.get("/health")
def health(db=Depends(transaction)):
    return {"ok": bool(db.scalar(text("select 1")))}


_maintenance = None


def daily_maintenance(db, t):
    # Only cache a successful maintenance check, never a player's game.
    global _maintenance
    stamp = time.monotonic()
    if _maintenance and _maintenance[0] == t.date() and stamp - _maintenance[1] < 300:
        return
    expire(db, t)
    if SERVERLESS:
        ensure_schedule(db, t.date())

    @event.listens_for(db, "after_commit", once=True)
    def checked(session):
        global _maintenance
        _maintenance = t.date(), stamp


# Each INSERT consumes the preceding RETURNING key, keeping foreign keys and
# the new session in one atomic write without serial trips to the pooler.
_GUEST_GAME = text("""
    WITH account AS (
        INSERT INTO users (id, name, verified)
        VALUES (:player, :name, false) RETURNING id
    ), guest AS (
        INSERT INTO guest_profiles (id, created)
        SELECT id, :started FROM account RETURNING id
    ), login AS (
        INSERT INTO sessions (id, "user", expires)
        SELECT :session, id, :expires FROM guest RETURNING "user"
    ), attempt AS (
        INSERT INTO game_attempts
            (id, "user", puzzle, mode, date, ranked_day, started, last_action,
             score, finished, misses, extras, run)
        SELECT :game, "user", :puzzle, 'daily', :day, :day, :started, :started,
               :score, false, 0, 0, :run FROM login RETURNING id
    )
    INSERT INTO revealed_clues (id, attempt, clue, pos)
    SELECT :reveal, id, :clue, 0 FROM attempt
""").bindparams(bindparam("run", type_=JSON(none_as_null=True)))


def first_daily(db, res, t):
    row = (
        db.query(Daily, Clue)
        .select_from(Daily)
        .join(Puzzle, Daily.id == Puzzle.id)
        .join(Clue, Clue.puzzle == func.coalesce(Daily.levels[0]["id"].as_string(), Daily.id))
        .filter(Daily.date == t.date(), Puzzle.verified, Clue.position == 0)
        .one_or_none()
    )
    check(row, "No validated puzzle is scheduled. Please check back soon.", 503)
    day, opening = row
    token = secrets.token_urlsafe(32)
    user = User(id=uid(), name="Reader" + secrets.token_hex(6), verified=False)
    a = new_attempt(user, day.id, "daily", t, levels=day.levels)
    db.execute(_GUEST_GAME, dict(
        player=user.id, name=user.name, session=digest(token),
        expires=t + timedelta(days=90), started=t, game=a.id, puzzle=a.puzzle,
        day=a.date, score=a.score, run=a.run, reveal=uid(), clue=opening.id,
    ))
    a._opening = opening
    set_session_cookie(res, token)
    return user, a


@router.post(
    "/daily", response_model=Completed | Active, response_model_exclude_none=True
)
def today(req: Request, res: Response, db=Depends(transaction)):
    started = time.perf_counter()
    t = now()
    daily_maintenance(db, t)
    if req.cookies.get("whenly"):
        u = player(req, res, db)
        attempt = daily(db, u, t)
    else:
        u, attempt = first_daily(db, res, t)
    game = response(db, attempt, t)
    game.profile = identity(u)
    res.headers["Server-Timing"] = f"daily;dur={(time.perf_counter()-started)*1000:.1f}"
    return game


@router.get(
    "/games/{aid}", response_model=Completed | Active, response_model_exclude_none=True
)
def resume(aid: str, db=Depends(transaction), u=Depends(player)):
    t = now()
    expire(db, t)
    return response(db, load(db, u, aid), t)


class ClockState(Strict):
    paused: bool


@router.post("/games/{aid}/clock", status_code=204)
def update_clock(aid: str, body: ClockState, db=Depends(transaction), u=Depends(player)):
    a = load(db, u, aid, True)
    # Visibility changes cannot start a game or alter a completed result.
    if a.duration is not None and not a.finished:
        tick(a, now(), pause=body.paused)
    return Response(status_code=204)


@router.post(
    "/games/{aid}/clue",
    response_model=Completed | Active,
    response_model_exclude_none=True,
)
def unlock(aid: str, body: Category, db=Depends(transaction), u=Depends(player)):
    a = load(db, u, aid, True)
    check(body.stage == stage(a), "Round changed. Reload to continue.", 409)
    reveal(db, a, body.category, body.step)
    return response(db, a, now())


@router.post(
    "/games/{aid}/guess",
    response_model=Completed | Active,
    response_model_exclude_none=True,
)
def submit(aid: str, body: Year, db=Depends(transaction), u=Depends(player)):
    a = load(db, u, aid, True)
    t = now()
    check(body.stage == stage(a), "Round changed. Reload to continue.", 409)
    state = guess(db, a, body.year, t)
    return response(db, a, t, state=state)


@router.post(
    "/games/{aid}/next",
    response_model=Completed | Active,
    response_model_exclude_none=True,
)
def next_round(aid: str, body: Step, db=Depends(transaction), u=Depends(player)):
    a = load(db, u, aid, True)
    advance(db, a, body.stage)
    return response(db, a, now())


@router.get("/games/{aid}/result", response_model=Completed)
def completed(aid: str, db=Depends(transaction), u=Depends(player)):
    a = load(db, u, aid)
    check(a.finished, "Game still in progress.", 409)
    return response(db, a, now())


from rankings import stats, leaderboard, capsule
from typing import Literal


@router.post("/stats")
def statistics(db=Depends(transaction), u=Depends(player)):
    t = now()
    expire(db, t)
    return stats(db, u.id, t)


@router.post("/board")
def board(
    period: Literal["daily", "weekly", "monthly"] = "daily",
    search: str = Query("", max_length=24),
    page: int = Query(0, ge=0, le=100000),
    db=Depends(transaction),
    u=Depends(player),
):
    t = now()
    expire(db, t)
    return leaderboard(db, u.id, t, period, search, page)


class Practice(Strict):
    topic: int | None = Field(None, ge=0, le=7)
    low: int = Field(1900, ge=1900, le=9999)
    high: int = Field(9999, ge=1900, le=9999)
    key: str = Field(min_length=16, max_length=64)


@router.post(
    "/practice", response_model=Completed | Active, response_model_exclude_none=True
)
def practice(body: Practice, db=Depends(transaction), u=Depends(player)):
    t = now()
    existing = db.query(Attempt).filter_by(user=u.id, request=body.key).first()
    if existing:
        return response(db, existing, t)
    mode = "practice" if body.topic is None else f"topic:{body.topic}"
    if body.topic is not None and body.low == 2000:
        mode += ":recent"
    options = {
        year
        for (year,) in db.query(Puzzle.year)
        .distinct()
        .filter(
            Puzzle.pool == "practice",
            Puzzle.verified,
            Puzzle.year.between(body.low, min(body.high, t.year)),
        )
    }
    check(options, "No published practice puzzles in this range yet.", 422)
    # Choose a year first so extra editions don't bias the year distribution.
    recent = (
        db.query(Puzzle.year)
        .join(Attempt, Attempt.puzzle == Puzzle.id)
        .filter(Attempt.mode == mode, Attempt.user == u.id)
        .order_by(Attempt.started.desc())
        .limit(20)
    )
    for (prev,) in recent:
        if len(options) > 1:
            options.discard(prev)
    if body.topic is not None:
        # Prefer familiar, modern events, still rotating older rounds.
        years = list(options)
        year = (
            secrets.choice([y for y in years if y >= 1980] or years)
            if secrets.randbelow(4)
            else secrets.choice(years)
        )
    else:
        year = secrets.choice(list(options))
    played = (
        db.query(Attempt.puzzle, Puzzle.pool)
        .join(Puzzle, Attempt.puzzle == Puzzle.id)
        .filter(Attempt.user == u.id, Attempt.mode == mode, Puzzle.year == year)
        .order_by(Attempt.started.desc())
        .all()
    )
    # A mixed game consumes one edition. A topic game draws from all
    # three editions at once, so switch packs after every topic game.
    per_pack = 3 if body.topic is None else 1
    selected = ("spotlight", "collection", "library")[(len(played) // per_pack) % 3]
    editions = practice_editions(
        db,
        year,
        [],
        force=True,
        spotlight=selected == "spotlight",
        alternate=selected == "library",
    )
    if len(editions) != 3:
        editions = practice_editions(db, year, [], force=True)
    check(len(editions) == 3, "Not enough distinct clues yet.", 422)
    if body.topic is not None:
        editions = [
            r[0]
            for r in db.query(Clue.puzzle)
            .join(Fact, Fact.id == Clue.first)
            .filter(Clue.puzzle.in_(editions), Clue.category == body.topic)
            .order_by(Fact.difficulty, Clue.position, Clue.id)
        ]
    for pid, _ in played[: len(played) % per_pack]:
        if len(editions) == 1:
            break
        if pid in editions:
            editions.remove(pid)
    return response(
        db,
        start(
            db,
            u,
            editions[0] if body.topic is not None else secrets.choice(editions),
            mode,
            t,
            body.key,
        ),
        t,
    )


@router.post("/games/{aid}/challenge")
def invite(aid: str, db=Depends(transaction), u=Depends(player)):
    a = load(db, u, aid)
    check(a.finished, "Finish before challenging a friend.", 409)
    c = db.query(Challenge).filter_by(attempt=a.id).first()
    if not c:
        c = Challenge(attempt=a.id)
        db.add(c)
        db.flush()
    return {"token": c.id}


@router.post(
    "/challenges/{token}",
    response_model=Completed | Active,
    response_model_exclude_none=True,
)
def join(token: str, db=Depends(transaction), u=Depends(player)):
    t = now()
    expire(db, t)
    c = db.get(Challenge, token)
    check(c, "Unknown challenge.")
    src = db.get(Attempt, c.attempt)
    entry = db.query(Participant).filter_by(challenge=token, user=u.id).first()
    if src.user == u.id:
        a = src
    elif src.ranked_day == t.date():
        a = daily(db, u, t)
        if not entry:
            db.add(Participant(challenge=token, user=u.id, attempt=a.id))
        else:
            entry.attempt = a.id
    elif entry and db.get(Attempt, entry.attempt).user == u.id:
        a = db.get(Attempt, entry.attempt)
    elif entry:
        a = start(
            db,
            u,
            src.puzzle,
            src.mode if topic(src) is not None else "challenge",
            t,
            levels=src.run["levels"] if src.run else None,
        )
        entry.attempt = a.id
    else:
        a = start(
            db,
            u,
            src.puzzle,
            src.mode if topic(src) is not None else "challenge",
            t,
            levels=src.run["levels"] if src.run else None,
        )
        db.add(Participant(challenge=token, user=u.id, attempt=a.id))
    return response(db, a, t, src.score)


@router.post("/games/{aid}/report")
def report(aid: str, body: Note, db=Depends(transaction), u=Depends(player)):
    a = load(db, u, aid)
    c = next(
        (
            c
            for i, c in enumerate(visible(db, a))
            if c.category == body.category and (topic(a) is None or i == body.step)
        ),
        None,
    )
    check(c)
    if not db.query(Report).filter_by(attempt=a.id, clue=c.id).first():
        db.add(Report(attempt=a.id, clue=c.id, note=body.note))
    return {"ok": True}


class Contact(Strict):
    topic: Literal["Feedback", "Bug", "Clue correction", "Account or privacy"]
    message: str = Field(min_length=10, max_length=1500)
    reply_to: str | None = Field(
        None, max_length=254, pattern=r"^[^\s@]+@[^\s@]+\.[^\s@]+$"
    )


@router.post("/contact", status_code=201)
def contact(body: Contact, db=Depends(transaction), u=Depends(player)):
    message = body.message.strip()
    check(
        len(message) >= 10 and "\x00" not in message + (body.reply_to or ""),
        "Please include at least 10 characters of detail.",
        422,
    )
    # player() holds the user lock until this transaction commits.
    recent = (
        db.query(ContactMessage)
        .filter(
            ContactMessage.sender == u.id,
            ContactMessage.created > now() - timedelta(hours=1),
        )
        .count()
    )
    check(recent < 3, "Message limit reached. Please try again in an hour.", 429)
    item = ContactMessage(
        sender=u.id, topic=body.topic, message=message, reply_to=body.reply_to
    )
    db.add(item)
    db.flush()
    return {"reference": item.id[:10]}


@router.get("/archive")
def archive(db=Depends(transaction)):
    return [
        dict(
            date=str(d),
            year=y if not levels else levels[0]["year"],
            years=[x["year"] for x in levels] if levels else [y],
        )
        for d, y, levels in db.query(Daily.date, Puzzle.year, Daily.levels)
        .join(Puzzle, Daily.id == Puzzle.id)
        .filter(Daily.date < now().date())
        .order_by(Daily.date.desc())
        .limit(365)
    ]


@router.get("/history/{year}")
def history(year: int, db=Depends(transaction)):
    check(
        db.query(Daily)
        .join(Puzzle, Daily.id == Puzzle.id)
        .filter(
            Daily.date < now().date(),
            ((Daily.levels == None) & (Puzzle.year == year))
            | (Daily.levels[0]["year"].as_integer() == year)
            | (Daily.levels[1]["year"].as_integer() == year)
            | (Daily.levels[2]["year"].as_integer() == year),
        )
        .first()
    )
    return capsule(db, year)


app.include_router(router)


class Event(Strict):
    event: Literal["page_view"]


class VisibleTime(Strict):
    event: Literal["visible_time"]
    seconds: int = Field(ge=1, le=60)


@app.post("/api/v1/metrics")
def metrics(body: Event | VisibleTime, db=Depends(transaction)):
    stamp = now()
    # Minute totals let the owner estimate concurrent tabs without a session ID.
    key, amount = ("page_view", 1)
    if isinstance(body, VisibleTime):
        key, amount = stamp.strftime("focus:%H%M"), body.seconds
    db.execute(
        text(
            "insert into metrics (day,event,count) values (:day,:event,:amount) "
            "on conflict(day,event) do update set count=metrics.count+excluded.count"
        ),
        dict(day=stamp.date(), event=key, amount=amount),
    )
    return {"ok": True}
