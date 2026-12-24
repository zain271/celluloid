# Celluloid · Private diary wireframes

[Project overview](../../../README.md) · [CEL-14 scope](../../product-backlog.md#b01) · [Acceptance journey](../../requirements.md#first-milestone) · [Prototype source](index.html)

**Sprint 1 · B01 · CEL-14**
Can a viewer distinguish two releases, record a private score and correct it without creating a second entry?

## Open the study

Open **index.html** from this folder in a browser after cloning or extracting the files. Keep the CSS, JavaScript and SVG beside it. GitHub displays source code in its file viewer. No install, account or network access is required.

The fictional film *Last Light* appears twice. Each release has its own year, genre, colour treatment and synopsis. The artwork, Midnight palette and type are exploratory. Only the screens needed for the private diary are in this study.

## Walkthrough

1. Sign in as Mira using the fixed demo account. Search for **Last Light**. Open the 1997 film and return. Check that the query remains, then choose **2024**.
2. Choose **Log Film**. Check the local date and the private indicator. Enter **8.9**, then save. The diary shows viewing No. 1.
3. Reload in the same tab. Edit the viewing to **9.1** and save. Verify one row, the same number, film and date. A new log instead creates a separate viewing.
4. Choose **View as another member**. The visitor sees Mira’s name, handle and lock. No film title, diary count, date or score should appear. Exit preview to return.
5. Use **Reset demo** to clear this tab’s sample entries.

## Screen and interaction notes

| Screen | Desktop | Mobile and keyboard |
| --- | --- | --- |
| Sign-in | Illustrated panel beside the demo form | Image above the form. The read-only fields show the intended layout. Tab to sign-in and press Enter. |
| Search | Release cards side by side, with year in the selection target | Stack cards at 720 px and below. Tab through the results and press Enter to select. A live region announces results. |
| Film | Keep the synopsis and selected release beside the image | Crop the image to a banner. Keep the year above the title. Back to results retains the query. |
| Log and edit | A focused form reuses the same date, privacy and rating controls | Use the decimal keypad or keyboard. Invalid input receives focus. Clear means unrated. Cancel leaves the previous entry intact. |
| Library | Each row displays the release, date, number, visibility and score | Wrap the score and edit action onto another row where needed. Numbers convey scores independently of colour. |
| Visitor preview | Only public identity fields and lock remain | Same information on narrow screens. Exit preview restores the diary. |

On screen changes, focus starts at the heading. Test Tab and Shift+Tab in both directions. The study uses no animation. Check for clipping at **1440 × 900**, **390 × 844**, **320 CSS px** and **200% desktop zoom**.

## Failure cases

| Try | Expected |
| --- | --- |
| Search for Ocean | Empty state with a route back to Last Light. A blank search shows fixtures without a lookup. |
| Clear the date, or enter 10.1 or 8.99 | Validation identifies the field. The draft stays open and no record changes. |
| Tick Fail the next save during editing | One simulated failure keeps the draft. Retry saves once. Cancel instead to confirm the previous score is intact. |
| Compare blank, 0, 9.6 and 10 | Unrated, numeric zero, bright green and perfect gold are distinct. |

## Implementation handoff

The prototype uses a tab-local fixture in session storage with an in-memory fallback. Reload persistence depends on browser storage being available. Use sample data only. Authentication, retrieval and privacy are simulations. Visitor preview hides data visually, with no real security boundary.

For **CEL-15**, distinguish film identity, viewing ID and owner. Two films can share a title. Multiple intentional screenings can share a film and date. An edit retains the viewing ID.

For **CEL-16**, specify authenticated create, read and update behaviour. The server derives ownership from the session, enforces score precision and rejects unauthorized access. Verify retry safety and cross-account denial with independent sessions in V-01. V-06 covers keyboard, responsive and accessibility checks.

**Coverage** · FR-02, FR-05, FR-07, FR-08, FR-15, FR-16, FR-18, FR-26, NFR-01 and NFR-02. This is design evidence for the first journey. Full navigation, live catalogue search, account management and weighted scoring remain in later backlog items.
