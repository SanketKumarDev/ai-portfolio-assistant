# Sanket AI

[Open Sanket AI](https://sanket-ai-zt8e.onrender.com/)

A recruiter can ask about Sanket Kumar’s work or paste a job description to explore relevant projects. The chat streams answers from Groq. Project cards link skills to specific files in the repositories.

## Run locally

Use Python 3.11 or later and uv. In PowerShell, run these commands from the project folder.

```powershell
uv sync --locked
if (!(Test-Path .env)) { Copy-Item .env.example .env }
```

Set `GROQ_API_KEY` in `.env` or the server environment. The default `GROQ_MODEL` is `openai/gpt-oss-120b`. Restart the server after changing either value. Without a key, the contact details and résumé remain available and chat shows an availability message.

```powershell
uv run --locked uvicorn main:app --reload
```

Open [the local portfolio](http://127.0.0.1:8000/). Run `uv run --locked python -m unittest -v` for four checks that need no API key.

## Deploy to Render

[Deploy this repository on Render](https://render.com/deploy?repo=https://github.com/SanketKumarDev/ai-portfolio-assistant) using the included `render.yaml`. The configuration creates one free Python web service in Singapore. Review the plan, enter a dedicated `GROQ_API_KEY` in Render and deploy. Keep the key out of the repository and the frontend.

When Render reports the service is live, open its HTTPS address and ask about Sanket’s education and projects. The profile health check verifies that the app can serve the portfolio. A successful streamed answer verifies the Groq connection.

## How it works

- `main.py` serves the files in `web/` and the API. The browser sends a question to `POST /chat` with `stream` enabled and reads one JSON event per line.
- `guardrails.py` checks the question and job description before a model call. Each server process allows 30 chat requests and 12 document uploads per client IP per minute.
- `documents.py` extracts text from PDF, DOCX and UTF-8 TXT files. Job descriptions are limited to 5 MB and 24,000 characters. PDFs can have up to 20 pages.
- `ai.py` loads the résumé and streams the model’s answer. `portfolio.py` matches skills to project descriptions and builds the GitHub links.

## Update the portfolio

Edit `portfolio.json` for contact details, project skills, repository revisions and file paths. The app uses `knowledge/resume.json` when the private `my_resume.pdf` is missing or matches the saved fingerprint. When the PDF changes, Groq parses the new text and the server caches the result in memory. Update the JSON separately to keep it current.

The download button serves only `public_resume.pdf`. This copy is public on GitHub and the live site. Review it before committing any updates. Git ignores the private source `my_resume.pdf`.

## Privacy

Keep `.env` out of Git and `web/`. Groq receives portfolio facts, the question, screened recent questions and any attached job text. Chat history stays in browser storage and can be disabled in settings. The original attachment clears on refresh, but saved messages can include job details and filenames.

Before public hosting, review contact visibility and provider quotas. Add request size limits at the proxy, check client IP handling and avoid buffering streamed responses. The input filters can miss attacks or block legitimate questions.
