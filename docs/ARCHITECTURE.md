# Architecture

```
┌────────────────────┐  /api (Vite proxy)  ┌──────────────────────────────┐
│ apps/web           │ ──────────────────▶ │ apps/server (Fastify)        │
│ React + Vite       │ ◀────────────────── │  127.0.0.1:5174              │
│ 4-step wizard,     │  SSE job progress   │                              │
│ job view, history  │                     │  jobs.ts ── in-process queue │
└────────────────────┘                     │     │       saved as JSON    │
         │                                 │     ▼                        │
         │ uses                            │  browser.ts ─ one persistent │
         ▼                                 │     │   Chromium profile,    │
┌────────────────────┐                     │     │   calls serialised     │
│ packages/shared    │ ◀── also used by ── │     ▼                        │
│ types, autoMap,    │                     │  msforms/ inspect · fill ·   │
│ buildAnswers       │                     │           selectors          │
└────────────────────┘                     └──────────────┬───────────────┘
                                                          ▼
                                                 forms.office.com
```

## Flow

1. **Inspect** (`POST /api/inspect`). Opens the form headless and listens for the form's own
   `formapi/.../runtimeForms` JSON request, which lists every question in every section with its
   type, options and required flag. If that can't be parsed, it falls back to scraping the visible
   page (first section only). Raw data is written to `data/debug/`.
2. **Read the file** (in the browser). CSV (Papa Parse) and `.xlsx` (read-excel-file, loaded on
   demand) are both turned into a grid and then into header + rows by `apps/web/src/lib/table.ts`,
   which also keeps each row's spreadsheet row number. Excel date cells become ISO dates.
3. **Validate** (in the browser, `packages/shared/validate.ts`). Each row becomes an
   `Answers` object keyed by question id, with options matched to their exact spelling,
   dates converted to ISO, and every problem reported as an error or warning.
4. **Fill** (`msforms/fill.ts`). For each response: open the form, click *Start* if there's a cover
   page, then for each section match the questions on screen to the schema by normalised title,
   fill them (by ARIA role where possible), and press *Next*. Validation messages shown by the form
   fail the row. After *Submit*, wait for the thank-you page.
5. **Jobs** (`jobs.ts`). Rows run one at a time with a delay and retries. The job is saved to
   `data/jobs/<id>.json` after every change, so a restart pauses it instead of losing it.
   Failures keep a full-page screenshot.

## Design decisions

- **Browser automation, not HTTP.** Microsoft Forms has no public submit endpoint, and the
  internal one needs tokens the page generates. Driving the real page is slower but stable and
  handles sign-in, sections and branching for free.
- **One persistent profile.** Sign in once; every later run reuses the cookies. A lock serialises
  browser use so an inspect can't close the window a job is using.
- **Local only.** The server binds to 127.0.0.1 and only opens Microsoft Forms hosts.
  No auth and no database are needed for one user.
- **Selectors in one file.** `msforms/selectors.ts` is the only place that knows Microsoft's markup.

## Roadmap

- Likert grid, ranking and NPS questions
- Section-aware DOM fallback for forms whose runtime JSON can't be read
- Save and reuse column mappings per form
