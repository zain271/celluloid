# B10 · AWS learning period and free hosting decision

**28 December 2026. Owner cash ceiling CAD 0.** Use credits on an eligible AWS Free account for a temporary portfolio preview. Move to a free host before credits or access expire. No paid plan, upgrade or resource outside the Free plan is authorized. No accounts or resources were created for this review.

## Decision

1. Check the [AWS Free account plan](https://docs.aws.amazon.com/awsaccountbilling/latest/aboutv2/free-tier-plans.html). Eligible new customers start with USD 100 in credits. Assume no earned extras. The plan ends after six months or at zero balance, whichever happens first. Access then stops. Do not plan to recover anything after expiry. Avoid automatic upgrade actions, including joining AWS Organizations. Use synthetic demo data only.
2. Prefer a single [Lightsail Nano container](https://aws.amazon.com/lightsail/pricing/) if the console confirms Free plan access and credit coverage. Verify one node, public HTTPS, 512 MB RAM, 0.25 shared vCPU and transfer quota. Do not rely on legacy trial offers. No extra load balancer, domain, paid database or paid email.
3. If Lightsail is blocked, check an [eligible Linux EC2 t3.micro](https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/ec2-free-tier-usage.html) under the same Free plan. Use one prebuilt application image, one 16 GiB encrypted gp3 disk, one public IPv4 address and standard CPU credits. Confirm all line items are allowed before launching. Test a trusted HTTPS endpoint with automatic certificate renewal. No plain HTTP demo. If HTTPS or account eligibility blocks progress by Jan 2, deploy the same build on Render first and run the AWS lab separately.
4. Keep PostgreSQL on Neon Free throughout. Use the existing portfolio project page as the permanent link and change its demo button at migration. Do not print a temporary provider URL in a résumé.

| Route | Approx. USD per 730 hours before credits | Three-month model | Cash decision |
| --- | ---: | ---: | --- |
| Lightsail Nano, one node | 7.00 | 21.00 | Eligible Free plan and credits only |
| EC2 Linux t3.micro, gp3, IPv4 | 12.52 | 37.57 | Eligible Free plan and credits only |
| Original AWS architecture | 70.39 | 211.17 | Defer |
| Render Free + Neon Free | 0 | 0 | Verify quotas and no billable overages |

N. Virginia EC2 assumptions are USD 0.0104 per [instance hour](https://aws.amazon.com/ec2/instance-types/t3/), 0.005 per [IPv4 hour](https://aws.amazon.com/vpc/pricing/) and 0.08 per [gp3 GB-month](https://aws.amazon.com/ebs/pricing/). Confirm today's rates in the console. Three months use unrounded values. Base estimates exclude excess traffic, optional snapshots, image storage, taxes, logs and other account activity. Keep a credit reserve. Never use an upgrade as a workaround.

[Alerts and migration](hosting-runbook.md) · [January delivery plan](portfolio-release.md)

## Reproduce the estimate

Run from the repository root with Python 3. The calculator uses no credentials or network.

```bash
python3 scripts/estimate-hosting.py --check
python3 scripts/estimate-hosting.py --hours 744
python3 scripts/estimate-hosting.py --nat
```

### Original AWS cost model, separate from the Lightsail estimate

US East (N. Virginia), USD, 730 hours, light traffic, one Linux x86 task serving React and Spring Boot together. A two-zone public Application Load Balancer (ALB) accepts HTTPS only from pilot testers. The task has one outbound public IPv4 address and accepts application traffic only from the ALB security group. Private Single-AZ PostgreSQL accepts TLS connections only from authorized workloads. This capacity estimate assumes no high availability, no standing NAT gateway and no paid endpoints. The public task IP is a modelling choice subject to security review.

| Item | Monthly basis | USD |
| --- | --- | ---: |
| [Fargate](https://aws.amazon.com/fargate/pricing/) | 0.5 vCPU × 0.000011244 plus 1 GB × 0.000001235 per second | 18.02 |
| [ALB](https://aws.amazon.com/elasticloadbalancing/pricing/) | 0.0225 per hour plus 0.1 average capacity units × 0.008 per hour | 17.01 |
| [IPv4](https://aws.amazon.com/vpc/pricing/) | Two ALB addresses and one task address × 0.005 per hour | 10.95 |
| [RDS for PostgreSQL](https://aws.amazon.com/rds/postgresql/pricing/) | Small Single-AZ instance, provisionally 0.020 per hour | 14.60 |
| Database and snapshot storage | 20 GiB × 0.12 plus 2.00 snapshot allowance | 4.40 |
| [Private ECR](https://aws.amazon.com/ecr/pricing/) | 1 GB retained | 0.10 |
| [Secrets Manager](https://aws.amazon.com/secrets-manager/pricing/) | Four secrets × 0.40 | 1.60 |
| [CloudWatch](https://aws.amazon.com/cloudwatch/pricing/) | 1 GB of logs plus two standard alarms | 0.70 |
| [SES](https://aws.amazon.com/ses/pricing/) | 100 outbound messages at 0.10 per thousand | 0.01 |
| [Route 53](https://aws.amazon.com/route53/pricing/) and domain | One 0.50 hosted zone plus 18 annual domain allowance divided by 12 | 2.00 |
| Network and small usage | Transfer, API calls and temporary deployment overlap reserve | 1.00 |
| **Model total** | **USD, before tax and credits** | **70.39** |

The RDS instance, storage, domain and usage reserves are planning allowances, not verified SKU quotes. The domain can bill annually up front. RDS CPU surcharges, additional backups, cross-zone transfer, overlapping tasks, logs and traffic can exceed the model. Recheck region, class, engine support, retention and transfer in the [AWS Pricing Calculator](https://calculator.aws/) before reconsidering this design. Even if all allowances were zero, compute and ingress alone exceed the cash ceiling.

- January at 744 hours gives **USD 71.55**. Using one NAT gateway with 1 GB processed in place of direct task egress gives **USD 103.28** at 730 hours. A single gateway is a failure point.
- A 24-hour pilot with a full month of ancillary allowances gives **USD 11.80**. This assumes hourly resources are removed after the test. Monthly equivalents cannot predict the first invoice.
- No exchange rate is needed to reject a positive USD spend against CAD 0. Credits are excluded from every scenario. See [AWS plan conditions](https://docs.aws.amazon.com/awsaccountbilling/latest/aboutv2/free-tier-plans.html) before considering a temporary lab.

## Zero-cash fallback

Use a single [Render Free web service](https://render.com/docs/free) with a provider [HTTPS URL](https://render.com/docs/web-services) and one [Neon Free project](https://neon.com/docs/introduction/plans). No separate load balancer, paid disks, custom DNS, paid email provider or external container registry is required for this demo. Render builds the Dockerfile from the reviewed source revision. Use PostgreSQL for state, never the web service filesystem. No public email signup in this environment.

- Render Free has 750 instance hours per workspace per calendar month. One constantly running service in January would use 744. Check other projects first. A service idle for 15 minutes can take around a minute to wake. Do not add artificial keep-alives. Check [bandwidth](https://render.com/docs/outbound-bandwidth) and build minutes separately. Without a payment method, limit exhaustion can suspend services or builds. Do not attach a card to unlock overages.
- Start with one Neon database. Plan below 100 CU-hours per month and 5 GB of public transfer. At 0.25 CU, 100 CU-hours buys 400 active hours, less when compute scales up. Keep the demo dataset below 250 MB, bound connections, check autosuspend and avoid recurring database probes. Use the live dashboard if it shows stricter limits.
- Do not change an existing paid workspace or remove a payment method used for another project. If the free configuration cannot be isolated or the provider requires billable access, pause that route. A local demo remains available while another full-stack host is evaluated.

Neither portfolio hosting path satisfies the specific ECS and RDS criteria of B11. Keep AWS deployment, recovery drills and release 1.0 open until their own evidence is recorded.
