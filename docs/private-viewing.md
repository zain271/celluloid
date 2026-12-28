# Private diary · CEL-21

[Codespaces](codespaces.md) · [Film search](film-search.md) · [REST operations](api/README.md) · [Storage design](architecture/data-model.md)

## Log a film

Sign in, select a release and choose **Log film**. A viewing date is the only required field once the release is selected. It starts on the browser’s local day. Use Today, Yesterday or the calendar to change it. Each deliberate new save adds a viewing, including a second viewing on the same date.

- Drag the colour scale, enter a score, or use the plus and minus controls in steps of 0.1. **Clear rating** returns to unrated. Zero is a real score. Only 10.0 gets the gold highlight.
- Choose a feeling or write your own. In **Customize fields**, choose which of Quick score, Feeling, Private note, Format and Film cut you want. Turn off every prompt for a date-only log. Hiding a field excludes it from this save. Turn it back on before saving to recover its draft value.
- Use **Save to diary** once. If the result is uncertain, **Retry save** resubmits the same information under the original request key. Keep the dialog open while retrying. Refreshing or leaving the page loses the in-memory draft and key. Check the diary before starting a new log.
- Open **Diary** for a monthly Journal or a Posters grid. **My viewings** opens a film’s private history. Lists are ordered by viewing date and then by creation time, newest first. The poster layout has an expandable section for the details.

The browser remembers the layout and visible prompts separately for each handle when local storage is available. Clearing site data resets these choices. Entries are stored in PostgreSQL, never in local storage. All entries and notes remain private. Corrections, deletion, publishing and weighted aspect scores belong to later tickets. Use test data during development.

## Persistence and access

Flyway [V3](../backend/src/main/resources/db/migration/V3__private_viewings.sql) adds a poster URL to films and creates save receipts, viewings and ratings. It preserves account and catalogue data. Start the updated API normally. Keep your existing database and credentials.

The API derives the owner from the signed-in principal. An optional X-Expected-Handle header prevents a stale tab from writing to a different account after a session change. The server rejects unknown body fields. Never send a member ID, visibility setting or title in a create request. The note limit is 4,000 characters, feeling and format accept 80 each, and cut accepts 100. The implementation counts UTF-16 code units.

The server checks a member’s receipt before loading a film. Missing films are resolved through TMDB outside the transaction. An existing local title remains readable when the provider is down. Remote artwork can become unavailable, in which case the diary displays the title. Receipt, local film, viewing and optional numeric score commit in one PostgreSQL transaction. Concurrent saves with the same member, key and input resolve to one viewing. Changing a valid body under the same key returns 409.

## Verify

Run `bash scripts/verify.sh` from the repository root with the development servers stopped. The [browser tests](../tests/e2e/diary.spec.ts) cover two members, delayed or lost replies, same-day rewatches, device preferences, mobile layout, cancellation, release filtering, validation and a simulated catalogue outage. The suite disables account and diary traces to protect private inputs. [Unit tests](../backend/src/test/java/com/celluloid/diary/NewViewingTest.java) cover exact decimals and canonical requests. For manual UI evidence use synthetic notes and crop out browser controls and identifying account information.
