import json
import logging
import os
from contextlib import asynccontextmanager
from typing import Literal

from dotenv import load_dotenv
from fastapi import Depends, FastAPI, HTTPException, UploadFile
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import FileResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from groq import AuthenticationError, GroqError, RateLimitError
from pydantic import BaseModel, Field, field_validator

from ai import KNOWLEDGE, RESUME, ROOT, UNAVAILABLE, Assistant
from documents import MAX_BYTES, MAX_CHARS, read_document
from guardrails import REDIRECT, check_job, in_scope, request_limit
from portfolio import PATH, PROJECT_ALIASES, catalog, evidence, load_portfolio, project_names

WEB = ROOT / "web"
PUBLIC_RESUME = ROOT / "public_resume.pdf"
logger = logging.getLogger("uvicorn.error")


@asynccontextmanager
async def lifespan(app):
    load_dotenv(ROOT / ".env")
    key = os.getenv("GROQ_API_KEY", "").strip()
    model = os.getenv("GROQ_MODEL") or "openai/gpt-oss-120b"
    assistant = Assistant(key, model)
    app.state.assistant = assistant
    app.state.limits = {}
    try:
        yield
    finally:
        if assistant.client:
            await assistant.client.close()


app = FastAPI(title="HireMe AI", lifespan=lifespan)
app.mount("/static", StaticFiles(directory=WEB), name="static")


class Message(BaseModel, extra="forbid"):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=6000)


class ChatRequest(BaseModel, extra="forbid"):
    question: str = Field(max_length=6000)
    stream: bool = False
    history: list[Message] = Field(default_factory=list, max_length=12)
    job_description: str = Field(default="", max_length=MAX_CHARS)
    profile_id: str | None = None

    @field_validator("question")
    @classmethod
    def ensure_question(cls, question):
        if not question.strip():
            raise ValueError("Enter a question.")
        return question.strip()


def profile_id():
    source = RESUME.stat().st_mtime_ns if RESUME.is_file() else "portfolio"
    return f"{source}-{PATH.stat().st_mtime_ns}-{KNOWLEDGE.stat().st_mtime_ns}"


@app.get("/")
def home():
    return FileResponse(WEB / "index.html", headers={
        "Cache-Control": "no-cache",
        "Content-Security-Policy": "default-src 'self'; img-src 'self' https://avatars.githubusercontent.com; "
                                   "object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
        "Referrer-Policy": "no-referrer",
    })


@app.get("/api/profile")
def profile():
    return {
        "id": profile_id(),
        "live": app.state.assistant.client is not None,
        "owner": load_portfolio().public(),
        "download": PUBLIC_RESUME.is_file(),
        "photo": (WEB / "assets" / "profile.jpg").is_file(),
    }


@app.get("/api/resume")
def download_resume():
    if not PUBLIC_RESUME.is_file():
        raise HTTPException(404, "No public resume is available.")
    return FileResponse(PUBLIC_RESUME, media_type="application/pdf",
                        filename="Sanket_Kumar_Resume.pdf",
                        headers={"Cache-Control": "no-store"})


@app.post("/api/job-description", dependencies=[Depends(request_limit(12))])
async def read_job_description(file: UploadFile):
    try:
        data = await file.read(MAX_BYTES + 1)
        text = await run_in_threadpool(read_document, file.filename or "", data)
        check_job(text)
        return {"text": text}
    finally:
        await file.close()


def error_details(error):
    if isinstance(error, HTTPException):
        return error.status_code, error.detail
    if isinstance(error, AuthenticationError):
        return 503, UNAVAILABLE
    if isinstance(error, RateLimitError):
        return 429, "The AI service is busy. Please try again in a minute."
    # Do not log recruiter input or raw API errors, which may contain resume data.
    logger.error("Chat failed (%s)", type(error).__name__)
    if isinstance(error, GroqError):
        return 502, "Couldn't get an answer from Groq. Try again or shorten your documents."
    return 500, "Something went wrong while answering. Please try again."


async def chat_events(request, version):
    portfolio = load_portfolio()
    topics = catalog(portfolio)
    projects = [*project_names(portfolio), *PROJECT_ALIASES]
    previous = [
        m.content for m in request.history
        if m.role == "user" and in_scope(m.content, topics=topics, projects=projects)
    ]
    if not in_scope(request.question, has_job=bool(request.job_description),
                    follow_up=bool(previous), topics=topics, projects=projects):
        yield {"delta": REDIRECT}
        yield {"done": True, "redirected": True}
        return

    assistant = app.state.assistant
    if not assistant.client:
        raise HTTPException(503, UNAVAILABLE)
    if assistant.profile_id != version:
        yield {"status": "Reading Sanket’s resume…"}
    resume = await assistant.get_resume(version)
    async for token in assistant.answer(request, resume, portfolio, previous):
        yield {"delta": token}
    yield {"done": True, "evidence": evidence(portfolio, resume, request)}


async def stream_lines(events):
    try:
        async for event in events:
            yield json.dumps(event, ensure_ascii=False) + "\n"
    except Exception as exc:
        # Once streaming starts, the HTTP status has already been sent.
        yield json.dumps({"error": error_details(exc)[1]}) + "\n"


@app.post("/chat", dependencies=[Depends(request_limit(30))])
async def chat(request: ChatRequest):
    version = profile_id()
    if request.profile_id and request.profile_id != version:
        raise HTTPException(409, "The candidate profile changed. Refresh before continuing.")
    check_job(request.job_description)
    events = chat_events(request, version)
    if request.stream:
        return StreamingResponse(
            stream_lines(events), media_type="application/x-ndjson",
            headers={"Cache-Control": "no-store", "X-Accel-Buffering": "no"},
        )

    chunks = []
    try:
        async for event in events:
            if "delta" in event:
                chunks.append(event["delta"])
            if event.pop("done", False):
                return {"answer": "".join(chunks), **event}
    except Exception as exc:
        raise HTTPException(*error_details(exc)) from exc
