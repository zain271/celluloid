# Accounts and sign-in · CEL-19

[Codespaces setup](codespaces.md) · [Local setup](local-development.md) · [API contract](api/README.md) · [Browser checks](../tests/e2e/accounts.spec.ts)

## Try it

Start PostgreSQL and Mailpit with `docker compose up -d --wait db mailpit` from the repository root. Run Spring Boot and Vite in separate terminals. If you already ran `bash scripts/verify.sh`, both containers are running.

1. Open port **5173** and choose **Create account**. Use a fresh test address such as `mira@example.test`. The test environment captures every message locally, including messages addressed to real accounts. Use synthetic credentials only.
2. Open the Mailpit inbox on **8025** in a second tab. In Codespaces, use the Ports panel and keep both forwarded ports **Private**. On a local installation visit [Mailpit](http://127.0.0.1:8025). No inbox login is required. Anyone with access can read every code.
3. Enter the latest eight-digit code in the original tab, choose a handle of 3–24 letters, digits or underscores and a disposable password of 12–128 characters. Handles and email addresses are stored in lowercase. Use a new code if it expires or the app restarts.
4. Sign in. Skip the mood prompt and refresh. The catalogue should appear. Open the account menu. Choose a mood and sign out. Reload, sign in again and confirm the mood persists. Selecting **Skip for now** while editing clears the saved mood.
5. Try a different email address with a case variation of your handle. Expect a conflict. A new unique handle should work with the same code if attempts remain.

Use the client’s `/status` page to check the database. Guests and members can [browse the catalogue](film-search.md). Sign in from a release to return to the same ID. The member menu holds mood settings and sign-out. Recovery and deletion follow in B12.

## Security and limits

- A pending registration lives in the browser’s server-side session. The server stores a salted code hash, permits five submissions and expires the code after ten minutes. Requesting a replacement in that browser supersedes the previous code. A verified account is inserted only after proof of mailbox access. Accounts start private.
- Spring Security uses PBKDF2 for passwords. Each write needs a session-bound CSRF token. Sign-in replaces the anonymous session. Sign-out invalidates the server session and expires its cookie. Idle sessions expire after 30 minutes. Preferences are scoped to the authenticated handle, which is immutable for this release.
- Each one-minute window allows three code requests per address and five failed sign-ins per email, with separate source limits. Codespaces development traffic may share a loopback source. Sessions, pending codes and request counts live in a single JVM. Restarting the API signs everyone out. Accounts and preferences survive in PostgreSQL.
- The browser checks use synthetic accounts and leave them in the development database. They disable tracing and screenshots for account tests. Never share an inbox screenshot, session cookie, verification code or environment file. Never publish ports 1025, 8025, 8080 or 5432.
- The production profile requires HTTPS, secure cookies and authenticated SMTP with verified STARTTLS. Supply SMTP_HOST, SMTP_USERNAME, SMTP_PASSWORD and MAIL_FROM outside Git. Before public deployment, configure the HTTPS gateway, trusted client addresses and a shared session and rate-limit store for multiple instances. Mailpit stays in development and CI.
