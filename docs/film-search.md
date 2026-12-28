# Film catalogue · CEL-20

[Project](../README.md) · [Codespaces](codespaces.md) · [API contract](api/openapi.yaml) · [Tests](../tests/e2e/films.spec.ts)

Guests and members can browse weekly trending films, search by title, distinguish releases by year and open a film by its TMDB ID. The release page displays available metadata and recommendations. Use the account menu to change mood or sign out. Members can [save a private viewing](private-viewing.md) directly from a release.

## Connect TMDB

1. Sign in to [TMDB API settings](https://www.themoviedb.org/settings/api) and request developer access if needed. Review the provider’s terms for your intended use. Copy the **API Read Access Token**.
2. In [personal Codespaces settings](https://github.com/settings/codespaces), add a new secret named `TMDB_READ_TOKEN` and grant access only to the Celluloid repository. Paste just the token value. Spring Boot supplies the Bearer prefix.
3. Start or restart the Codespace. In Bash, check availability with `test -n "${TMDB_READ_TOKEN:-}" && echo "Token present" || echo "Token missing"`. Keep its value private. Do not use a VITE_ prefix or pass it as a URL parameter. On a local machine, set the same environment variable in the backend process.
4. Follow the [run instructions](codespaces.md). Only forward the app and development inbox privately. Open the client on 5173 and choose **Continue as guest**. You can also visit `/films` directly.

A missing or rejected token leaves authentication and the status screen available. Catalogue requests return 503 with a generic error. Check the variable and restart Spring Boot after changing it. The workflow does not need a TMDB secret.

## Check in the browser

- Confirm that weekly titles and posters appear. Search for **Dune**, compare years and select a release. Compare the ID in the URL to the film link on TMDB. Try a related title, then **Back to results**.
- From a release, choose **Sign in to Celluloid**. Sign in or finish registration and onboarding. Verify that the same release ID remains open. The guest view never receives private diary history.
- Submit spaces. No catalogue request should leave the form. Try a nonsense title for an empty result. The automated provider test covers failure and retry separately.
- Check **Credits** and the logo in a browser with network access. Review the [attribution and usage guidance](https://developer.themoviedb.org/docs/faq) before publishing.
- In browser network tools inspect only the request names and destinations. Movie data comes through the same-origin API, artwork from the TMDB image CDN and the logo from TMDB. Never share session headers, a HAR file or provider credentials.

## Implementation

The public read routes are `GET /api/v1/films?query=...`, `GET /api/v1/films/trending` and `GET /api/v1/films/{tmdbId}`. The adapter uses application authentication, fixed HTTPS destinations and no redirects. A lookup has a single four-second upstream deadline. Cold failures, rate limits, invalid upstream credentials and malformed responses do not masquerade as an empty search. An unknown release returns 404. Title input is trimmed and limited to 200 characters. The adapter converts provider pages of 20 to requested sizes from 1 to 50 and limits results to the first 500 upstream pages.

Film data is read-only in this slice. The existing films table remains untouched until a viewing is saved. Search state in the URL contains only the title query, page and film ID. These values may appear in browser history. There are no third-party keys or redirect destinations in the URL.

## Verification

Stop any API or preview process occupying ports 8080, 4173 or 4197. Run `bash scripts/verify.sh`. Playwright starts a loopback [fixture provider](../tests/e2e/catalogue-fixture.mjs) with a dummy credential. The browser uses the built frontend, the Spring Boot application and PostgreSQL. The fixture tests cover two fictional Last Light releases, title encoding, pagination, a stalled response, broken images, sign-in return and metadata gaps. Do not enable the test port in a running development or production instance.

### Provider references

- [Application authentication](https://developer.themoviedb.org/docs/authentication-application)
- [Movie search](https://developer.themoviedb.org/reference/search-movie)
- [Movie details](https://developer.themoviedb.org/reference/movie-details) and [response expansion](https://developer.themoviedb.org/docs/append-to-response)
- [Weekly trending movies](https://developer.themoviedb.org/reference/trending-movies)
- [Image basics](https://developer.themoviedb.org/docs/image-basics)
