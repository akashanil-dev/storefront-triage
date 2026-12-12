# Naamaa storefront review and Relay test report

Akash

## A. First-time storefront visit

My storefront review on 10 December 2026 started with “Open Ividam” on the Naamaa homepage and focused on the shop’s 250 g mango pickle listing. I used two Chromium viewport sizes, 1440 × 900 on desktop and 390 × 844 on mobile. That first visit to Ividam ended before checkout.

1. The ₹200 jar says “250 g” in the title, but the specification under “PACKAGE WEIGHT (KG)” says “250”. A shopper checking how much pickle they’ll receive gets two different answers. The 500 g jar correctly shows 0.5 kg. I’d correct the smaller jar to 0.25 kg and let merchants preview the weight and unit together before publishing. [250 g listing](https://ividam.naamaa.in/services/e6de19b7-4436-41ea-8791-0935c5beb6a2) · [500 g listing](https://ividam.naamaa.in/services/6263e7ee-6124-4ab4-b238-1ce7f94221a6)
2. Ividam lists pickle jars under “All Services”. The button says “Book Now”, which sounds like it will ask me to pick a time slot. I’d use “Products” and “Buy now” for jars and keep “Book now” for appointments. [Ividam storefront](https://ividam.naamaa.in/)
3. The public directory included “UAT Copilot Demo Cafe 818851”, described as a “Synthetic UAT storefront”. A customer looking for somewhere to eat could open a test café. The homepage and directory both showed 73 businesses that day. I’d mark test stores as internal and leave them out of search results, category listings and public counts. [Naamaa directory](https://naamaa.ai/stores)

### What I’d test in staging

- Put two 250 g jars, a 500 g jar and a 1 kg jar in the cart. Change the quantity of the smallest jar, go back to the shop and reopen the cart. I’d check that each line still has the right pack size, weight and quantity, and that the total adds up.
- Let a test UPI payment succeed, then disconnect the phone before the confirmation loads. When the shopper comes back and retries, I’d expect them to recover their receipt without paying twice. The merchant should see one paid order.
- Give a test café and a public café the same display name. Searching for that name should bring up only the public café. Only that café should count toward the category total.

## B. Self-testing and architecture notes

In Relay, submitting a report and classifying it are two separate steps. Spring saves the report in PostgreSQL and returns its ID. A background worker then picks up a pending report using `FOR UPDATE SKIP LOCKED`. Another worker can pick up the next report while the first waits for the model. The cost is that an operator trying to update the same report may have to wait for the model call to finish or time out. The worker updates the triage fields and leaves the workflow status to the operator.

On 11 December 2026, I used Codex to run these checks through Nginx and Spring Boot against an isolated PostgreSQL database. One run used an empty API key. The other used a local HTTP service so the tests could control the model’s reply.

| What I wanted to check | What happened |
| --- | --- |
| Could storefront B change A’s report if it knew the UUID? | B’s list was empty. Trying to update the report from B returned HTTP 404. Reading it from A still showed `OPEN`. Both the list and the update check the selected storefront. |
| Would a slow or broken model prevent someone from filing a report? | In the timeout test, the API returned HTTP 201 and `OPEN/PENDING` in 90 ms. After 2.1 seconds, the saved report showed `OPEN/FALLBACK`, category `UNCATEGORIZED`, priority `MEDIUM` and a summary asking for manual review. A missing key, malformed JSON, an unknown category and HTTP 503 each produced the same fallback. The backend logged the reason in each case. |
| How does the API handle incomplete or invalid input? | A missing tenant header, a blank title or description, an invalid page URL and an unknown priority filter each returned HTTP 400 with a JSON error code and message. |
| What happens if an operator skips a step or retries an update? | Going straight from `OPEN` to `RESOLVED` returned 409. Sending `IN_PROGRESS` twice returned 200 both times, and the report stayed in progress. Resolving it then succeeded. Trying to reopen it returned 409. |
| Would changing just one filter exclude a report? | The combination `BOOKING_PAYMENT`, `HIGH` and `RESOLVED` returned one report. Keeping the category and priority and switching the status to `OPEN` returned zero. |

All 26 backend tests passed. An earlier Chromium check also covered submitting a report on desktop and resolving it at a 360 px mobile width. [Smoke test](tests/smoke.py) · [Verification commands](README.md#verification)

For the hosted check, I used the Temple Padmanabha demo report “Demo: booking confirmation email never arrives.” The hosted model classified it as a `BUG` with `HIGH` priority and supplied a summary. Reading the report back through the public API on 11 December confirmed that Relay had saved the result. [Live demo](https://relay.akashanil.dev/)

### How I used AI

I used Codex to implement the React and Spring Boot features and write the tests, with Superpowers guiding the test-first workflow. The local provider saved me time on the failure cases. It could send back an unknown category or an HTTP 503 on demand. Freehand’s API review also raised a point about the storefront switcher. Anyone using the demo can select a storefront. The tenant header scopes the query, but it doesn’t prove that the caller belongs to that store.

I asked for one change to the status endpoint. The first version treated `1` as `IN_PROGRESS` because Jackson accepted the enum’s numeric position. I wanted callers to send the status by name and get a clear error for a number. After the fix, `{"status":1}` returned HTTP 400 with “Use a named status: OPEN, IN_PROGRESS or RESOLVED.” The report stayed `OPEN`. Sending `{"status":"IN_PROGRESS"}` succeeded. [API regression test](backend/src/test/java/ai/naamaa/triage/ReportApiTest.java)
