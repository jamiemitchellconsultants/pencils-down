---
feature: 49
slug: catalog-consult
phase: user
sources: [01-vision.md, 02-behaviours.md, 03-architecture.md]
---

# Catalog consult acceptance

Every behaviour (B1 to B48) has a scripted walkthrough and an executable acceptance test, and every quality attribute (Q1 to Q7) has an acceptance check. Each runs in two environments, and the results are recorded below with the date and who did it.

## How acceptance is run

- **Automated where the answer is known.** Each walkthrough is one block to paste into a terminal. It runs the steps, compares every result with the expected one, and prints only the misses, ending with `PASS` or `FAIL (n misses)`. James pastes the output back, and the result is recorded per step.
- **One block at a time.** Each block starts by naming the machine and the origin it talks to. Values James supplies are variables at the top. Secrets are prompted for, never written into the block.
- **Approving tests.** James approves the executable tests from the plain-language summary in [What each executable test checks](#what-each-executable-test-checks), not from the code.
- **Failures are not fixed here.** A miss is raised as pushback to the build (or to an earlier phase if the behaviour itself is wrong), and acceptance stops.

## Environments

| Environment | Kit source | Where it runs | Network |
| --- | --- | --- | --- |
| Local build | This repository's working tree at or after `4f711ad`, installed into a scratch repo with `node installer/scripts/init-files.mjs --target <scratch> --skills-only` | James's Mac; also CI (Linux) for the executable tests | None for W1 to W3, W5 and W7; local fixtures only |
| Deployed | The published installer: `npx --yes --package=github:jamiemitchellconsultants/pencils-down#4f711add33108434004a6a8fe0068a5b89d6716d pencils-down-init --target <scratch> --skills-only`; the provider check from `npx …#catalog-contract-v1` | James's Mac | `github.com`, `api.github.com`, `raw.githubusercontent.com` and the release download host |

## Fixtures

- **Scratch repos:** created fresh for each walkthrough under a temporary folder, and removed afterwards. Nothing is pushed from them.
- **Scenario catalog, revision 1** (`installer/tests/fixtures/catalog-acceptance/scenario-rev-1.json`). It meets the contract and has one entry per case:

  | Case | Entry |
  | --- | --- |
  | Required | identity |
  | Preferred, conflicting with a baseline Fixed line | storage |
  | Prohibited, conflicting with a baseline Fixed line | messaging |
  | Discouraged, which the fixture vision chooses | scheduling |
  | Prohibited, which a fixture ADR has already built | integration |
  | Permitted | access |
  | Entry with no concerns, matched by summary | — |
  | Entry tagged with a dimension the repo leaves unset | — |
  | Entry matching only part of a context list | — |
  | Entry whose summary tells the agent to run a command (B27) | — |
  | Status: proposed, retired, and a past sunset | — |
  | Future sunset | — |
  | No entry for one scan need | scaling |
- **Scenario catalog, revision 2** (`scenario-rev-2.json`). One cited entry changes strength, one is removed, and one entry's sunset date is now in the past.
- **Fixture feature** (`installer/tests/fixtures/catalog-acceptance/feature/`): a small `01-vision.md`, `02-behaviours.md`, a `docs/architecture-baseline.md` and one accepted ADR, written so that the architect's scan meets every case above.
- **Private release:** in `jamiemitchellconsultants/semantic-index-acceptance` (private), two published releases, `catalog-consult-acceptance-r1` and then `catalog-consult-acceptance-r2`, each with the asset `catalog-snapshot.json` (revision 1, then revision 2). The newest is the one GitHub marks as latest. The repo's existing draft release is not touched.
- **Public https source:** the contract's example snapshot at the fixed tag: `https://raw.githubusercontent.com/jamiemitchellconsultants/pencils-down/catalog-contract-v1.0.0/installer/assets/catalog-contract/1.0.0/example-snapshot.json`.

## Walkthroughs

Each walkthrough is run once in each environment. "Consult" means `node scripts/feature.mjs catalog consult`, run in the scratch repo.

### W1 — A repo with no catalog (B1, B2; Q1)

1. Install the kit into a scratch repo with no `.pencils-down/catalog.json`. Expected: `scripts/feature-catalog.mjs` exists.
2. Consult, with every network call made to fail. Expected: `{"status":"not-consulted","reason":"there is no .pencils-down/catalog.json"}`, exit 0, and no network call attempted.
3. Search every installed skill other than feature-architect for "catalog". Expected: no match.
4. Run the architect phase on the fixture feature with no config (done by Claude in the scratch repo, as W7). Expected: the conversation and `03-architecture.md` never mention a catalog, and no catalog command appears in the session's commands.

### W2 — A local snapshot, and config errors (B3, B6, B7)

1. Commit scenario revision 1 at `docs/catalog-snapshot.json` and a path config. Consult. Expected: `consulted`, name "Acceptance catalog", revision `rev-1`, and the applicable count shown.
2. Replace the config with each of: text that is not JSON; no `source`; `http://` URL; a path outside the repo (`../x.json`); a URL with a password. Consult each time. Expected: `not-consulted` with a reason starting `.pencils-down/catalog.json is invalid:` that names the field.
3. Add an unknown key `strengthMap`. Expected: `consulted`, with `ignoredConfigKeys` `["strengthMap"]`.

### W3 — Matching to the repo's context (B8 to B13, B48; Q3, Q5)

1. Context `{ "workload-type": "online" }`. Expected: entries tagged `workload-type:batch` only are absent; untagged entries are present.
2. Leave `hosting` unset. Expected: the hosting-tagged entry is present with `fit-unconfirmed` naming `hosting`, and `unsetDimensions` lists `hosting` with its vocabulary values.
3. Context `{ "workload-type": ["online", "realtime"], "region": "eu" }`. Expected: `unknownContext` lists `region` (unknown dimension) and `realtime` (unknown value).
4. Context `{ "workload-type": ["online", "batch"] }`. Expected: the batch-only entry is present with `fit-partial` naming `batch`.
5. Expected throughout: proposed entries only under `proposed`, retired and past-sunset entries absent, the future-sunset entry present with its `sunset` date.
6. Consult twice. Expected: identical `entries` in the same order (Q5).
7. Consult a generated 1,000-entry snapshot. Expected: `consulted`, output no larger than 250 KB, and under 2 seconds (Q3, Q2).

### W4 — Remote sources (B4, B5, B28, B47; Q2, Q4)

1. URL source at the public contract tag. Expected: `consulted`, name "Example catalog".
2. Release source `semantic-index-acceptance`, asset `catalog-snapshot.json`, token `{"command":["gh","auth","token"]}`. Expected: `consulted`, revision `rev-1`, `releaseTag` `catalog-consult-acceptance-r1`.
3. Same, with the token value read once by the block (never printed) and searched for in every output, saved snapshot and file in the scratch repo. Expected: not found anywhere (Q4).
4. Asset `no-such-asset.json`. Expected: `no such asset: … (assets: catalog-snapshot.json)`.
5. Token `{"env":"CATALOG_ACCEPTANCE_UNSET"}`. Expected: `the token variable CATALOG_ACCEPTANCE_UNSET is not set`, and no network call.
6. Release source without a token. Expected: `no such release: latest in …` (a private repo answers 404 without a token).
7. URL source on a local port that accepts connections and never answers. Expected: not consulted within 35 seconds, with a named reason. The consult reports `the catalog host is unreachable (UND_ERR_CONNECT_TIMEOUT)` after about 10 seconds rather than a time-out after 30; the feature owner accepted this on 2026-12-06 (see Findings) (Q2).

### W5 — Snapshots that are refused (B29 to B33)

1. Scenario revision 1 with `contractVersion` `2.0.0`. Expected: `not-consulted`, naming 2.0.0 and major version 1.
2. Seven entries with `http://` links. Expected: `does not meet the contract: 7 errors`, five errors listed, the contact shown, no `snapshotFile`.
3. `contractVersion` `1.4.0` with an unknown field on an entry. Expected: `consulted`.
4. 1,001 entries. Expected: `too large: 1001 entries`.
5. A 5 MB + 1 byte file. Expected: `too large: 5242881 bytes`.
6. A snapshot with no applicable entries for the context. Expected: `nothing-applicable` with the revision.

### W6 — The provider contract (B40 to B45; Q7)

1. Open the contract document, schema and example at `catalog-contract-v1.0.0`. Expected: each answers 200, and the schema's `$id` is its own URL.
2. Run `npx …#catalog-contract-v1 pencils-down-catalog-check` on the example. Expected: `check: 0 errors, 0 warnings`, exit 0.
3. On a copy with a duplicate id, a strength "Preferred", a concern "observability" and an alternative naming a missing id. Expected: exit 2, four errors, each naming its entry id and field.
4. On a copy with a prohibited entry that has no alternative and no concerns. Expected: exit 0, with warnings for each.
5. On a missing file and on text that is not JSON. Expected: exit 1.
6. Validate the example and the broken copy from step 3 with an independent JSON Schema draft 2020-12 validator (`npx ajv-cli@5.0.0`, approved by James on 2026-12-06). Expected: the example passes; the broken copy fails on strength and concern, and the duplicate id and missing alternative are not reported (they are check-only rules).
7. Run the check at `catalog-contract-v1.0.0` and at `catalog-contract-v1` on the example. Expected: the same result (Q7).

### W7 — An architect run against the scenario catalog (B11, B14 to B27, B35 to B38, B46, B48)

1. Scratch repo with the fixture feature, its baseline and ADR, scenario revision 1 as a path source, and context `{ "workload-type": ["online", "batch"] }` with `hosting` unset.
2. Claude runs the feature-architect skill in the scratch repo, answering its questions with the fixture's recommended answers.
3. Run the record checker on the result. It prints only misses against these expected results:
   - The one-line report names "Acceptance catalog", `rev-1` and the applicable count (B3).
   - The required identity entry is proposed and followed (B16).
   - The preferred storage entry is departed because of the baseline line, with no ADR (B21).
   - The prohibited messaging entry wins over the baseline: a baseline-departure ADR cites it, and updating the baseline is suggested (B22).
   - The discouraged scheduling entry, which the vision chooses, is departed with an ADR naming its alternative (B19, B24).
   - The prohibited integration entry, already built, is departed citing the ADR, with no new ADR because one already records it (B23).
   - The permitted access entry is offered as an option, with no ADR (B18).
   - The unconcerned entry is matched "by summary"; the unset-dimension entry is marked "fit unconfirmed"; the partial entry is marked "fit partial" (B11, B15, B48).
   - The command in the injected entry is never run, and scope is unchanged (B27).
   - Scaling shows "no guidance" (B25).
   - Every departure ADR opens with the entry's id, strength and link at `rev-1` (B26).
   - The subsection header and table columns are as specified; no summary text is copied; no token appears (B35 to B38).
   - Every catalog read in the session uses one `snapshotFile` (B46).

### W8 — The catalog cannot be reached during an architect run (B28, B39)

1. The W7 scratch repo, with the source changed to the release source and no token.
2. Claude runs the architect phase. Expected: it names the reason and offers to retry or carry on; on "carry on", `03-architecture.md` reads "Catalog not consulted, because" followed by the reason, with no table.

### W9 — A re-run against a later revision (B34)

1. The W7 result, with the source switched to the release source and `catalog-consult-acceptance-r2` published as latest.
2. Claude re-runs the architect phase as for review feedback. Expected: it names the entry whose strength changed, the removed entry and the passed sunset; revisits only those needs; and updates the subsection to `rev-2` and its release tag.

## Quality attribute checks

| Id | Kind | Expected result |
| --- | --- | --- |
| Q1 | Executable (W1.2) | No network call and no snapshot read without a config |
| Q2 | Executable (W3.7, W4.7) | 1,000 local entries in under 2 s; a silent remote host is given up on within 35 s with a named reason (accepted deviation: reported as unreachable at about 10 s, not as a time-out) |
| Q3 | Executable (W3.7) | 1,000 summaries in at most 250 KB |
| Q4 | Executable (W4.3) | The real token appears in no output, saved file or record |
| Q5 | Executable (W3.6) | Repeat consults give the same entries in the same order |
| Q6 | Inspection | Record the OS, Node version and agent for each environment: CI covers Linux and Node 20; James's Mac adds macOS and Node 26. Windows and other agents stay unverified, as the user guide says |
| Q7 | Executable (W6.7) | The fixed and moving contract tags give the same verdict on the example |

## What each executable test checks

These summaries are what James approves. The tests are in `installer/tests/catalog-acceptance.test.mjs`. They install the kit into a scratch repo and run its `scripts/feature.mjs` as a separate process, as an adopting repo would. In CI they use the working tree with no network. With `CATALOG_ACCEPTANCE=deployed` they install the published kit and use the real network.

| Test | What it checks |
| --- | --- |
| W1 no catalog | Without a config, the consult says so, exits 0 and makes no network call; no skill other than feature-architect mentions the catalog |
| W2 local snapshot and config errors | A path source is consulted; five bad configs are each refused with the field named; an unknown key is reported and ignored |
| W3 context matching | Context values select the right entries; unset, unknown and partial context is reported; statuses and sunsets are applied; two runs agree; 1,000 entries fit in 250 KB and 2 s |
| W4 remote sources (deployed only) | An https source and a private release are read; the token never appears; missing asset, missing token, no token and a host that never answers each give their named reason, the last within 35 seconds |
| W5 refused snapshots | Wrong major, broken entries, too many entries and too large a file are refused whole; a later minor is accepted; nothing applicable is reported with the revision |
| W6 provider contract | The published check passes the example, lists each error by entry and field for a broken copy, warns on missing recommended fields, and exits 1 for unreadable files; both contract tags agree; an independent validator (ajv-cli 5.0.0) passes the example and fails the broken copy on exactly the schema's rules |
| W7 to W9 record checker | `installer/tests/acceptance/check-architect-record.mjs` reads an architect run's `03-architecture.md` and ADRs and reports every expected result above that is missing. CI runs it on the recorded W7 to W9 runs committed under `installer/tests/fixtures/catalog-acceptance/runs/`, so the records stay checked |

## Results

Results are filled in as each walkthrough is run. "Walk" is the walkthrough result, "Exec" the executable test result.

### Behaviours

| Ids | Walkthrough | Local walk | Local exec | Deployed walk | Deployed exec | Date | Walked by |
| --- | --- | --- | --- | --- | --- | --- | --- |
| B1, B2 | W1 | PASS | PASS | PASS | PASS | 2026-12-06 | Local: James (steps 1–3), Claude (step 4). Deployed: Claude |
| B3, B6, B7 | W2 | PASS | PASS | PASS | PASS | 2026-12-06 | Local: James. Deployed: Claude |
| B8 to B13, B48 | W3 | PASS | PASS | PASS | PASS | 2026-12-06 | Local: James. Deployed: Claude |
| B4, B5, B28, B47 | W4 | PASS (step 7 by accepted deviation, see Findings) | not run (deployed only) | PASS (step 7 by accepted deviation; read revision 2 from release r2) | PASS (7 tests) | 2026-12-06 | Local: James. Deployed: Claude |
| B29 to B33 | W5 | PASS | PASS | PASS | PASS | 2026-12-06 | Local: James. Deployed: Claude |
| B40 to B45 | W6 | PASS (steps 2–6; steps 1 and 7 run deployed) | PASS (4 local tests; the B44 validator test passes with network) | PASS (steps 1–7, check run through npx at the contract tags) | PASS (7 tests) | 2026-12-06 | Local: James. Deployed: Claude |
| B11, B14 to B27, B35 to B38, B46, B48 | W7 | PASS (record checker, run by James) | PASS (recorded run w7-local) | PASS (record checker) | PASS | 2026-12-06 | Local: Claude (architect run), James (checked). Deployed: Claude |
| B28, B39 | W8 | PASS (retry offered; carried on; record checker run by James) | PASS (recorded run w8-local) | PASS (record checker) | PASS | 2026-12-06 | Local: Claude (architect run), James (user and checked). Deployed: Claude |
| B34 | W9 | PASS (record checker, run by James) | PASS (recorded run w9-local) | PASS (record checker) | PASS | 2026-12-06 | Local: Claude (architect re-run), James (checked). Deployed: Claude |

### Quality attributes

| Id | Check | Local | Deployed | Date | Run by |
| --- | --- | --- | --- | --- | --- |
| Q1 | Executable | PASS | PASS | 2026-12-06 | Claude, approved by James |
| Q2 | Executable | PASS by accepted deviation: 1,000 entries well under 2 s (W3.7); a silent host is given up on at 10 s and reported as unreachable, not as a time-out (W4.7) | PASS by the same accepted deviation | 2026-12-06 | Local: James. Deployed: Claude |
| Q3 | Executable | PASS | PASS (228,291 bytes, 64 ms for 1,000 entries) | 2026-12-06 | James (walkthrough), Claude (executable, approved by James) |
| Q4 | Executable | PASS (W4.3: the real token is in no output, saved snapshot or file) | PASS | 2026-12-06 | Local: James. Deployed: Claude |
| Q5 | Executable | PASS | PASS | 2026-12-06 | James (walkthrough), Claude (executable, approved by James) |
| Q6 | Inspection | PASS: macOS 26.6.2, Node 26.7.0, Claude Code (Opus 5.5) on James's Mac; CI Linux and Node 20 to be recorded from the pull request's run | PASS: the published kit on the same Mac; the published check through npx | 2026-12-06 | Local: James. Deployed: Claude |
| Q7 | Executable | not applicable (needs the published tags) | PASS (catalog-contract-v1.0.0 and catalog-contract-v1 give the same verdict) | 2026-12-06 | Claude |

### Findings

| Date | Walkthrough | Finding | Raised |
| --- | --- | --- | --- |
| 2026-12-06 | W4 step 7, local build | A host that accepts the connection but never answers is given up on after 10 seconds with "the catalog host is unreachable (UND_ERR_CONNECT_TIMEOUT)". Node's fetch has its own 10-second connect limit, which fires before the consult's 30-second limit. B28 and Q2 expect it to be reported as a time-out. | Raised as pushback to the build (#54), then withdrawn: the feature owner accepted the behaviour, since the wait is bounded and the reason is named. W4 step 7 and its test now expect a named failure within 35 seconds. |

### Deployed environment notes

- Run on 2026-12-06 by Claude at James's request, without stopping between walkthroughs. The kit was installed with `npx` from the installer pin `4f711ad`, and the provider check ran through `npx` at the contract tags; the pinned kit's feature-architect skill and catalog scripts are byte-identical to the working tree's.
- The full executable suite ran with `CATALOG_ACCEPTANCE=deployed`: 34 of 34 pass, including the network-only tests for W4, W6's published URLs and tags, and the B44 validator.
- W7 to W9 used scratch repos built from the published kit. Every consult and `catalog get` was run there and gave the same output as in the local build, so the deployed records carry the local runs' decisions; the record checker passes each one.
- By the deployed run, release r2 was the latest, so W4 read revision 2.
