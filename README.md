# MS Forms Autofill

A local app that fills a **Microsoft Form** once per row of a CSV or Excel file, so you don't have to
type each response by hand: digitising paper questionnaires, bulk data entry, testing your own forms.

It runs on your computer only (bound to `127.0.0.1`, no accounts) and drives a real Chromium
browser with Playwright, so it works with multi-section forms and forms that require a Microsoft sign-in.

## Quick start

Needs **Node.js 20.19+**.

```bash
npm run setup     # installs packages + Playwright's Chromium (first time only)
npm run dev       # API on :5174, web app on http://127.0.0.1:5173
```

Open http://127.0.0.1:5173 and follow the four steps:

1. **Form**: paste the form link (`https://forms.office.com/r/...`) and click *Read form*.
   If the form is limited to your organisation, click *Sign in to Microsoft* first. A browser
   window opens; sign in, then click *Done*. The session is saved in `data/browser-profile/`.
2. **Data**: upload a CSV or Excel `.xlsx` file (one row per response, question names in the first row).
   For workbooks with several sheets, pick the sheet. *Download a template* gives you the right headers.
3. **Match & check**: columns are matched to questions by name. Every row is validated against
   the form (required answers, valid options, dates, rating range). Rows with errors are left out.
4. **Run**: do a **dry run** first (fills every section with row 1 and screenshots it, no submit),
   then submit. Progress is live; you can pause, resume, cancel, retry failed rows and export a results CSV.

### File format

The first non-empty row is the header. Blank rows are skipped, and row numbers shown in the app
match your spreadsheet. Old `.xls` files must be re-saved as `.xlsx`.

| Question type | Cell value |
|---|---|
| Text / long text / number | as is |
| Choice / dropdown | the option text (case doesn't matter) |
| Multiple choice | options separated by `;` (configurable), e.g. `English;Twi` |
| "Other" | any value that isn't a listed option goes into the form's *Other* box |
| Date | an Excel date cell, `YYYY-MM-DD`, or `31/12/2024` / `12/31/2024` (pick which on the Data step) |
| Rating | a whole number, e.g. `4` |

Not supported yet: file upload, ranking, Likert grids, Net Promoter Score.

### Settings

- **Wait between submissions**: default 3 s.
- **Retries per row**: default 1.
- **Date picker format**: must match the placeholder in the form's date box (US forms use M/D/YYYY).
- **Show the browser**: watch it work, useful the first time.

### Environment variables

| Variable | Default | |
|---|---|---|
| `PORT` | `5174` | API port |
| `DATA_DIR` | `./data` | browser profile, saved jobs, screenshots, debug dumps |
| `BROWSER_CHANNEL` | (Playwright Chromium) | `msedge` or `chrome` to use your installed browser |

## When something breaks

Microsoft doesn't publish an API for submitting Forms responses, so this app works the way a person
does: it reads the page and clicks. If Microsoft changes its page markup, the fix is almost always in
**`apps/server/src/msforms/selectors.ts`**. After a *Read form*, `data/debug/last-api.json` and
`data/debug/last-dom.json` show exactly what the app saw; failed rows keep a screenshot.

## Development

```bash
npm test          # shared validation tests + end-to-end tests against a mock form
npm run typecheck
```

The end-to-end tests run the real adapter against `apps/server/test/fixtures/mock-form.html`, a
stand-in that copies Microsoft's `data-automation-id` markup. See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Use responsibly

Only submit responses you are entitled to submit. This tool deliberately has no CAPTCHA solving,
proxy rotation or fake-answer generation.
