# CEL-24 · Restricted Lightsail deployment

The existing Ohio Micro node is metered even while empty or disabled. This procedure targets only the initial application deployment. The public DNS name will serve an HTTPS password prompt. Use test data only. Keep the link off your résumé until the separate public demo is ready.

This pilot uses Lightsail, its image registry and Neon. It does not complete the original B11 ECS, ECR, RDS, Terraform or managed-secrets objectives. Record the scope difference in Jira.

## 1 · Verify with no cloud writes

Stop running development servers. Work on a clean branch based on main with weighted ratings merged. Keep the existing .env and Docker volumes. Run these commands in the repository root in Codespaces.

```bash
git diff --check
bash scripts/verify.sh && bash scripts/check-container.sh && bash scripts/check-pilot.sh
```

The last command uses the JAR from celluloid:local-check, Java 21, the loopback film fixture, and a disposable PostgreSQL container. It needs ports 8080 and 4197 free. It creates synthetic accounts inside that temporary database and removes the container on exit. It requires no Neon, GitHub or AWS credentials.

Review the ten files and stage only these paths.

```bash
git add .github/workflows/lightsail-deploy.yml \
  backend/src/main/java/com/celluloid/accounts/{AccountSecurity,PilotGate}.java \
  docs/operations/restricted-deploy.md scripts/check-pilot.sh \
  infrastructure/aws/pilot/{Prepare.java,deploy.json,deploy.py,smoke.py,test_deploy.py}
git diff --cached --check
git diff --cached --stat
```

After reviewing the staged changes, commit, push and open a PR.

```bash
git commit -m "ci: CEL-24 prepare restricted Lightsail deployment and diary smoke tests"
git push -u origin ci/CEL-24-restricted-deploy
```

After required PR checks pass, squash merge. Wait for **Celluloid CI** on the resulting main commit. Open Actions → **Celluloid restricted deployment** → Run workflow → main → **check**. Leave confirmation empty. This repeats the two image checks and verifies the pinned AWS plugin without assuming the role, publishing an image or touching the hosted database. The separate CI dry run never deploys.

## 2 · Prepare access

Confirm the service is still empty and Ready, tagged Project=Celluloid, in Ohio with one Micro node. Confirm you have a way to delete it. Check the AWS Free Plan and remaining credit. Check Neon has only synthetic pilot data and a recovery point or a backup. The migration step is persistent. An application deployment failure does not undo migrations, seeded accounts or an image upload.

Restrict repository write access and review all workflows on main before granting access. Repository secrets are available to eligible workflows. Use GitHub Settings → Secrets and variables → Actions → **New repository secret**. Codespaces secrets are separate. Keep the existing AWS_ROLE_ARN. Avoid overwriting unrelated values.

| Actions secret | Value |
| --- | --- |
| NEON_HOST | Direct production branch hostname in Ohio ending in .us-east-2.aws.neon.tech. Omit the port, user, password, scheme, paths and query. No -pooler host. |
| DB_APP_PASSWORD | Password for celluloid_app |
| DB_MIGRATION_PASSWORD | Password for celluloid_migrator |
| TMDB_READ_TOKEN | TMDB API Read Access Token without the Bearer prefix |
| PILOT_GATE | Fresh random 48-character lowercase hexadecimal password for the browser prompt |
| PILOT_ONE | Separate random 48-character lowercase hexadecimal password for pilot_one@example.invalid |
| PILOT_TWO | Separate random 48-character lowercase hexadecimal password for pilot_two@example.invalid |

Generate the three distinct values privately in a password manager or run `openssl rand -hex 24` three times in a private terminal. Keep each in a password manager. Do not paste secrets into chat, commits, screenshots or workflow inputs. Reuse the same values on any retry. Existing pilot identities are verified and never overwritten.

The Java preparation tool runs the image’s Flyway migrations against neondb using the migrator, then inserts two password hashes using the app role in one transaction. The app receives no real migration password, mail credentials or plaintext pilot passwords. Flyway and registration are disabled in the pilot. The standard UI may still show sign-up. Use **Sign in**.

**Security limit.** The app database password and TMDB token are runtime environment values. Anyone allowed to read Lightsail deployment configurations may see them, including past versions. Restrict service read permissions, review IAM access and never publish full service output. Rotate these credentials after the pilot or suspected exposure. The gate protects the app, while the minimal liveness probe remains public. Lightsail terminates HTTPS. Use only the HTTPS URL.

## 3 · Temporary deployment permission and release

1. In IAM → Roles → CelluloidGitHubDeployRole → Permissions, confirm CelluloidPilotCreate was removed. Keep the existing preflight policy and trust. Use an authorized IAM administrator.
2. Choose Add permissions → Create inline policy → JSON. Paste the contents of `infrastructure/aws/pilot/deploy.json` from the reviewed main commit. Name the policy **CelluloidPilotDeploy**. Grant it only for the deployment window. It permits Ohio registry login and reads, plus image registration and deployments on project-tagged Ohio services. It cannot create, scale, retag or delete a service. The workflow additionally checks the service name, count, tag, size, state and domain.
3. In GitHub Actions choose **Celluloid restricted deployment** on main. Select **deploy** and enter `DEPLOY celluloid Ohio`. Start one fresh run. Do not rerun the provisioning workflow. A successful push CI on the selected main revision is required.
4. Watch the summary. The workflow tests the image, obtains temporary AWS credentials via OIDC, uploads the image, runs database preparation and submits the first deployment. It waits up to ten minutes for that specific image to become active. The smoke test uses HTTPS without redirects, two independent test accounts and an anonymous session. It tests a real TMDB lookup, creates a synthetic viewing, saves 8.9 → 9.1 → 8.6 by aspect, checks access isolation and deletes only the newly created viewing. A cached film and idempotency receipt can remain. A lost response or interrupted test may leave a test viewing.
5. Remove **CelluloidPilotDeploy** immediately after the attempt, even on failure. Removing an IAM policy does not stop the service. After first deployment, use **smoke** with `TEST celluloid Ohio` for repeat checks. Grant only lightsail:GetContainerServices in Ohio for that run and remove the temporary read grant afterwards. Smoke writes and removes a synthetic viewing. It never changes the deployment.

## 4 · Confirm and recover

Open the Lightsail HTTPS domain in a private browser. Enter username `pilot` and PILOT_GATE at the browser prompt. In Celluloid sign in with pilot_one@example.invalid and PILOT_ONE. Log a synthetic film, refresh, edit and check the date and breakdown. Confirm account two cannot open its diary URL. Close the private window to end the browser's cached gate credentials. Record the run link, main SHA, UTC time, image label, health, isolation result, policy removal and credit usage in Jira. Avoid posting credentials or private diary details.

On failure inspect the active deployment and image list before retrying. Never send a full service description. A running pilot with a failed smoke check calls for diagnosis and a smoke run, never a second initial deployment. If the gate fails, disable the service immediately, restrict access, inspect logs privately and rotate exposed credentials. Disabling still incurs usage. There is no previous release to roll back to on the first deployment. If blocked for an extended period, follow the [pilot cleanup procedure](lightsail-pilot.md#cleanup) and verify billing. Service deletion removes the deployed versions and URL. Neon needs separate recovery if data changed.
