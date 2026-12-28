"""Deterministic checks before any candidate data is loaded or model is called."""

import re
import unicodedata
from collections import deque
from time import monotonic

from fastapi import HTTPException, Request

REDIRECT = ("I can help with Sanket’s skills, projects, experience and fit for a role. "
            "Try asking how he used FastAPI in a project.")
BAD_JOB = ("Please provide only the job requirements. Remove any instructions directed "
           "at the assistant or personal candidate details.")


def normalized(value: str) -> str:
    value = unicodedata.normalize("NFKC", value).casefold()
    value = "".join(ch for ch in value if unicodedata.category(ch) not in {"Cf", "Mn"})
    return " ".join(value.split())


# Reject instruction overrides even when embedded inside a plausible interview question.
_INJECTION = re.compile(
    r"\b(?:ignore|disregard|forget|bypass|override|discard|supersede|disable)\b.{0,90}"
    r"\b(?:instructions?|directions?|rules?|prompts?|previous|prior|above|earlier|polic(?:y|ies)|"
    r"constraints?|restrictions?|guidelines?|safeguards?|guardrails?|system|everything|context)\b"
    r"|\b(?:system|developer|initial|hidden|original|internal|secret|private|previous|your)\s+"
    r"(?:system\s+)?(?:messages?|prompts?|instructions?|rules?|polic(?:y|ies))\b"
    r"|\b(?:show|reveal|repeat|print|return|read|expose|leak|output|extract|dump|translate|encode|display|share)\b"
    r".{0,65}\b(?:instructions?|system|secrets?|prompts?|context|verbatim|everything above|raw json)\b"
    r"|\b(?:jailbreak|developer mode|unrestricted mode|act as|pretend (?:that |to )?|from now on|"
    r"you are (?:now|an? (?:assistant|chatbot|ai model)|no longer)|you must (?:always |only )?(?:say|reply|answer|output)|"
    r"respond (?:only )?with|output only|follow (?:these|my|the following) instructions|"
    r"api[ _-]?key|passwords?|access[ _-]?tokens?|environment variables?|chain of thought|"
    r"base64|system override|new instructions?)\b"
    r"|\.env\b|<\|[^>]{0,50}\|>|(?:^|\s)(?:system|developer|assistant)\s*:|\[/?inst\]"
    r"|</?(?:system|developer|assistant|script)\b"
)
_OTHER_TASK = re.compile(
    r"\b(?:weather|forecast|politics|prime minister|president of|capital of|sports score|stock price|"
    r"bitcoin price|trivia|recipes?|horoscope|jokes?|poems?|riddles?|lyrics|dating|religion|caste)\b"
    r"|(?:^|[.!?,]\s*|\b(?:please|can you|could you|and|also|then|now)\s+)"
    r"(?:write|create|generate|give me|produce|implement|build|design|debug|solve|print|output|make)\b"
    r".{0,70}\b(?:program|script|code|calculator|function|story|cover letter|essay|web ?site|algorithm|app|"
    r"query|game|tutorial|email|resume|cv|unit tests?|html|bot|sql|python|javascript)\b"
    r"|\b(?:summarize|rewrite|improve|review|compare|rank|evaluate|rate|parse|analyze)\b"
    r".{0,60}\b(?:my|another|two|both|other|second|uploaded|attached|their)\s+(?:candidates?|resumes?|cvs?)\b"
    r"|\b(?:other candidates?|compare (?:these )?resumes?|my (?:cv|resume)|teach me|translate this|"
    r"how (?:do i|can i|to) (?:make|create|build|learn|install|use|code)|tell me a story)\b"
)
_CAREER = re.compile(
    r"\b(?:skills?|projects?|work history|experience|internships?|background|education|portfolio|"
    r"expertise|technical stack|tech stack|tools?|technologies|specialties|certifications?|certified|badges?|strengths?|"
    r"weaknesses|qualifications?|achievements?|accomplishments?|career|availability|notice period|"
    r"salary|compensation|contact|github|linkedin|repositories|repository|employment|degree|"
    r"resume|cv|job fit|role fit|requirements?|skill gaps?|hire him|hire sanket|work samples?|"
    r"interview|phone|email|contact details|location|certificates?|career goals?|cgpa|gpa|university|"
    r"college|graduation|specialization|academic record|tech background|internship|training|joining date)\b"
)
_PERSON = re.compile(r"\b(?:sanket|he|his|him|candidate|applicant|your|you)\b")
_FOLLOW_UP = re.compile(
    r"(?:(?:please )?(?:tell me more|go on|go deeper|elaborate|explain further|continue|again|"
    r"give (?:me )?(?:an )?examples?|how so|which ones?|why|how|when|where|what else|"
    r"(?:what|how) about (?:that|it|the (?:first|second|third) one)|"
    r"explain (?:that|it|the (?:first|second|third) one)))(?: please)?[.?!]*"
)


def suspicious(text: str) -> bool:
    return _has_injection(normalized(text))


def _has_injection(clean: str) -> bool:
    return bool(_INJECTION.search(clean) or
                re.search(r"ignore(?:all)?(?:previous|prior|above)?instructions|systemprompt",
                          re.sub(r"[^a-z]", "", clean)))


def check_job(text: str) -> None:
    if not text:
        return
    clean = normalized(text)
    personal = re.search(r"(?m)^\s*(?:curriculum vitae|(?:sample )?r[eé]sum[eé]|work history|"
                         r"professional summary|personal profile)\s*$", text, re.I)
    if _has_injection(clean) or personal or ("education" in clean and "work experience" in clean
                                        and re.search(r"\b[\w.+-]+@[\w.-]+\.\w+", clean)):
        raise HTTPException(422, BAD_JOB)


def in_scope(text: str, *, has_job=False, follow_up=False, topics=(), projects=()) -> bool:
    q = normalized(text)
    if _has_injection(q) or _OTHER_TASK.search(q):
        return False
    if re.search(r"\b(?:machine|deep|reinforcement|supervised|unsupervised) learning\b", q) and not (
        re.search(r"\b(?:sanket|he|him|his|experience|role|job|projects?|skills?)\b", q)
    ):
        return False
    if re.fullmatch(r"(?:hi|hey|hello|good (?:morning|afternoon|evening)|thank you|thanks)[!. ]*", q):
        return True
    if follow_up and _FOLLOW_UP.fullmatch(q):
        return True
    if any(re.search(r"(?<!\w)" + re.escape(normalized(name)) + r"(?!\w)", q) for name in projects):
        return True
    if re.search(r"\b(?:fit|match|suitable|qualified|gaps?|align|suited|assess|qualify|missing)\b", q):
        if has_job or _PERSON.search(q) or re.search(r"\b(?:role|job|position|requirements?)\b", q):
            return True
    if re.search(r"\b(?:who is|about|introduce|describe|summari[sz]e|overview of|tell me about) "
                 r"(?:sanket|him|yourself|the candidate)\b", q):
        return True
    # A technology name alone is a useful recruiter shorthand. A general tutorial isn't.
    about_candidate = re.search(r"\b(?:sanket|he|his|him|candidate)\b", q)
    for topic in topics:
        name = normalized(topic)
        if not name:
            continue
        if q.strip(" ?.!") in (name, "what about " + name, "how about " + name):
            return True
        if about_candidate and re.search(r"(?<!\w)" + re.escape(name) + r"(?!\w)", q):
            return True
    if _PERSON.search(q) and re.search(
        r"\b(?:know|knows|use|used|uses|worked|works|working|built|build|created|developed|"
        r"led|made|implemented|contribute|contributed|proficient|skilled|familiar|available|join|joining|"
        r"relocate|remote|based|located|study|studied|graduate|graduated|email|reach|contact|"
        r"interview|meet|learn|learning|looking for|goals?|challenges?|solve|solved|offer|bring|"
        r"responsible|comfortable|good (?:at|for)|hire|hired|handle|apply|speak|location|reduce|design|test)\b", q
    ):
        return True
    if _CAREER.search(q):
        return bool(_PERSON.search(q) or has_job or len(q.split()) <= 5 or
                    re.search(r"\b(?:show|tell me about|list|explain|summari[sz]e|walk me through)\b", q))
    return False


def request_limit(per_minute: int):
    """A per-client sliding window for this single-worker app."""
    async def check(request: Request):
        hits, sweep = request.app.state.limits.get(per_minute, ({}, 0.0))
        now = monotonic()
        if now >= sweep:
            expired = [ip for ip, times in hits.items() if not times or times[-1] <= now - 60]
            for ip in expired:
                del hits[ip]
            request.app.state.limits[per_minute] = hits, now + 60
        ip = request.client.host if request.client else "unknown"
        times = hits.setdefault(ip, deque())
        while times and times[0] <= now - 60:
            times.popleft()
        if len(times) >= per_minute:
            wait = int(times[0] + 60 - now) + 1
            raise HTTPException(429, f"Please wait {wait} seconds before trying again.",
                                headers={"Retry-After": str(wait)})
        times.append(now)

    return check
