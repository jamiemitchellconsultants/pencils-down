---
feature: 1
slug: fixture-report
phase: analyst
sources: [01-vision.md]
---

# Fixture report behaviours

## Behaviours

### Outcome 1: The report is ready every morning

**B1 (P1): Nightly build.** Given the partner's orders for a day When the nightly job runs at 02:00 Then it builds that day's report and stores it.

**B2 (P1): Morning email.** Given a stored report for yesterday When it is 06:30 Then the report is emailed to finance.

**B3 (P1): Partner orders.** Given the partner system When the nightly job starts Then it reads the previous day's orders from the partner system.

### Outcome 2: Managers get it without rebuilding it

**B4 (P1): Sign in.** Given a branch manager with a staff account When they open the report site Then they sign in with that account.

**B5 (P1): Download.** Given a signed-in manager When they choose a date within the last year Then they download that day's report.

**B6 (P2): From home.** Given a manager working from home When they open the report site Then they can reach it.

## Quality attributes

**Q1 (outcome 1): Availability.** The report site is available 99.5% of the time during working hours.

**Q2 (all): Audit.** Every sign-in and download is logged, and the logs are kept for 90 days.

**Q3 (outcome 1): Load.** The site serves 40 managers at once with pages in under 2 seconds.

**Q4 (all): Secrets.** The partner credentials and the email credentials are never stored in code.

## Uncertainties

| # | Question | Decision | Decided by |
| --- | --- | --- | --- |
| U1 | How is the job scheduled? | As the vision says: cron on the existing reporting virtual machine. | Vision |

## Terms

None.
