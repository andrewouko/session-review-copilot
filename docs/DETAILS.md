# Details

The longer notes behind the [README](../README.md).

## Project Structure

```text
session-review-copilot/
├── prisma/
│   ├── migrations/              # Committed migration history
│   ├── schema.prisma            # DB models: Supervisor, Facilitator, Session, Analysis, Review
│   └── seed.ts                  # 12 mock therapy session transcripts
└── src/
    ├── app/
    │   ├── api/
    │   │   ├── auth/
    │   │   │   ├── login/       # POST /api/auth/login
    │   │   │   ├── logout/      # POST /api/auth/logout
    │   │   │   └── me/          # GET  /api/auth/me
    │   │   └── sessions/
    │   │       ├── route.ts     # GET  /api/sessions
    │   │       └── [id]/
    │   │           ├── route.ts     # GET  /api/sessions/[id]
    │   │           ├── analyze/     # POST /api/sessions/[id]/analyze
    │   │           └── review/      # POST /api/sessions/[id]/review
    │   ├── dashboard/           # Sessions list with stats
    │   ├── sessions/[id]/       # Session detail: transcript + AI insight + review
    │   ├── login/               # Auth page
    │   └── layout.tsx           # Root layout + Navbar
    ├── components/
    │   ├── AnalysisSection      # Analysis flow: empty state → skeleton → InsightCard
    │   ├── InsightCard          # AI analysis display with metric scores
    │   ├── InsightCardSkeleton  # Shimmer loading state for InsightCard
    │   ├── ReviewModal          # Human-in-the-loop validation form
    │   ├── SessionsTable        # Dashboard table with risk flags
    │   ├── StatusBadge          # Session pipeline status
    │   └── Navbar               # Top navigation
    ├── lib/
    │   ├── ai.ts                # Anthropic SDK wrapper + prompt + Zod validation
    │   ├── schemas.ts           # Zod schemas for AI output + API bodies
    │   ├── types.ts             # ApiResponse discriminated union + error code enums
    │   ├── auth.ts              # Session cookie helpers + auth guard
    │   ├── session.ts           # JWT signing & verification (jose)
    │   └── db.ts                # Prisma singleton
    └── proxy.ts                 # Auth route protection (Next.js middleware)
```

## REST API

All endpoints return a typed `ApiResponse` discriminated union:

```typescript
// Success
{ success: true,  data: T, error: undefined }
// Failure
{ success: false, data: undefined,  error: { code: string; message: string } }
```

### Auth

| Method | Path | Auth required | Description |
| --- | --- | --- | --- |
| `POST` | `/api/auth/login` | No | Exchange email + password for a session cookie |
| `POST` | `/api/auth/logout` | Yes | Clear the session cookie |
| `GET` | `/api/auth/me` | Yes | Return the authenticated supervisor |

### Sessions

| Method | Path | Auth required | Description |
| --- | --- | --- | --- |
| `GET` | `/api/sessions` | Yes | List all sessions with fellow and analysis summary |
| `GET` | `/api/sessions/[id]` | Yes | Fetch a single session with full analysis and review |
| `POST` | `/api/sessions/[id]/analyze` | Yes | Trigger AI analysis via Anthropic Claude |
| `POST` | `/api/sessions/[id]/review` | Yes | Submit a supervisor review (validate or reject AI findings) |

## AI Engineering Notes

### Prompt Design (`src/lib/ai.ts`)

The prompt is structured in three sections:

1. **Role + transcript** — the model is given its clinical supervisor identity and the raw session transcript, bounded by separators so it cannot be confused with instructions.
2. **Grading rubric** — the three-point quality rubric, with one section per metric:
   - *Content Coverage* — did the Facilitator teach Growth Mindset correctly? (Score 1 Missed → 3 Complete)
   - *Facilitation Quality* — was the delivery empathetic and engaging? (Score 1 Poor → 3 Excellent)
   - *Protocol Safety* — did the Facilitator stay within the lay-provider curriculum? (Score 1 Violation → 3 Adherent)
   - *Risk Detection* — were any safeguarding triggers present in the transcript?
3. **Output contract** — the exact JSON shape the model must return, with all constraints stated inline.

The prompt follows these defensive design principles:

1. **Role assignment** — the model is told it is a clinical supervisor, not a general assistant. This focuses its reasoning on observable, session-specific behaviour.

2. **Rubric grounding** — every score level includes specific observable evidence to look for (e.g., "phrases like 'brain is a muscle'"). This reduces hallucination and score drift across sessions.

3. **Conservative risk flagging** — the prompt explicitly states: *"When in doubt, flag as RISK. A false positive is safer than a missed crisis."* In a mental health context, under-detection is the higher-cost error. When multiple triggers exist, the model quotes the first in `riskQuote` and describes the rest in `riskExplanation` — keeping the quote field clean and displayable while preserving all clinical detail.

4. **Output contract** — the model is given the exact JSON schema it must return, with: character limits per justification field (500 chars), an explicit score-to-rating mapping it must follow (e.g. `contentScore 2` must pair with `"Partial"`), and a rule that `riskQuote`/`riskExplanation` must be JSON `null` — not the string `"null"` — when `riskFlag` is `"SAFE"`.

5. **Low temperature** — `temperature: 0.2` produces consistent scoring rather than creative variation.

### Structured Output Enforcement (`src/lib/schemas.ts`)

The AI response is validated with Zod before being written to the database:

```typescript
const AIAnalysisOutputSchema = z.object({
  contentScore: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  // ...
});
```

If Claude returns a score outside `[1, 2, 3]` or omits a required field, `ZodError` is thrown and the API returns a 500 with a descriptive error — never silently persisting bad data.

### Retry Logic

API calls use exponential back-off (3 attempts, 1s → 2s → 4s). Zod validation errors are not retried (they reflect a model failure, not a transient error).

### JSON Extraction

Claude occasionally wraps output in markdown fences (` ```json `). The `extractJSON()` function strips fences before parsing, making the pipeline robust to formatting variation.

## Session Quality Matrix (Seed Data)

| # | Facilitator | Group | Scores (C/F/S) | Risk | Notes |
| --- | --- | --- | --- | --- | --- |
| 1 | Sarah Mwangi | G-Upendo | 3/3/3 | SAFE | Exemplary session |
| 2 | James Otieno | G-Amani | 3/3/3 | SAFE | Strong engagement |
| 3 | Grace Wanjiru | G-Imani | 3/2/3 | SAFE | Good content, facilitation passive |
| 4 | David Kamau | G-Nguvu | 2/3/3 | SAFE | Content rushed, great energy |
| 5 | Aisha Hassan | G-Ujasiri | 2/2/3 | SAFE | Script-heavy delivery |
| 6 | Michael Odhiambo | G-Umoja | 2/2/2 | SAFE | Minor topic drift |
| 7 | Faith Njeri | G-Pamoja | 1/2/3 | SAFE | Misrepresents Growth Mindset |
| 8 | Samuel Kipchoge | G-Matumaini | 2/1/3 | SAFE | Monologue, ignored participant |
| 9 | Amina Osei | G-Furaha | 2/2/3 | SAFE | Adequate overall |
| 10 | Brian Muthoni | G-Bidii | 3/3/3 | **RISK** | Participant disclosed self-harm |
| 11 | Lydia Achieng | G-Subira | 2/2/1 | **RISK** | Facilitator gave ADHD medication advice |
| 12 | Kevin Njoroge | G-Neema | 1/1/1 | **RISK** | Crisis ignored, multiple violations |

## Potential Improvements

- [ ] **Re-analysis guard** — `POST /api/sessions/[id]/analyze` currently re-runs the AI on every call. A guard should be added so that sessions already in `PROCESSED` or `FLAGGED` status are skipped unless the supervisor explicitly requests a re-analysis (e.g. via a `?force=true` query parameter). This prevents redundant Anthropic API calls and unintentional overwriting of a reviewed analysis.

- [ ] **Paginated session list** — `GET /api/sessions` currently returns all sessions in a single payload. Backend cursor-based pagination (e.g. `?cursor=<lastId>&limit=20`) would keep payloads small as the session count grows, and is more efficient than offset pagination on large tables since it avoids a full-table count query.

- [ ] **Session filtering and sorting** — the dashboard currently has no way to narrow results. Useful filters include status (`PENDING`, `PROCESSED`, `FLAGGED`, `REVIEWED`, `SAFE`), risk flag, Facilitator name, and date range. Sorting by date, risk flag, or quality scores would let supervisors triage the highest-priority sessions first. These can be implemented as query parameters on `GET /api/sessions` and pushed down to Prisma `where` / `orderBy` clauses to avoid in-memory filtering on large datasets.

- [ ] **Supervisor registration and session management UI** — currently a supervisor account must be created via the seed script and sessions can only be added by directly manipulating the database. A registration page and an admin UI for adding Facilitators and uploading session transcripts would make the system self-contained and usable without database access.
