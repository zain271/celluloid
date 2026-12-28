#!/usr/bin/env python3
"""Celluloid B10. Offline planning only. No SDK, credentials or network access."""
import sys

# All rates are integer billionths of a US dollar. Round only at display time.
USD = 1_000_000_000
CENT = USD // 100


def money(n):
    cents = (n + CENT // 2) // CENT
    return f"{cents // 100}.{cents % 100:02d}"


def estimate(hours, tasks=1, nat=False):
    # Static snapshot. See docs/operations/aws-costs.md for pricing pages and assumptions.
    h = hours
    sec = h * 3600 * tasks
    return {
        "Fargate Linux x86, 0.5 CPU and 1 GB per task": sec * (11_244 // 2 + 1_235),
        "HTTPS application load balancer": h * 22_500_000,
        "Load balancer, 0.1 LCU average": h * 800_000,
        "Public IPv4, two ALB plus egress addresses": h * (2 + (1 if nat else tasks)) * 5_000_000,
        "Optional NAT, one gateway and 1 GB": (h + 1) * 45_000_000 if nat else 0,
        "Private RDS PostgreSQL, allowance": h * 20_000_000,
        "RDS storage, 20 GiB monthly allowance": 20 * 120_000_000,
        "Retained snapshot allowance": 2_000_000_000,
        "ECR private storage, 1 GB": 100_000_000,
        "Secrets Manager, four secrets": 4 * 400_000_000,
        "CloudWatch, 1 GB logs and two alarms": 500_000_000 + 2 * 100_000_000,
        "SES, 100 simple outbound emails": 100 * 100_000_000 // 1000,
        "Route 53 hosted zone": 500_000_000,
        "Domain renewal, USD 18/year allowance": 18 * USD // 12,
        "Network and small usage reserve": 1_000_000_000,
    }


def ec2(hours):
    return hours * (10_400_000 + 5_000_000) + 16 * 80_000_000


def main():
    usage = "Usage: estimate-hosting.py [--hours 1..744] [--tasks 1|2] [--nat] [--check]"
    hours, tasks, nat, check = 730, 1, False, False
    args = iter(sys.argv[1:])
    for arg in args:
        if arg in ("-h", "--help"):
            print(usage)
            return
        if arg == "--check":
            check = True
        elif arg == "--nat":
            nat = True
        elif arg.split("=", 1)[0] in ("--hours", "--tasks"):
            name, sep, raw = arg.partition("=")
            if not sep:
                raw = next(args, "")
            if not raw.isdecimal() or len(raw) > 3:
                raise SystemExit(usage)
            if name == "--hours":
                hours = int(raw)
            else:
                tasks = int(raw)
        else:
            raise SystemExit(usage)
    if not 1 <= hours <= 744 or tasks not in (1, 2):
        raise SystemExit(usage)
    if check:
        base = estimate(730)
        checks = [
            money(ec2(730)) == "12.52",
            money(3 * ec2(730)) == "37.57",
            money(sum(base.values())) == "70.39",
            sum(estimate(730, nat=True).values()) - sum(base.values()) == 32_895_000_000,
            sum(estimate(730, 2).values()) > sum(base.values()),
            0 < sum(estimate(24).values()) < sum(base.values()),
            money(sum(estimate(744).values())) == "71.55",
        ]
        if not all(checks):
            raise SystemExit("FAIL - reconcile the model, test values and cost record")
        print("PASS - seven offline model checks")
    print("CAD 0 cash ceiling. Only eligible Free plan usage. Never upgrade.")
    print("Lightsail Nano: USD 7/month or USD 21 for three months before credits.")
    print("EC2 base per 730 hours: USD", money(ec2(730)), "or three months USD", money(3*ec2(730)))
    print("Render Free + Neon Free: CAD 0 within quotas")
    print("Separate original ECS model follows. Flags affect ECS only.")
    costs = estimate(hours, tasks, nat)
    print(f"US East (N. Virginia) | {hours} hours | pre-credit USD | monthly extras included")
    for item, cost in costs.items():
        print(f"{item:<54} {money(cost):>7}")
    print(f"Estimated USD before tax and credits: {money(sum(costs.values()))}")
    print("Paid provisioning: NO GO. Check actual Free plan eligibility and remaining credits.")
    print("No resources queried or changed.")


if __name__ == "__main__":
    main()
