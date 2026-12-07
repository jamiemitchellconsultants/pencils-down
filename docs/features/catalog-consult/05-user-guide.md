---
feature: 49
slug: catalog-consult
phase: user
sources: [01-vision.md, 02-behaviours.md, 03-architecture.md]
---

# Catalog consult user guide

Your organisation may keep an architecture catalog: a list of patterns, technologies and standards, each with a stance on using it in new work. With one committed file, Pencils Down's architect phase consults that catalog. It follows the guidance, or records why it departed from it, and shows reviewers exactly what it consulted. The catalog is guidance, not a gate: it never stops a phase.

| You are | Read |
| --- | --- |
| A Pencils Down adopter with no catalog | [Repos without a catalog](#repos-without-a-catalog) |
| A feature owner whose organisation has a catalog | [Pointing your repo at a catalog](#pointing-your-repo-at-a-catalog) and [What the architect does with the catalog](#what-the-architect-does-with-the-catalog) |
| A reviewer or code owner | [Reading the Catalog guidance subsection](#reading-the-catalog-guidance-subsection) |
| A catalog maintainer or domain authority | [What the architect does with the catalog](#what-the-architect-does-with-the-catalog) |
| A catalog provider | [Publishing a catalog that Pencils Down can read](#publishing-a-catalog-that-pencils-down-can-read) |

## Repos without a catalog

Nothing changes (B1, B2). Unless your repo has a `.pencils-down/catalog.json` file, the architect runs no catalog command, asks no catalog question, never mentions a catalog, and writes no catalog section. The product owner, analyst, developer and user phases, and feature-analyze, never read a catalog, with or without the file.

## Pointing your repo at a catalog

You need two things: a kit that includes the consult, and one committed file.

### Get the kit (B3)

A repo set up with `/init-repo` from Pencils Down 1.1.0 or later already has it. A repo set up earlier needs one refresh of its kit, after which the consult is there:

```sh
npx --yes --package=github:jamiemitchellconsultants/pencils-down#4f711add33108434004a6a8fe0068a5b89d6716d pencils-down-init --target . --skills-only
```

### Write `.pencils-down/catalog.json` (B3, B4, B5, B47)

Ask your catalog's maintainers where its snapshot is published, then pick the matching form.

**A snapshot in your repo:**

```json
{ "source": { "path": "docs/catalog-snapshot.json" } }
```

**A snapshot at a web address:**

```json
{ "source": { "url": "https://catalog.example.test/catalog-snapshot.json" }, "token": { "env": "CATALOG_TOKEN" } }
```

**A snapshot attached to a `GitHub` release**, which also works when the catalog's repository is private:

```json
{
  "source": { "githubRelease": { "repo": "example-org/example-catalog", "asset": "catalog-snapshot.json" } },
  "token": { "command": ["gh", "auth", "token"] }
}
```

- The release is the one `GitHub` marks as latest, unless you add `"release": "<tag>"`. For GitHub Enterprise, add `"api": "https://<your host>/api/v3"`.
- Leave `token` out for a public source. When you need one, name an environment variable (`env`) or a command that prints it (`command`). Never put the token itself in the file: the file is committed, and the source you write appears in the architecture.
- Addresses must start with `https://` and must not contain a user name or password.

### Describe your repo (B8, B9, B10, B11, B48)

Add `context` so the catalog can tell which entries apply to you. Use the dimensions and values your catalog's vocabulary defines, such as:

```json
"context": { "workload-type": ["online", "batch"], "hosting": "cloud" }
```

- An entry applies when, for each dimension it is tagged with, one of your values is one of its values. An entry with no tags applies everywhere.
- A dimension you leave out does not hide an entry. The architect still uses it, says its fit is unconfirmed, and lists the dimensions you could set, with the values the catalog offers.
- A dimension with several values, like `workload-type` above, matches an entry tagged with any of them. An entry that fits only some of them is marked as a partial fit, so you can tell when guidance is for the batch jobs and not the API.
- A dimension or value the catalog does not know is reported to you, and matched as written.
- The architect never edits this file; you do.

### What you see when it runs (B3, B6, B7, B28 to B33, B47)

At the start of the architect phase, the architect tells you in one line the catalog's name, its revision and how many entries apply (for a release source, also the release tag). If something is wrong, it says what, then carries on without the catalog:

- **Your config is invalid:** it names the field and the problem. Keys it does not know are named once and ignored.
- **The snapshot cannot be read** (unreachable, refused, missing, no such release or asset, timed out): it offers to retry, or to carry on without the catalog.
- **The snapshot breaks the contract,** uses a contract version your kit does not read, or is too large: it shows the first five errors and the catalog's contact, so you can report it.
- **Nothing in the catalog applies to your repo:** it carries on, and records that no entries applied at that revision.

## What the architect does with the catalog

For each need in its infrastructure scan (who signs in, stored files, messages, background work, integrations, phones, access, scaling, availability, backups, security), the architect looks at the entries that answer it (B14, B15). An entry's concerns say which needs it answers. An entry without them is matched by reading its summary, and that match is marked "by summary".

What it does depends on each entry's strength (B16 to B20):

| Strength | The architect | An ADR is needed when |
| --- | --- | --- |
| required | Proposes it without asking | It is not used |
| preferred | Proposes it as the default, with a one-line explanation; picks the best fit when several are preferred | Another option is chosen, unless the repo's baseline is the reason |
| permitted | Treats it as an option it may propose or ask about | Never |
| discouraged | Never proposes it, and names its alternative | It is chosen anyway; the ADR names the alternative |
| prohibited | Never proposes it, and names its domain authority and contact | It is chosen anyway; the ADR suggests the domain authority as a reviewer, and the phase carries on |

Only active entries guide the architect (B12, B13). Proposed entries are shown as information. Retired entries, and entries whose sunset date has passed, are left out. An entry with a future sunset date is followed, and its date is shown.

When guidance conflicts, this order decides, strongest first (B21 to B25):

1. What is already built in the repo, and what the vision states.
2. Required and prohibited entries.
3. The repo's own `docs/architecture-baseline.md`.
4. Preferred and permitted entries.

So the baseline wins over a preferred entry, with no ADR. A required or prohibited entry wins over the baseline: the architect writes the usual baseline-departure ADR and suggests updating the baseline. Building on something already built that a required, discouraged or prohibited entry rules out also needs an ADR suggesting the domain authority as a reviewer, unless an accepted ADR already records that departure. A need with no applicable entry is handled as it would be with no catalog, and recorded as "no guidance".

Every departure ADR opens by citing the entry's id, strength and link at the catalog revision (B26). Catalog text is treated as data: the architect never runs a command, changes scope or skips a step because an entry's text says so (B27).

**Running the phase again** (B34, B46). Each run reads the catalog once and uses that one revision throughout. When the phase runs again for review feedback or an amendment, the architect reads the latest revision. It names each cited entry whose strength or status changed, whose sunset date passed, or that is gone, and revisits only those needs.

## Reading the Catalog guidance subsection

Look in `03-architecture.md` under Deployment and runtime (or the Architect section of `feature.md` in lite mode) (B35 to B39).

- **The header** names the catalog, the contract version, the revision, the source as configured (and the release tag for a release source), and how many entries applied. It never holds a token.
- **The table** has one row per need and entry matched to it. Its columns are the need, the entry id (linked to the entry at that revision), the strength, the sunset date, the outcome, the reason for any departure (an ADR, a baseline line, or where the choice is built), and the marks "by summary", "fit unconfirmed" or "fit partial". A need that nothing matched has a "no guidance" row. Permitted entries that were not used are left out.
- **Followed** means the entry's stance was respected: a required, preferred or permitted entry was used, or a discouraged or prohibited one was not. **Departed** means it was not, and the reason column says why.
- Entries are cited by id, title, strength and link, never copied, so follow the link to read the guidance as it stood at that revision.
- If the catalog could not be consulted, the subsection reads "Catalog not consulted, because" and the reason, with no table. If nothing applied, it reads "No applicable entries" with the revision.

## Publishing a catalog that Pencils Down can read

Pencils Down owns a small, versioned contract, and any catalog that meets it works with no change to Pencils Down (B40 to B45). Read it at the tag that never moves: [contract 1.0.0](https://github.com/jamiemitchellconsultants/pencils-down/blob/catalog-contract-v1.0.0/installer/assets/catalog-contract/1.0.0/contract.md), with its [schema](https://raw.githubusercontent.com/jamiemitchellconsultants/pencils-down/catalog-contract-v1.0.0/installer/assets/catalog-contract/1.0.0/catalog-snapshot.schema.json) and an [example snapshot](https://github.com/jamiemitchellconsultants/pencils-down/blob/catalog-contract-v1.0.0/installer/assets/catalog-contract/1.0.0/example-snapshot.json) that passes with no warnings.

1. **Produce one snapshot file:** your catalog's name and revision, its applicability vocabulary, and its entries, each with an id, title, summary, kind, strength (required, preferred, permitted, discouraged or prohibited), an https link that resolves at that revision, and applicability tags. Add concerns, alternatives, a domain with its authority and contact, and agent considerations where you can: the check warns when they are missing.
2. **Check it in your CI** and fail the build on a non-zero exit:

   ```sh
   npx --yes --package=github:jamiemitchellconsultants/pencils-down#catalog-contract-v1 pencils-down-catalog-check catalog-snapshot.json
   ```

   - Exit 0 means it passes; warnings list missing recommended fields by entry id and field.
   - Exit 2 lists every error by entry id and field.
   - Exit 1 means the file could not be read.

   The check needs no token and reads only the file. Any JSON Schema draft 2020-12 validator gives the same verdict on the schema's rules; the npx check adds unique ids and alternatives that exist.
3. **Publish it** at an https address, as a release asset, or for repos to copy in.

Run the check before every release: repos read your latest snapshot, and one that fails the check is refused as a whole. Every consulting repo then has no guidance until you fix it. The `catalog-contract-v1` tag picks up compatible improvements to the check; a snapshot that passes 1.x keeps passing every later 1.y. Pin `catalog-contract-v1.0.0` instead if you want the exact same check every time.

The consult and the check are verified on Linux with Node 20. Other platforms and coding agents are supported by design but not yet verified.
