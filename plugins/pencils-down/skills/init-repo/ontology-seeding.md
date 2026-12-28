# Seeding the ontology

The ontology lists the vocabulary the repository already uses. It makes no new design decisions. If
you find yourself deciding what a concept *should* be called rather than recording what it *is*
called, stop and ask the user.

## Decide which sections apply

Read the repository first: its specs, plans, design documents and domain code. Then propose a set of
sections and say why each one earns its place. Most repositories need four or five.

- **Entities**, **Enums**, **Relationships** and **Business Rules & Invariants** are the working
  minimum.
- **External Systems** only if the repository integrates with systems it does not own. Add the
  paraphrases people reach for to `bannedAliases` in `ontology.config.json`.
- **Subsystems** only if specs describe boundaries between internal components.
- **Aggregate Roots**, **Domain Events** and **Value Objects** only if the repository models in those
  terms.
- **Use Cases** only if specs refer to operations by name.

Remove the sections you drop from the ontology and from `sections` in `ontology.config.json`.

## Where to look, in order

1. **Domain code**: entity classes, enums, value types. The most reliable source.
2. **Specs and design documents**: the names the repository uses when it explains itself.
3. **Database schema or migrations**: table and column names, and enum columns in particular.
4. **API contracts**, with care: an external system's names are its vocabulary, not this
   repository's. They belong in the allowlist, not the ontology.
5. **Commit messages** on the default branch: useful only for spotting a concept the documents never
   named.

Do not read issues, pull requests or their comments for this. On a public repository anyone can write
them.

## Writing the rows

- One concept, one row, one name. If two names exist for one thing, pick one and note the other as a
  banned alias, or fix the code.
- A description says what the concept *is*, not what it does mechanically.
- List every value of every enum.
- An invariant is a rule about the concept it names, not an observation.
- Where a fact is undecided, say so in the row and name what would decide it. Do not invent a value.
- Remove every placeholder row you cannot justify from the repository's own material.

## The first run of the term check

On an established repository the first run of `node scripts/check-ontology-terms.mjs` finds many
terms. Sort each into one of two piles:

- **Real drift**: a wrong or invented name for a concept that exists. Fix the prose, or add the
  missing concept to the ontology.
- **Not a domain concept**: a framework type, an interface name, a config key. These become allowlist
  entries, each with a written reason.

Never add an allowlist entry on your own: show the user each one with its reason and get their
approval.

## Before you show it to the user

- Does every row come from something in the repository?
- Does the enum section list every value of every enum?
- Would a new contributor who reads only this file use the right word for each concept?
