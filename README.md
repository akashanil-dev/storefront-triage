# Relay · Storefront triage

Relay gives each storefront a queue for issues and improvement requests. A customer report is saved first. A background worker adds a category, priority and short engineering summary, and an operator can move the report through to resolution.

## Run locally

From a clean checkout, with Docker and Docker Compose installed:

```sh
docker compose up --build
```

Open **[the triage workspace](http://localhost:8385)**. Choose Temple Padmanabha, Twilight by Twinkle or Kerala Spices in **Active storefront**. Each starts empty. To use a different port, set `APP_PORT` before starting Compose.

Choose **New report** to submit an issue or suggestion. On desktop, select a row to read the original report beside the queue. On phones, tap a row to open its detail view. The sun or moon button switches themes. Relay starts with the system appearance and remembers a manual choice in the browser. The storefront selector and all three filters share a keyboard-accessible dropdown implemented in React. Relay pairs Outfit headings with Atkinson Hyperlegible Next for report text and controls. Both fonts ship with the app. The [visual design board](docs/design/relay-visual-language.svg) records the original palette and type scale.


The default run works **without an API key**. To try a real model, copy `.env.example` to `.env`, supply `LLM_API_KEY` and run the same command again. The defaults target Groq’s OpenAI-compatible chat endpoint. An alternative provider must accept the chat-completions request and JSON response format. Only the title and description are sent as report content. Leave personal information out of these fields when using a hosted model. The optional contact and page URL stay in the local database.

Compose generates a random database credential on the first start. The database and credential live in separate named volumes and survive `docker compose down`. The Spring service connects with a dedicated database role. The frontend binds to loopback and proxies the API on the same origin. The API and PostgreSQL have no published host ports.

## Follow a report

1. In **Temple Padmanabha**, submit “Booking confirmation never arrives” and describe what the customer saw. React sends a `POST /api/reports` request with `X-Tenant-Id: temple-padmanabha`. Spring validates the body, inserts an `OPEN`, `PENDING` row and returns HTTP 201 with its UUID.
2. A scheduled worker selects a committed pending row with `FOR UPDATE SKIP LOCKED`. It calls the provider with a deadline, validates the result and updates just the triage fields. A worker process that stops mid-transaction releases its lock and the row becomes eligible for the next poll. This small deployment holds one database connection and row lock during classification. An operator editing that same row can wait up to the provider deadline. A larger deployment could move to a separate queue with leases and retry policies.
3. With a key, a valid model result sets `CLASSIFIED`. Without a key, or after a timeout, invalid response or unknown category, the row becomes `FALLBACK / UNCATEGORIZED / MEDIUM`, with a summary for manual review. The dashboard polls while triage is pending.
4. Switch to **Kerala Spices**. The report disappears because the list query includes the storefront ID. Updating a report also requires the storefront and report ID to match. Switch back to act on it. **Open → In progress → Resolved** is forward-only and repeating the current status is safe.
5. The selector demonstrates data scoping for a reviewer who can switch freely among stores. A hosted system must authenticate the operator and verify storefront membership before using a tenant ID supplied by a client. The demo lists matching reports in one response; a larger queue would need pagination and server-side counts.

## API

All report endpoints require `X-Tenant-Id`, a lowercase storefront slug. The API returns JSON errors with a `code` and a human-readable `message`.

| Method and route | Input | Result |
| --- | --- | --- |
| `POST /api/reports` | Required title (160 characters) and description (4,000), optional reporterContact (240) and absolute HTTP(S) pageUrl (2,048). Limits are maxima. | 201 with the saved report |
| `GET /api/reports` | Optional `category`, `priority` and `status` query filters. Combine them to narrow the list. | Tenant-scoped reports, newest first |
| `PATCH /api/reports/{id}/status` | JSON object with a named status | Updated report, 404 for a missing/other-store report, 409 for a disallowed transition |

Model categories are `BUG`, `UI_FRICTION`, `FEATURE_REQUEST`, `BOOKING_PAYMENT` and `OTHER`. Model priorities are `LOW`, `MEDIUM` and `HIGH`. The service reserves `UNCATEGORIZED` for fallback.

## Verification

- **Backend.** Run `mvn -f backend/pom.xml test` with Java 21. The Docker backend build runs its tests too.
- **Browser interaction.** From `frontend/`, run `npm ci`, `npx playwright install chromium`, then `npm test`. These tests control the API responses to check form, filter and tenant-switch behavior.
- **Default stack.** Run `python3 tests/smoke.py` against the running app with no model key. Each run uses fresh test tenant IDs and exercises the real proxy, Spring service and PostgreSQL.
- **Provider success and failure.** The commands below launch a separate test stack. Its local HTTP fixture can return valid JSON, malformed content, an unknown category, HTTP 503 or a timeout. It requires no provider account.

```sh
APP_PORT=18385 docker compose -p storefront-triage-check -f docker-compose.yml -f tests/compose.mock.yml up -d --build --wait
python3 tests/smoke.py --url http://127.0.0.1:18385 --mock
docker compose -p storefront-triage-check -f docker-compose.yml -f tests/compose.mock.yml down
```

See [the assessment report](FDE_REPORT.md) for storefront observations, test results and the AI-assisted development log.
