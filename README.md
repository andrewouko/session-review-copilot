# Session Review Copilot

A supervisor can't sit in on every group session their facilitators run. This reads the transcripts, scores each session, and puts the ones where somebody may be at risk in front of a person. The AI suggests; the supervisor decides.

## How a review works

1. **The AI scores the transcript** from 1 to 3 on three things: was the material taught, was the group engaged, and did the facilitator stay within their role. Each score has to point to something in the transcript.
2. **It looks for risk,** such as a mention of self-harm or abuse, and quotes the exact words that raised the flag. When unsure, it flags.
3. **The supervisor agrees or overrides,** score by score, with a note. The AI's original answer is kept next to theirs.

## What I cared about

| Problem | What the app does |
|---|---|
| The model returns the wrong shape or an impossible score | A strict schema checks every answer. A bad one is an error, never a saved record |
| The model's API has a bad moment | Tries up to three times, waiting longer each time. It doesn't retry answers that fail the check |
| A missed crisis costs far more than a false alarm | The prompt says to flag when in doubt, and a person reviews every flag |
| A prompt change quietly changes the scores | Each analysis stores its model, prompt version and token count |

## Run it

You need Node 22, Docker and an [Anthropic API key](https://console.anthropic.com/).

```bash
npm install
cp .env.example .env          # add ANTHROPIC_API_KEY and AUTH_SECRET
docker compose up -d          # PostgreSQL
npx prisma migrate dev
npx prisma db seed            # 12 invented sessions and a demo supervisor
npm run dev                   # http://localhost:3000
```

Sign in with `supervisor@example.com` and `Demo-pass-2026!`. Three of the twelve sessions should raise a flag.

Tests: `npm test`. There are 23, covering every API route, with the database and the AI mocked.

## Known limits

- **This is a demo, not a clinical tool.** The transcripts are invented, and the scores haven't been checked against real supervisors.
- Analysing a session again replaces the first analysis without asking.
- The session list loads everything at once: no paging or filters yet.

Built with Next.js, React, TypeScript, PostgreSQL, Prisma, Zod and Claude. The sample transcripts and some of the interface scaffolding were written with AI help.

More detail on the API and the prompt: [docs/DETAILS.md](docs/DETAILS.md)
