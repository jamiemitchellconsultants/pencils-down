# 05 — Context reporting and refinements (Tasks 19–21)

[← Overview](00-overview.md) · [Ontology](../../ontology.md)

This increment delivers the P2 behaviours that refine the consult: naming config keys it ignores, reporting the `RepoContext` dimensions the repo leaves unset and the values the catalog does not know, retiring entries past their sunset date, and marking a partial fit for a repo that sets a dimension to several values. It delivers B7, B8, B9, B13 and B48, and its tasks respect Q5. It depends on increments 01 to 04. When it is done, every behaviour of the feature is delivered, and the build is ready for the user phase.

### Task 19: ignored keys, unset and unknown context

**Files:**
- Modify: `installer/assets/lifecycle/scripts/feature-catalog.mjs` (`consultSnapshot` and two helpers)
- Modify: `installer/assets/lifecycle/skills/feature-architect/SKILL.md` (`### Consulting` item 6)
- Test: `installer/tests/catalog-cli.test.mjs`, `installer/tests/catalog-skill.test.mjs`

**Interfaces:**

```js
// Consumes: parseConfig's ignoredKeys (Task 1); the fit-unconfirmed mark (Task 14); snapshot.vocabulary.
// Produces: ConsultResult now fills
//   ignoredConfigKeys: string[]                                   (B7)
//   unsetDimensions: [{ dimension, values: vocabulary[dimension] }]  from the fit-unconfirmed marks (B8)
//   unknownContext: [{ dimension, value }]  value null for a dimension the vocabulary lacks, else one row per unknown value (B9)
```

- [ ] **Step 1: Write the failing tests**

Append to `installer/tests/catalog-cli.test.mjs`:

```js
// Task 19: ignored keys, unset and unknown context

test("consult lists ignored config keys", async () => {
  const { json } = await consult(snapshot(), { ...PATH_CONFIG, strengthMap: {} });
  assert.deepEqual(json.ignoredConfigKeys, ["strengthMap"]);
});

test("consult lists unset dimensions with their values", async () => {
  const { json } = await consult(snapshot([entry({ applicability: ["hosting:cloud"] })]));
  assert.deepEqual(json.unsetDimensions, [{ dimension: "hosting", values: ["cloud", "on-premises"] }]);
});

test("consult lists unknown dimensions and values one by one", async () => {
  const { json } = await consult(snapshot(), { ...PATH_CONFIG, context: { "workload-type": ["online", "streaming"], region: "eu" } });
  assert.deepEqual(json.unknownContext, [
    { dimension: "region", value: null },
    { dimension: "workload-type", value: "streaming" },
  ]);
});
```

Append to `installer/tests/catalog-skill.test.mjs`:

```js
// Task 19: ignored keys and context gaps

test("skill reports ignored keys and context gaps", () => {
  has(part("### Consulting"), "If `ignoredConfigKeys` is not empty, name those keys to the user once", "`unsetDimensions`", "`unknownContext`", "Never edit `.pencils-down/catalog.json` yourself");
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `node --test installer/tests/catalog-cli.test.mjs installer/tests/catalog-skill.test.mjs`
Expected: FAIL on the four new tests.

- [ ] **Step 3: Fill the context lists**

Append to `feature-catalog.mjs`, above `consultSnapshot`:

```js
const vocabularyValues = (vocabulary, dimension) =>
  Array.isArray(vocabulary?.[dimension]) ? vocabulary[dimension] : [];

function unsetDimensions(entries, vocabulary) {
  const dimensions = new Set();
  for (const entry of entries) {
    for (const mark of entry.marks ?? []) if (mark.mark === "fit-unconfirmed") mark.dimensions.forEach((d) => dimensions.add(d));
  }
  return [...dimensions].sort().map((dimension) => ({ dimension, values: vocabularyValues(vocabulary, dimension) }));
}

function unknownContext(context, vocabulary) {
  const unknown = [];
  for (const dimension of Object.keys(context).sort()) {
    if (!isObject(vocabulary) || !Object.hasOwn(vocabulary, dimension)) {
      unknown.push({ dimension, value: null });
      continue;
    }
    const known = vocabularyValues(vocabulary, dimension);
    for (const value of context[dimension]) if (!known.includes(value)) unknown.push({ dimension, value });
  }
  return unknown;
}
```

Replace `consultSnapshot` with its final form:

```js
/**
 * Builds the consult result from a snapshot that has passed the check.
 * @param {object} options
 * @param {object} options.snapshot - The parsed snapshot.
 * @param {CatalogConfig} options.config - The parsed config.
 * @param {string[]} [options.ignoredKeys] - Unknown config keys (B7).
 * @param {string} options.today - Today as YYYY-MM-DD.
 * @param {string|null} [options.releaseTag] - The release tag for a GitHub release source.
 * @returns {ConsultResult} Without `snapshotFile`, which the caller adds.
 */
export function consultSnapshot({ snapshot, config, ignoredKeys = [], today, releaseTag = null }) {
  const catalog = {
    name: snapshot.name,
    contractVersion: snapshot.contractVersion,
    revision: snapshot.revision,
    contact: snapshot.contact ?? null,
    source: describeSource(config.source),
    releaseTag,
  };
  const entries = [];
  const proposed = [];
  for (const entry of snapshot.entries) {
    const match = matchEntry(entry, config.context);
    if (!match.applies) continue;
    if ((entry.status ?? "active") === "proposed") proposed.push(summarise(entry, match));
    else if (isActive(entry, today)) entries.push(summarise(entry, match));
  }
  entries.sort(compareEntries);
  proposed.sort(compareEntries);
  return {
    status: entries.length > 0 ? "consulted" : "nothing-applicable",
    catalog,
    entries,
    proposed,
    unsetDimensions: unsetDimensions(entries, snapshot.vocabulary),
    unknownContext: unknownContext(config.context, snapshot.vocabulary),
    ignoredConfigKeys: ignoredKeys,
  };
}
```

- [ ] **Step 4: Add item 6 to the Consulting list**

Append this item to the `### Consulting` list:

```markdown
6. If `ignoredConfigKeys` is not empty, name those keys to the user once. Tell the user about `unsetDimensions` (with the values the catalog offers for each) and `unknownContext`, and list them in the Catalog guidance subsection. Never edit `.pencils-down/catalog.json` yourself.
```

- [ ] **Step 5: Check the Markdown terms**

Run: `git add -A && node scripts/check-ontology-terms.mjs`
Expected: `ontology term check: OK`.

- [ ] **Step 6: Run the tests to verify they pass**

Run: `node --test installer/tests/*.test.mjs`
Expected: PASS, every file, no failures.

- [ ] **Step 7: Commit and push**

```
git add -A
git commit -m "feat(catalog): report config keys and context gaps"
git push
```

### Task 20: sunset dates

**Files:**
- Modify: `installer/assets/lifecycle/scripts/feature-catalog.mjs` (`isActive`)
- Modify: `installer/assets/lifecycle/skills/feature-architect/SKILL.md` (`### Matching entries to needs`)
- Test: `installer/tests/catalog-core.test.mjs`, `installer/tests/catalog-skill.test.mjs`

**Interfaces:**

```js
// Changes: isActive(entry, today) is also false when entry.sunset <= today, comparing "YYYY-MM-DD" text.
//   today comes from io.now() as a UTC date (feature.mjs isoDate, Task 3).
```

- [ ] **Step 1: Write the failing tests**

Append to `installer/tests/catalog-core.test.mjs`:

```js
// Task 20: sunset dates

test("a past sunset is retired", () => {
  assert.equal(isActive(entry({ sunset: "2026-01-31" }), TODAY), false);
});

test("a sunset of today is retired", () => {
  assert.equal(isActive(entry({ sunset: TODAY }), TODAY), false);
});

test("a future sunset stays active", () => {
  assert.equal(isActive(entry({ sunset: "2027-06-30" }), TODAY), true);
});
```

Append to `installer/tests/catalog-skill.test.mjs`:

```js
// Task 20: sunset dates

test("skill shows a future sunset", () => {
  has(part("### Matching entries to needs"), "When an entry has a `sunset` date, tell the user the date");
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `node --test installer/tests/catalog-core.test.mjs installer/tests/catalog-skill.test.mjs`
Expected: FAIL on `a past sunset is retired`, `a sunset of today is retired` and `skill shows a future sunset`.

- [ ] **Step 3: Retire entries past their sunset**

Replace `isActive` and its comment in `feature-catalog.mjs` with:

```js
/**
 * Tells whether an entry guides the architect: active, and not past its sunset date (B12, B13).
 * @param {object} entry
 * @param {string} today - Today's date as YYYY-MM-DD (UTC).
 * @returns {boolean}
 */
export function isActive(entry, today) {
  if ((entry.status ?? "active") !== "active") return false;
  return !(typeof entry.sunset === "string" && entry.sunset <= today);
}
```

- [ ] **Step 4: Tell the user about a sunset**

Append this bullet to the bullet list in `### Matching entries to needs` (after the `fit-unconfirmed` bullet):

```markdown
- When an entry has a `sunset` date, tell the user the date along with the entry.
```

- [ ] **Step 5: Check the Markdown terms**

Run: `git add -A && node scripts/check-ontology-terms.mjs`
Expected: `ontology term check: OK`.

- [ ] **Step 6: Run the tests to verify they pass**

Run: `node --test installer/tests/*.test.mjs`
Expected: PASS, every file, no failures.

- [ ] **Step 7: Commit and push**

```
git add -A
git commit -m "feat(catalog): retire entries past their sunset date"
git push
```

### Task 21: the fit partial mark

**Files:**
- Modify: `installer/assets/lifecycle/scripts/feature-catalog.mjs` (`summarise`)
- Modify: `installer/assets/lifecycle/skills/feature-architect/SKILL.md`
- Test: `installer/tests/catalog-cli.test.mjs`, `installer/tests/catalog-skill.test.mjs`

**Interfaces:**

```js
// Consumes: matchEntry's partial list (Task 1).
// Produces: Summary.marks gains { mark: "fit-partial", dimension, matched: string[] }, one per dimension where the entry
//   matches only some of the repo's values, after any fit-unconfirmed mark.
```

- [ ] **Step 1: Write the failing tests**

Append to `installer/tests/catalog-cli.test.mjs`:

```js
// Task 21: the fit partial mark

test("fit partial names the matched values", async () => {
  const { json } = await consult(snapshot([entry({ applicability: ["workload-type:batch"] })]), {
    ...PATH_CONFIG,
    context: { "workload-type": ["online", "batch"] },
  });
  assert.deepEqual(json.entries[0].marks, [{ mark: "fit-partial", dimension: "workload-type", matched: ["batch"] }]);
});
```

Append to `installer/tests/catalog-skill.test.mjs`:

```js
// Task 21: the fit partial mark

test("skill weighs a partial fit", () => {
  has(part("### Matching entries to needs"), "An entry marked `fit-partial` fits only some of the repo's values");
  has(part("### The Catalog guidance subsection"), '"fit partial"');
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `node --test installer/tests/catalog-cli.test.mjs installer/tests/catalog-skill.test.mjs`
Expected: FAIL on both new tests.

- [ ] **Step 3: Add the mark**

In `summarise`, add this line directly after the `fit-unconfirmed` line:

```js
  for (const { dimension, matched } of match.partial) marks.push({ mark: "fit-partial", dimension, matched });
```

- [ ] **Step 4: Weigh and record it**

In `### Matching entries to needs`, insert this bullet between the `fit-unconfirmed` bullet and the `sunset` bullet:

```markdown
- An entry marked `fit-partial` fits only some of the repo's values for a dimension: weigh it at its full strength against the parts of the repo this feature touches, say which part it fits, and carry the mark into the record.
```

In `### The Catalog guidance subsection`, change `("by summary", "fit unconfirmed")` to `("by summary", "fit unconfirmed", "fit partial")`.

- [ ] **Step 5: Check the Markdown terms**

Run: `git add -A && node scripts/check-ontology-terms.mjs`
Expected: `ontology term check: OK`.

- [ ] **Step 6: Run the tests to verify they pass**

Run: `node --test installer/tests/*.test.mjs`
Expected: PASS, every file, no failures.

- [ ] **Step 7: Commit and push**

```
git add -A
git commit -m "feat(catalog): mark a partial fit"
git push
```
