"""API kont użytkowników i zapisanych wydarzeń.

Uruchomienie (z katalogu backend/):
    pip install -r requirements.txt
    uvicorn app:app --reload --port 8000

Bezpieczeństwo:
  - hasła hashowane Argon2id (argon2-cffi), nigdy nie są zapisywane jawnie,
  - sesja w ciasteczku HttpOnly + SameSite=Lax; w bazie trzymany jest tylko hash SHA-256 tokenu,
  - zapytania zmieniające dane przyjmują wyłącznie JSON (formularz z obcej strony go nie wyśle bez CORS),
  - prosty limit nieudanych logowań na adres e-mail.
"""

import hashlib
import os
import secrets
import sqlite3
import time
from collections import defaultdict, deque
from contextlib import asynccontextmanager, contextmanager
from datetime import datetime, timedelta, timezone
from typing import Iterator, Optional

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerifyMismatchError
from fastapi import Depends, FastAPI, HTTPException, Request, Response, status
from pydantic import BaseModel, EmailStr, Field

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DB_PATH = os.getenv("USERS_DB_PATH", os.path.join(BASE_DIR, "users.db"))

SESSION_COOKIE = "session"
SESSION_DAYS = 30
# Na produkcji (HTTPS) ustaw COOKIE_SECURE=1, żeby ciasteczko szło tylko szyfrowanym połączeniem.
COOKIE_SECURE = os.getenv("COOKIE_SECURE", "0") == "1"

PASSWORD_MIN_LENGTH = 8
PASSWORD_MAX_LENGTH = 128
LOGIN_MAX_FAILURES = 10           # nieudanych prób ...
LOGIN_FAILURE_WINDOW = 15 * 60    # ... w ciągu 15 minut na jeden e-mail

password_hasher = PasswordHasher()
# hash do porównania, gdy konto nie istnieje – czas odpowiedzi nie zdradza, czy e-mail jest w bazie
_DUMMY_HASH = password_hasher.hash("dummy-password-for-timing")
_login_failures: dict[str, deque[float]] = defaultdict(deque)



# --- BAZA ---
def init_db() -> None:
    with sqlite3.connect(DB_PATH) as conn:
        conn.executescript(
            """
            PRAGMA foreign_keys = ON;
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                email TEXT NOT NULL UNIQUE,
                password_hash TEXT NOT NULL,
                created_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS sessions (
                token_hash TEXT PRIMARY KEY,
                user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                expires_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS saved_events (
                user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                event_id TEXT NOT NULL,
                saved_at TEXT NOT NULL,
                PRIMARY KEY (user_id, event_id)
            );
            CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
            """
        )


@contextmanager
def db() -> Iterator[sqlite3.Connection]:
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    try:
        yield conn
        conn.commit()
    finally:
        conn.close()


@asynccontextmanager
async def lifespan(_: FastAPI):
    init_db()
    yield


app = FastAPI(title="RUN.ING API", lifespan=lifespan)


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _hash_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


# --- MODELE ---
class Credentials(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=PASSWORD_MAX_LENGTH)


class RegisterRequest(Credentials):
    password: str = Field(min_length=PASSWORD_MIN_LENGTH, max_length=PASSWORD_MAX_LENGTH)


class UserOut(BaseModel):
    email: str


class SaveRequest(BaseModel):
    event_id: str = Field(min_length=1, max_length=128)


# --- SESJE ---
def _start_session(response: Response, user_id: int) -> None:
    token = secrets.token_urlsafe(32)
    expires = _now() + timedelta(days=SESSION_DAYS)
    with db() as conn:
        conn.execute("DELETE FROM sessions WHERE expires_at < ?", (_now().isoformat(),))
        conn.execute(
            "INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)",
            (_hash_token(token), user_id, expires.isoformat()),
        )
    response.set_cookie(
        SESSION_COOKIE,
        token,
        max_age=SESSION_DAYS * 24 * 3600,
        httponly=True,
        samesite="lax",
        secure=COOKIE_SECURE,
        path="/",
    )


def current_user_optional(request: Request) -> Optional[sqlite3.Row]:
    token = request.cookies.get(SESSION_COOKIE)
    if not token:
        return None
    with db() as conn:
        return conn.execute(
            """
            SELECT users.id, users.email FROM sessions
            JOIN users ON users.id = sessions.user_id
            WHERE sessions.token_hash = ? AND sessions.expires_at > ?
            """,
            (_hash_token(token), _now().isoformat()),
        ).fetchone()


def current_user(user: Optional[sqlite3.Row] = Depends(current_user_optional)) -> sqlite3.Row:
    if user is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Musisz być zalogowany.")
    return user


def _too_many_failures(email: str) -> bool:
    attempts = _login_failures[email]
    cutoff = time.monotonic() - LOGIN_FAILURE_WINDOW
    while attempts and attempts[0] < cutoff:
        attempts.popleft()
    return len(attempts) >= LOGIN_MAX_FAILURES


# --- ENDPOINTY: KONTO ---
@app.post("/api/auth/register", response_model=UserOut, status_code=status.HTTP_201_CREATED)
def register(body: RegisterRequest, response: Response) -> UserOut:
    email = body.email.lower()
    password_hash = password_hasher.hash(body.password)
    try:
        with db() as conn:
            cursor = conn.execute(
                "INSERT INTO users (email, password_hash, created_at) VALUES (?, ?, ?)",
                (email, password_hash, _now().isoformat()),
            )
            user_id = cursor.lastrowid
    except sqlite3.IntegrityError:
        raise HTTPException(status.HTTP_409_CONFLICT, "Konto z tym adresem e-mail już istnieje.")
    _start_session(response, user_id)
    return UserOut(email=email)


@app.post("/api/auth/login", response_model=UserOut)
def login(body: Credentials, response: Response) -> UserOut:
    email = body.email.lower()
    if _too_many_failures(email):
        raise HTTPException(
            status.HTTP_429_TOO_MANY_REQUESTS, "Zbyt wiele nieudanych prób. Spróbuj za kilkanaście minut."
        )
    with db() as conn:
        user = conn.execute("SELECT id, password_hash FROM users WHERE email = ?", (email,)).fetchone()

    try:
        password_hasher.verify(user["password_hash"] if user else _DUMMY_HASH, body.password)
        ok = user is not None
    except (VerifyMismatchError, InvalidHashError):
        ok = False

    if not ok:
        _login_failures[email].append(time.monotonic())
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Nieprawidłowy e-mail lub hasło.")

    _login_failures.pop(email, None)
    if password_hasher.check_needs_rehash(user["password_hash"]):
        with db() as conn:
            conn.execute(
                "UPDATE users SET password_hash = ? WHERE id = ?",
                (password_hasher.hash(body.password), user["id"]),
            )
    _start_session(response, user["id"])
    return UserOut(email=email)


@app.post("/api/auth/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(request: Request, response: Response) -> None:
    token = request.cookies.get(SESSION_COOKIE)
    if token:
        with db() as conn:
            conn.execute("DELETE FROM sessions WHERE token_hash = ?", (_hash_token(token),))
    response.delete_cookie(SESSION_COOKIE, path="/")


@app.get("/api/auth/me", response_model=Optional[UserOut])
def me(user: Optional[sqlite3.Row] = Depends(current_user_optional)) -> Optional[UserOut]:
    return UserOut(email=user["email"]) if user else None


# --- ENDPOINTY: ZAPISANE WYDARZENIA ---
@app.get("/api/saved-events", response_model=list[str])
def list_saved(user: sqlite3.Row = Depends(current_user)) -> list[str]:
    with db() as conn:
        rows = conn.execute(
            "SELECT event_id FROM saved_events WHERE user_id = ? ORDER BY saved_at DESC", (user["id"],)
        ).fetchall()
    return [row["event_id"] for row in rows]


@app.post("/api/saved-events", status_code=status.HTTP_204_NO_CONTENT)
def save_event(body: SaveRequest, user: sqlite3.Row = Depends(current_user)) -> None:
    with db() as conn:
        conn.execute(
            "INSERT OR IGNORE INTO saved_events (user_id, event_id, saved_at) VALUES (?, ?, ?)",
            (user["id"], body.event_id, _now().isoformat()),
        )


@app.delete("/api/saved-events/{event_id}", status_code=status.HTTP_204_NO_CONTENT)
def unsave_event(event_id: str, user: sqlite3.Row = Depends(current_user)) -> None:
    with db() as conn:
        conn.execute("DELETE FROM saved_events WHERE user_id = ? AND event_id = ?", (user["id"], event_id))
