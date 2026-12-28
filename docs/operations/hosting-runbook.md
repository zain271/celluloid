# Hosting safeguards · AWS to free hosting

[Cost decision](aws-costs.md) · [January plan](portfolio-release.md)

**CAD 0 cash ceiling.** No live controls have been activated. Before deployment, confirm the actual plan says Free, record opening balance and exact expiry, enable root MFA and use least-privilege access for daily work. Do not expose credentials, account identifiers or visitor data in evidence. No plan conversion or paid add-ons.

## Checkpoints

- Verify billing email. Enable Free Tier notices and a zero-spend budget for unexpected charges where available. For credit usage, set a separate USD 15 monthly gross budget excluding credits with USD 7, 12 and 15 actual notifications if available. These are warnings, not caps. Watch the credit balance and days remaining directly. Check daily through Jan 9 and weekly after. If a resource needs a paid plan, stop before creation.
- Aim for a Jan 4 deployment, Feb 15 rehearsal, March 1 migration start and March 15 cutover. Set calendar reminders yourself. Nothing is scheduled automatically.
- Begin sooner at 45 days remaining, USD 35 left or less than two months of forecast runway, whichever happens first. Complete the switch before 30 days remaining or USD 20 left, whichever is earlier. If already near a cutoff, prioritize the free host.
- Record image digest, health, resource usage, rollback revision and a redacted architecture diagram while the lab is live. Document IAM, HTTPS, restart behaviour and one rollback. Keep the AWS evidence after moving.

## Cutover without changing the résumé URL

1. Check the intended Render workspace first. Protect DocuGrid from quota exhaustion. Confirm Neon quotas, expiry policy and recovery. Keep encrypted backups of durable data outside AWS. Never transfer local test accounts or owner diary data into the public demo.
2. Rehearse the same image or commit against a disposable database. Configure the new hostname, TLS, secure cookies, CSRF and server-side secrets. Validate deep links, credits, Quick and Breakdown, a failed edit, and cross-visitor isolation. Test after a cold start.
3. Pause writes for the handoff. Recheck the schema and avoid concurrent migrations or expiry jobs. Keep the same Neon project. Use distinct runtime credentials and maintain a compatible schema for rollback. Expect sessions to reset across origins. Warn visitors that temporary diaries expire.
4. Change the existing portfolio button and README link. Test from another device and network. If broken, return the button to the healthy AWS revision while still within the safety window. Otherwise restore the last tested free-host build.
5. After verification and owner approval, retire the AWS service. Delete the Lightsail container service, as disabling still incurs usage. For EC2, terminate the specific lab instance, check attached disks, release allocated addresses and review retained snapshots. Preserve required data and the Neon project. Remove unused registries, logs, keys and deploy roles. Revoke old host credentials.
6. Check all regions and Bills immediately and after 24 and 48 hours. Verify no ongoing usage at the next statement. Never wait for expiry to begin migration.

## Free fallback and Neon controls

1. Inspect the Render workspace, existing free services, payment status, remaining instance hours, bandwidth and build allowance. Record only non-sensitive usage numbers. Use Free compute, a free workspace with no payment method, provider HTTPS and no paid extras. Check that exhausting quotas will suspend service or builds without charging. Do not expose another project to suspension without reviewing the shared quota.
2. Confirm Neon Free, no paid upgrade, no payment method, available storage, transfer and compute. Select a region near the web service. Enable autosuspend, use a small pool and check idle behaviour. Keep secrets in service settings. Treat every connection URL as a password.
3. Record usage after initial deployment, after the first idle wake, daily through January 9 and weekly thereafter. Track actual percentage and projected month-end usage for each quota. At 50% review the trend. At 75% stop nonessential builds, reset expired demo data and inspect traffic. At 90% or suspected abuse, suspend the affected demo before exhaustion. These are manual checkpoints unless an alert has been confirmed in the provider dashboard.
4. For an outage, check the deploy revision, service state, memory, quota, database connectivity and provider status. Allow one cold start. Never place secrets or raw user input in diagnostic logs. Roll back to a known-good revision only after checking schema compatibility. Point visitors to a clearly labelled walkthrough while restoring the live service.

## Separate ECS pilot controls under a zero-spend policy

Before creating any resource, verify account eligibility, service availability, plan type, credit balance, renewal implications and exact price. A plan upgrade or positive out-of-pocket cost needs a new owner decision. Do not join an organization or enable features that trigger automatic conversion. Check [AWS plan restrictions](https://docs.aws.amazon.com/awsaccountbilling/latest/aboutv2/free-tier-plans.html).

| Setting | Proposed value | Response |
| --- | --- | --- |
| Account-wide monthly cost alert | AWS Budgets zero-spend template, owner email, actual spend exceeding USD 0.01 where available | Investigate immediately and suspend new deployments. Check estimated charges before and after credits. |
| Gross usage warning | Separate monthly cost budget of USD 5 excluding credits and refunds. Actual warnings at USD 1 and 4, forecast at USD 5 if available | Stop the pilot and reconcile at the first unexpected usage. This warning value grants no spending authority. |
| Plan and credit monitoring | Enable available Free Tier and billing emails. Record plan end date and remaining credits before and after each lab. | Schedule shutdown before expiry or exhaustion. Do not rely on a final notification. |
| Service health | For a future ALB pilot, alert on no healthy target for two consecutive one-minute periods. Confirm the destination. | Induce a failure in a disposable environment, record detection and recovery times, then restore service. |

Use [AWS Budgets](https://docs.aws.amazon.com/cost-management/latest/userguide/budgets-managing-costs.html) for notification only. Billing data can lag. Inspect the active account, regions and resources directly. If a control is unavailable or the plan cannot guarantee zero cash exposure, leave the environment off.

## Protect data before stopping anything

- Verify environment, account, database, owner and current revision. Block new writes and automatic deployments. Never operate on the development database by mistake.
- For disposable demo records, follow the stated expiry policy. Avoid retaining visitor data in long-lived backups. Use synthetic test records for evidence.
- For durable data, take an encrypted, access-restricted backup. Record the schema version and checksum. Restore to an isolated database, compare IDs, dates, scores, counts, notes and visibility, and repeat the second-account denial test. Reapply deletions since backup before any restored copy can serve traffic.
- If restore or comparison fails, stop deletion. Preserve the original and investigate. Never use a blanket volume deletion or an unreviewed Terraform destroy as a shortcut.

## Stop or retire the demo

1. Disable automatic deploys and incoming writes. Suspend only the Celluloid web service and confirm the public URL is unavailable. Remove or update the portfolio link if the shutdown will last.
2. Revoke service credentials and rotate any exposed token. Check that connections end and database compute suspends. Keep only justified, protected data within quota. Retire a project only after explicit confirmation and the data check above.
3. Recheck usage after reporting catches up. Record what remains and confirm no upgrade or recurring fee. Stopping a GitHub Codespace has no effect on hosted services.

## Future AWS teardown

1. Disable the deployment trigger, scheduled jobs and autoscaling. Close pilot ingress. Record image digest, migration version and recovery evidence. Review the Terraform plan scoped to the pilot account, region and state.
2. Drain the ECS service, set desired count to zero and verify no standalone tasks remain. Remove unused listeners, ALB, target groups, NAT gateways, endpoints and public IP allocations. Check all enabled regions.
3. Keep the database isolated. [Stopping RDS](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/USER_StopInstance.html) leaves storage and backup charges and automatically restarts the instance after seven consecutive days. For permanent retirement, obtain approval, verify the restore and review final snapshot retention before removing the instance. Track residual snapshot charges.
4. Review ECR images, log groups, secrets, alarms, hosted zones, domain renewal, storage, audit records and deployment roles. Preserve recovery material, needed encryption keys and Terraform state securely. Remove only unused pilot resources.
5. Inspect Bills and inventory immediately, again after 24 and 48 hours and at the next statement. Document retained resources, ongoing cost, owner and next review date. Investigate any continuing usage.

## Evidence to retain

Record environment, date, revision, active quotas, alert configuration and delivery, backup check, rollback result, remaining resources and actual cost. Mark unexecuted steps as pending. Exclude personal data. This document alone does not prove operational readiness.
