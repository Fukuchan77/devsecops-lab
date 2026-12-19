import sqlite3
import threading
from collections.abc import Awaitable, Callable
from typing import Annotated

from fastapi import Depends, FastAPI, Header, HTTPException, Request, Response, status
from pydantic import BaseModel, Field

ALLOWED_DEMO_USERS = frozenset({"alice", "bob"})

app = FastAPI(title="DevSecOps Lab Python API", version="1.0.0")

_db_lock = threading.Lock()
_conn = sqlite3.connect(":memory:", check_same_thread=False)
_conn.row_factory = sqlite3.Row


def _init_db() -> None:
    with _db_lock:
        _conn.execute(
            """
            CREATE TABLE IF NOT EXISTS notes (
                id INTEGER PRIMARY KEY,
                owner TEXT NOT NULL,
                title TEXT NOT NULL,
                secret_flag TEXT
            )
            """
        )
        _conn.execute("DELETE FROM notes")
        _conn.executemany(
            "INSERT INTO notes (id, owner, title, secret_flag) VALUES (?, ?, ?, ?)",
            [
                (1, "alice", "Alice's Public Note", "INTERNAL_ONLY_A"),
                (2, "bob", "Bob's Confidential Note", "INTERNAL_ONLY_B"),
            ],
        )
        _conn.commit()


_init_db()


class NoteResponse(BaseModel):
    id: int
    owner: str
    title: str


class NoteSearchQuery(BaseModel):
    keyword: str = Field(min_length=1, max_length=50)


@app.middleware("http")
async def add_security_headers(
    request: Request,
    call_next: Callable[[Request], Awaitable[Response]],
) -> Response:
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Content-Security-Policy"] = "default-src 'none'; frame-ancestors 'none'"
    response.headers["Cache-Control"] = "no-store"
    return response


def get_current_user(x_user: Annotated[str | None, Header()] = None) -> str:
    if x_user is None or x_user not in ALLOWED_DEMO_USERS:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required",
        )
    return x_user


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/notes/{note_id}", response_model=NoteResponse)
def get_note(
    note_id: int,
    current_user: Annotated[str, Depends(get_current_user)],
) -> NoteResponse:
    with _db_lock:
        row = _conn.execute(
            "SELECT id, owner, title FROM notes WHERE id = ?",
            (note_id,),
        ).fetchone()
    if row is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Note not found",
        )
    if row["owner"] != current_user:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Forbidden",
        )
    return NoteResponse(id=row["id"], owner=row["owner"], title=row["title"])


@app.post("/notes/search", response_model=list[NoteResponse])
def search_notes(
    query: NoteSearchQuery,
    current_user: Annotated[str, Depends(get_current_user)],
) -> list[NoteResponse]:
    pattern = f"%{query.keyword}%"
    with _db_lock:
        rows = _conn.execute(
            "SELECT id, owner, title FROM notes WHERE owner = ? AND title LIKE ?",
            (current_user, pattern),
        ).fetchall()
    return [NoteResponse(id=row["id"], owner=row["owner"], title=row["title"]) for row in rows]
