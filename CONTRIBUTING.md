# Working on Celluloid

Celluloid uses one repository for the web client, API, tests, documentation
and infrastructure. Add directories when their first real files are ready.

## Repository layout

| Planned path | Responsibility |
| --- | --- |
| `frontend/` | React and TypeScript web client |
| `backend/` | Spring Boot API and database migrations |
| `tests/e2e/` | Playwright tests across the application |
| `docs/` | Charter, requirements, architecture and operational guides |
| `infrastructure/terraform/` | AWS resources |
| `k8s/` | Local Kubernetes manifests |
| `.github/` | Pull request template and automation |

## From Jira to main

1. Choose a Jira item, check its scope and move it to **In Progress**.
2. With a clean working tree, switch to `main` and run
   `git pull --ff-only origin main`.
3. Create a short-lived branch named `type/CEL-number-short-description`.
   Use `feature`, `fix`, `docs`, `chore`, `test`, `refactor` or `ci`.
4. Commit related changes together. Use Conventional Commits and include
   the exact uppercase Jira key, for example
   `chore: CEL-5 configure repository defaults`. Use `feat:` for a feature.
5. Push the branch and open a pull request into `main`. Give the PR a
   Conventional Commit title with the ticket key. Move the ticket to **In Review**.
6. Review the diff, record verification results, and wait for applicable
   checks. Squash merge with the PR title and confirm the change on `main`
   before moving the ticket to **Done**.

## Checks before pushing

- Stage intended paths explicitly. Inspect `git diff --cached` and run
  `git diff --cached --check` before committing.
- Run tests relevant to the change. For documentation, verify links and
  previews. If a check cannot run, explain why in the pull request.
- Keep credentials out of version control. Use placeholder values in
  `.env.example` and keep local values in `.env`. Keep generated Terraform
  state and saved plans private. Commit dependency lockfiles.
- Follow `.editorconfig`. Use UTF-8, four spaces for Java and two for
  TypeScript. Preserve LF for shell scripts and CRLF for Windows batch files.
