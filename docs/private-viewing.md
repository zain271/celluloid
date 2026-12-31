# Private diary and ratings

[Codespaces](codespaces.md) · [Film search](film-search.md) · [REST operations](api/README.md) · [Storage design](architecture/data-model.md)

## Log a film

Sign in, select a release and choose **Log film**. A viewing date is the only required field once the release is selected. It starts on the browser’s local day. Use Today, Yesterday or the calendar to change it. Each deliberate new save adds a viewing, including a second viewing on the same date.

- Drag the colour scale, enter a score, or use the plus and minus controls in steps of 0.1. **Clear rating** returns to unrated. Zero is a real score. Only an exact 10.0 gets the gold highlight.
- Choose up to three feelings or type your own. Press Enter to add one. Search Format by name, then add optional enhancements. Enter a custom edition if your cut is missing. In **Customize fields**, choose which of Rating, Feeling, Private note, Format and Edition / Cut you want. Turn off every prompt for a date-only log. Hiding a field excludes it from this save. Turn it back on before saving to recover its draft value.
- Use **Save to diary** once. If the result is uncertain, **Retry save** resubmits the same information under the original request key. Keep the dialog open while retrying. Refreshing or leaving the page loses the in-memory draft and key. Check the diary before starting a new log.
- Open **Diary** for a monthly Journal or a Posters grid. **My viewings** opens a film’s private history. Lists are ordered by viewing date and then by creation time, newest first. The poster layout has an expandable section for the details.

The browser remembers the layout and visible prompts separately for each handle when local storage is available. Clearing site data resets these choices. Entries are stored in PostgreSQL, never in local storage. All entries and notes remain private. The last three standard format choices are remembered on this device. Custom text stays out of format history. Use test data during development.

## Rate by aspect

**Quick Score** is the default for new viewings. Choose **Breakdown** to rate any of six aspects. Hover, focus or tap an info button for a short prompt. The one beside **Overall score** shows the [fixed weights](project-charter.md#rating-weights). Each slider also accepts a typed score in tenths. Only the aspects you fill in contribute to the live total. Personal Impact 9 and Screenplay & Story 8 give 8.6. Changing Story to zero gives 5.0. Clearing it leaves 9.0.

Switching modes keeps both drafts in the open editor. Saving keeps only the selected mode. Clearing all six inputs saves an unrated viewing. Open **View breakdown** in the diary to revisit the individual scores. Editing starts in the saved mode.

## Find or delete a viewing

Entries appear newest first under month headings. Viewing numbers count the full history of each film. Changing dates or deleting an entry updates the numbers. The time of creation and then the entry ID break same-day ties.

Use the three dots in either layout to open the film, see all viewings, edit or delete an entry. Check the title and date before choosing **Delete viewing**. This permanently removes that entry, its rating and any notes. Other entries stay intact.

## Correct a rating

Choose the number or **Edit entry** in Journal, Posters or My viewings. Choose **Unrated** to add a first score. Check the date in the editor when a film has several screenings. Type a value, move the slider, use the 0.1 controls or select **Clear rating**. The coloured number follows the scale, with lighter reds for text contrast on navy. The denominator is neutral. Only an exact 10.0 gets the gold glow.

**Save changes** updates just the changed fields. You can also correct the date, note, feelings, format and edition. Editing always shows all fields, including those hidden in the new viewing form. A date change can move a viewing in the diary. **Cancel** and Escape close the editor without sending a change. The date link opens a private page for exactly this viewing. Copying that URL does not grant access.

- If a save fails, keep the editor open. The draft stays in the dialog until you dismiss it or leave the page. An interrupted reply may have followed a successful write. Retrying the same score is safe.
- If another tab changed the score first, choose **Check latest score**. Compare **Last saved** with the draft. Save again to replace that score, or cancel and refresh to keep the other change. The check includes the individual aspects even if the total stays the same.
- A signed-out visitor must sign in. A different member gets the same unavailable response as for an unknown viewing. A stale tab cannot assign the draft to a different account.

## Persistence and access

Flyway [V3](../backend/src/main/resources/db/migration/V3__private_viewings.sql) adds a poster URL to films and creates save receipts, viewings and ratings. It preserves account and catalogue data. [V4](../backend/src/main/resources/db/migration/V4__diary_corrections.sql) adds grants for private corrections and owner deletion. [V5](../backend/src/main/resources/db/migration/V5__weighted_ratings.sql) adds the optional inputs for each rating. Existing scores remain Quick. Start the updated API normally. Keep your existing database and credentials.

The API derives the owner from the signed-in principal. An optional X-Expected-Handle header prevents a stale tab from writing to a different account after a session change. The server rejects unknown body fields. Never send a member ID, visibility setting or title in a create request. The note limit is 4,000 characters, feeling and format accept 80 each, and cut accepts 100. The implementation counts UTF-16 code units.

The server checks a member’s receipt before loading a film. Missing films are resolved through TMDB outside the transaction. An existing local title remains readable when the provider is down. Remote artwork can become unavailable, in which case the diary displays the title. Receipt, local film, viewing and optional rating with its inputs commit in one PostgreSQL transaction. Concurrent saves with the same member, key and input resolve to one viewing. Changing a valid body under the same key returns 409.

The server locks the owned viewing inside the edit transaction. A score correction affects only that viewing’s rating and its aspects. Clearing removes it, and adding a score inserts it. A failed second write rolls back the first. The REST API also accepts partial changes to viewing details and supports owner deletion. When a rating changes the editor sends the score or the selected aspects alongside any other changed fields. Deletion cascades to the rating and retains the receipt so an old save cannot recreate the entry.

## Verify

The [score tests](../tests/e2e/score.spec.ts) run the five-step V-01 journey with isolated sessions, including valid CSRF tokens on cross-account writes. They also cover cancellation, failed replies, stale tabs, rating colours and replay after a correction. The [database test](../backend/src/test/java/com/celluloid/diary/DiaryDatabaseTest.java) seeds V3, upgrades through V5 and checks the actual rows and transaction rollback.

Run `bash scripts/verify.sh` from the repository root with the development servers stopped. The [browser tests](../tests/e2e/diary.spec.ts) cover two members, delayed or lost replies, same-day rewatches, device preferences, mobile layout, cancellation, release filtering, validation and a simulated catalogue outage. The suite disables account and diary traces to protect private inputs. [Unit tests](../backend/src/test/java/com/celluloid/diary/NewViewingTest.java) cover exact decimals and canonical requests. For manual UI evidence use synthetic notes and crop out browser controls and identifying account information.
