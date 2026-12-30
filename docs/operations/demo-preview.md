# Celluloid · One sign-in page, isolated demo

## Run in Codespaces

Stop development servers first. From the repository root run the following.

```bash
bash scripts/verify.sh && bash scripts/demo.sh check
```

The first command builds the normal API and web app, runs the regular tests and preserves the existing Compose volume. The second runs Chromium with a synthetic catalogue, a separate Spring profile and a disposable PostgreSQL 17 container. The regular account tests and demo tests also run separately in CI.

For a manual preview use your existing server-side TMDB read token and run the following.

```bash
bash scripts/demo.sh preview
```

Open private port 5173. Stop with Ctrl+C when done. This removes only the demo container and its anonymous volume. No new AWS permissions, public ports, Neon changes or mail credentials are required.

## One entry point

Share the root path `/` when this is deployed. Signed-out visitors see the regular account form. Existing members retain their normal session. The local preview starts the member API on loopback 8080 using Compose and the demo API on loopback 8081 using disposable PostgreSQL. The browser only needs port 5173. Keep all ports private.

- Choose **Create account** with a test email. Get its code from the private Mailpit inbox on port 8025, finish registration and sign in. Sign out and sign back in to check persistence.
- Choose **Continue as guest** to browse without creating a diary. Use **Sign in** to return.
- Choose **Try demo** to open the catalogue directly. Returning to the root with a live demo offers **Resume demo**. Member and demo sessions can coexist. Each has its own cookie and database.

## Review the flow

- Open **Try demo**, pick a film and log a viewing. Try Personal Impact 9 and Screenplay & Story 8 for an overall 8.6. Reload the diary. The saved breakdown should still be there.
- Open the root path in a private browser window. Sign in to GitHub if required for the private port. Start a second demo. Its diary should be empty and the first visitor's viewing URL should be unavailable.
- Return to the first window and choose **End demo**. Cancel once, then confirm. Starting again should give an empty diary. Tabs in the same browser profile share the session.
- Try a phone width. Check that the temporary diary notice, time left, reset and ratings are easy to reach.

## Routing before public release

The Vite proxy is local only. The deployed gateway still needs HTTPS and SPA fallback for /demo/films, /demo/diary and deep links. Route /api/v1/ to the member server. Route /demo/api/v1/ to the demo server, stripping only /demo and forwarding only CELLULOID_DEMO. Scope this HttpOnly cookie to /demo/api/ and require Secure on HTTPS. Never send demo API traffic to the member server as a fallback. Without the demo API, the normal form remains usable. Real registration needs a verified mail service. Do not publish Mailpit or the local preview.

## Boundaries

Only the demo profile provides temporary sessions. It requires DEMO_JDBC_URL pointing to a separate database named celluloid_demo. The demo Flyway location checks the database name and requires an empty account table on first installation. It adds an expiry timestamp and a receipt quota trigger. Normal and pilot databases use the existing migration location. The demo database must never be shared with real accounts or the pilot.

GET /api/v1/access returns the mode and current demo handle and remaining time, if present. POST /api/v1/demo requires CSRF, rotates the session and returns a server-generated identity. A repeat start in an active session returns that same identity. DELETE /api/v1/demo requires CSRF and the matching X-Expected-Handle. Deleting the account cascades to receipts, viewings, ratings and aspects. Only public film metadata is shared. The browser stores display preferences separately. Demo login and email registration are blocked. The demo reuses the existing owner checks for diary operations.

Each session has an absolute 30-minute lifetime and at most 20 new logs. Deleted logs still count. Exact replays do not. An expired cookie loses access on the next request. While there is work, the cleanup job checks once per minute and deletes up to 50 expired accounts per pass. It resumes at startup and stops polling an empty database. A restart ends in-memory sessions. Expired database rows may await a cleanup pass. Browser timers are advisory.

There is a ceiling of 200 stored visitors. API and start limits apply per process and remote address over one-minute windows. Traffic behind one proxy may share the address limits. Do not trust arbitrary forwarded headers. Before public release, verify the proxy, rate limits, TLS, hosted cleanup, resource consumption and backup retention on a dedicated demo database. Keep the current private Lightsail deployment protected. The initial pilot workflow cannot replace an active deployment.
