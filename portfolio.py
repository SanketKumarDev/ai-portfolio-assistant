"""Owner-maintained project evidence. Links are never chosen by model output."""

from pathlib import Path
import re
from urllib.parse import urlsplit

from pydantic import BaseModel, Field, field_validator

PATH = Path(__file__).with_name("portfolio.json")
PROJECT_ALIASES = {"AI Portfolio Assistant": "Sanket AI", "this portfolio": "Sanket AI"}
SKILLS = {
    "LLMs": ("LLM", "large language model", "large language models"),
    "Response streaming": ("streaming", "streaming responses", "token streaming"),
    "RAG": ("retrieval augmented generation", "retrieval-augmented generation"),
    "NLP": ("natural language processing",),
    "Embeddings": ("embedding",),
    "FastAPI": ("fast api",),
    "JavaScript": ("Javascript ES6",),
    "Node.js": ("NodeJS", "Node JS", "Node"),
    "Express.js": ("ExpressJS", "Express JS", "Express"),
    "React": ("ReactJS", "React.js"),
    "WebSockets": ("WebSocket",),
    "Socket.io": ("SocketIO", "Socket IO"),
    "Cross-Encoder": ("Cross Encoder", "reranking"),
    "REST APIs": ("RESTful APIs", "RESTful API", "REST API", "REST"),
    "Sentence Transformers": ("Sentence Transformer", "sentence-transformers"),
    "GitHub Actions": ("CI/CD",),
    "AWS": ("Amazon Web Services",),
    "GCP": ("Google Cloud Platform", "Google Cloud"),
    "Hybrid search": ("hybrid retrieval", "reciprocal rank fusion", "RRF"),
    "PostgreSQL": ("Postgres",),
    "Machine learning": ("ML",),
}
COMMON = ("Python", "Java", "SQL", "C++", "C#", "React", "Docker", "Kubernetes", "AWS", "Azure",
          "GCP", "TensorFlow", "PyTorch", "Spark", "Golang", "Rust", "Node.js", "Django", "Flask",
          "Git", "Pydantic", "Groq", "FAISS", "Prompt engineering", "LangChain", "TypeScript", "Redis")


class Project(BaseModel, extra="forbid"):
    name: str = Field(min_length=1)
    description: str
    github: str = ""
    skills: dict[str, str]
    revision: str = Field(default="main", pattern=r"^[a-zA-Z0-9_-]+$")
    source_files: dict[str, str] = {}
    demo: str = ""

    @field_validator("source_files")
    @classmethod
    def validate_paths(cls, value):
        for path in value.values():
            if ".." in path or not re.fullmatch(r"[\w./-]+(?:#L\d+(?:-L\d+)?)?", path):
                raise ValueError("Expected a repository-relative file path")
        return value

    @field_validator("demo")
    @classmethod
    def validate_demo(cls, url):
        if url and not re.fullmatch(r"https://[a-zA-Z0-9.-]+/[\w./-]*", url):
            raise ValueError("Use an HTTPS demo URL")
        return url

    @field_validator("github")
    @classmethod
    def repository(cls, link):
        if link and not re.fullmatch(
            r"https://github\.com/[A-Za-z0-9-]+/(?!\.{1,2}/?$)[\w.-]+"
            r"(?:/(?:tree|blob)/[\w./%-]+(?:#L\d+(?:-L\d+)?)?)?/?", link
        ):
            raise ValueError("Use a GitHub repository or source URL.")
        if "/../" in link:
            raise ValueError("Invalid GitHub path")
        return link


class Portfolio(BaseModel, extra="forbid"):
    name: str
    title: str = ""
    location: str = ""
    avatar: str = ""
    phone: str = Field(default="", pattern=r"^[\d +()-]*$")
    github: str = ""
    linkedin: str = ""
    email: str = ""
    meeting: str = ""
    about: str = ""
    availability: str = ""
    career_goals: str = ""
    achievements: list[str] = []
    interview_answers: dict[str, str] = {}
    projects: list[Project] = []

    @field_validator("github", "linkedin", "meeting", "avatar")
    @classmethod
    def validate_url(cls, link, info):
        if not link:
            return ""
        url = urlsplit(link)
        domains = {"github": ("github.com",), "linkedin": ("www.linkedin.com", "linkedin.com"),
                   "avatar": ("avatars.githubusercontent.com",)}
        if url.scheme != "https" or not url.hostname or url.username or "\\" in link:
            raise ValueError("Use a public HTTPS link")
        if info.field_name in domains and url.hostname not in domains[info.field_name]:
            raise ValueError("Unexpected site")
        return link

    @field_validator("email")
    @classmethod
    def validate_email(cls, value):
        if value and not re.fullmatch(r"[\w.+-]+@[\w.-]+\.\w+", value):
            raise ValueError("Use a contact email address")
        return value

    def public(self):
        return self.model_dump(include={"name", "title", "github", "linkedin", "email", "meeting",
                                        "location", "avatar", "phone"})

    def facts(self):
        return self.model_dump(exclude={"github": True, "linkedin": True, "meeting": True, "avatar": True,
                                       "projects": {"__all__": {"github", "demo", "source_files", "revision"}}})


def load_portfolio():
    return Portfolio.model_validate_json(PATH.read_bytes())


def mentions(text, term):
    return bool(re.search(r"(?<!\w)" + re.escape(term) + r"(?!\w)", text, re.I))


def catalog(portfolio, resume=None):
    skills = dict.fromkeys([*SKILLS, *COMMON])
    for project in portfolio.projects:
        skills.update(dict.fromkeys(project.skills))
    if resume:
        for skill in resume.skills + resume.ai_skills:
            if not any(mentions(skill, key) for key in SKILLS):
                skills[skill] = None
    return [s for s in skills if s.strip()]


def matched(text, skills):
    text = " ".join(text.split())
    return [s for s in skills if any(mentions(text, name) for name in (s, *SKILLS.get(s, ())))]


def project_names(portfolio):
    return [p.name for p in portfolio.projects]


def role_question(question):
    return bool(re.search(r"\b(?:fit|match|job|role|hiring|qualified|suitable|requirements?|"
                          r"gaps?|alignment|qualify|suited|position|jd|missing)\b", question, re.I))


def evidence(portfolio, resume, request):
    q = request.question
    role = role_question(q)
    skills = catalog(portfolio, resume)
    source = (request.job_description or q) if role else q
    wanted = matched(source, skills)
    skill_question = bool(re.search(r"\b(?:skills?|stack|technologies|expertise)\b", q, re.I))
    if not role and not wanted and skill_question:
        ai_only = re.search(r"\b(?:ai|ml)\b", q, re.I)
        relevant = resume.ai_skills if ai_only else resume.skills + resume.ai_skills
        wanted = matched(" ".join(relevant), skills)
    selected = {name for name in project_names(portfolio) if mentions(q, name)}
    selected.update(name for alias, name in PROJECT_ALIASES.items() if mentions(q, alias))
    projects = bool(selected or re.search(r"\b(?:projects?|repositories|repos?|github|portfolio|built)\b", q, re.I))
    if not (projects or wanted or (role and request.job_description)):
        return {}
    cards, linked = [], set()
    for project in portfolio.projects:
        if selected and project.name not in selected:
            continue
        rows = {s: reason for s, reason in project.skills.items() if s in wanted or (projects and not wanted)}
        if not rows:
            continue
        links = {skill: f"{project.github}/blob/{project.revision}/{path}"
                 for skill, path in project.source_files.items() if skill in rows and project.github}
        cards.append({"name": project.name, "description": project.description, "github": project.github,
                      "skills": rows, "source": links, "demo": project.demo})
        linked.update(rows)

    # Only list technologies actually mentioned in a project, never infer from the global skill list.
    known = {p.name.casefold() for p in portfolio.projects}
    for desc in resume.projects:
        title, sep, summary = desc.partition(" - ")
        if selected or not sep or title.casefold() in known:
            continue
        found = matched(summary, wanted or skills)
        if (not wanted and not projects) or (wanted and not found):
            continue
        cards.append({"name": title, "description": summary, "github": "",
                      "skills": {s: "" for s in found}})
        linked.update(found)
    listed = set(matched(resume.model_dump_json(), skills))
    gaps = [s for s in wanted if s not in linked and s not in listed]
    resume_only = [s for s in wanted if s not in linked and s in listed]
    if not cards and not role:
        return {}
    return {"cards": cards, "resume_only": resume_only, "unknown": gaps,
            "role": role, "focused": bool((wanted and not skill_question) or selected)}
