# Celluloid Lightsail pilot

The manual GitHub workflow uses the existing AWS_ROLE_ARN secret and the main branch OIDC trust. No CloudShell, access keys, application secrets or database credentials are needed. An AWS verification hold can still prevent creation. This is the portfolio pilot only. Creating an empty service does not deploy Celluloid or complete B11.

## Preview now

Open Actions → Celluloid Lightsail pilot → Run workflow. Select main, preview, and leave confirmation blank. The existing role can read the Ohio price list. Preview checks the assumed identity and the active micro-1 offer. It cannot verify billing, credits or permission to create. No AWS policy changes are necessary for preview.

## Provision only when ready to deploy

1. Check the AWS Free Plan is active, the credit balance covers the intended run and a trusted administrator can delete the service. Never upgrade to resolve a verification error. No one should be using another Ohio Lightsail container service in this account. Check the console first.
2. Prepare the restricted deployment and teardown plan first. Usage begins even for an empty service and continues when disabled. A single Micro node costs USD 10/month before eligible credits and overages. Review the current price and transfer limits. Budget alerts do not cap spend.
3. Using an IAM administrator, open IAM → Roles → CelluloidGitHubDeployRole → Permissions → Add permissions → Create inline policy → JSON. Paste infrastructure/aws/pilot-create.json as a separate temporary policy named CelluloidPilotCreate. Keep the preflight policy. The existing trust grants qualifying main-branch jobs access, so review other workflows before granting rights. The workflow enforces size, count and name. IAM itself cannot impose those limits. This policy can read Ohio service configurations and tag other Ohio container services. Remove it promptly.
4. From main, dispatch a fresh run with create and confirmation `CREATE celluloid Ohio USD10`. Run once. Inspect Ohio → Lightsail → Containers for celluloid and the Project=Celluloid tag. Ready means empty. No public endpoint or image is configured. On errors, check the actual service list before retrying. If AWS verification blocks creation, stop and follow AWS Support guidance.
5. Remove only CelluloidPilotCreate immediately after the attempt, including on failure. Record the run link, UTC time, state and costs in Jira. Do not publish credentials, environment variables or full service descriptions.

## Cleanup

When the pilot ends or deployment stalls, an authorized administrator should confirm the region, service name and tag, then use Lightsail → Containers → celluloid → Delete and confirm only that service. The developer group and this workflow have no delete privilege. Verify disappearance, record the time and review billing after it updates. Deleting the service loses its endpoint and deployments. The separate Neon database remains. Never delete an existing live deployment as routine test cleanup.
