# Fixture report architecture baseline

The house deployment standard for the fixture repo used by catalog consult acceptance. It is a test fixture, not real guidance.

## Fixed

- **Stored files:** generated files are kept on the self-hosted file server.
- **Outgoing email:** sent through the office SMTP relay.
- **Hosting:** one small container service; add redundancy only when an availability quality attribute calls for it.
- **Secrets:** environment variables locally; the production secret store in production.

## Per-environment adapters

| Concern | Local | Production |
| --- | --- | --- |
| File storage | a local folder | the self-hosted file server |
| Email | a local mail catcher | the office SMTP relay |

## Variable

- **Remote access.** Ask: "Do staff need to reach this from outside the office?" Yes: corporate VPN. No: office network only.
