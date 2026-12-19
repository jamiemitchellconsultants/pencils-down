# The architecture diagram

Read this at step 4 of the architect's work, before writing the Structure section.

## When to draw one

Draw a diagram when the architecture has at least two components, or any connected system: a system outside the one being built that it sends data to or receives data from. Otherwise draw none, and write one line in the Structure section that starts "No diagram, because" and gives the reason.

## What it shows

Show the people who use the system, the main components, the connected systems and the important data flows between them. Name in the caption each component from the Components list that the diagram leaves out, so the reviewer can see what was left out.

## Notation

Write the diagram as a Mermaid flowchart in a fenced code block marked mermaid, so that GitHub draws it in the pull request with no other tool. GitHub does not say which Mermaid version it runs, so use only these parts:

- `flowchart TB` on the first line: top to bottom, because GitHub fits a diagram to the width of the page and a wide one shrinks its labels. Use `flowchart LR` only for a short diagram that stays narrow.
- A person as a rounded box: `id(["label"])`.
- A part of the system as a box: `id["label"]`.
- A data store, or a connected system, as a cylinder: `id[("label")]`.
- A boundary around the parts of one system: `subgraph id["label"]`, closed by a line that holds only `end`.
- A data flow as a one-way arrow with a label: `a -->|"what flows"| b`.
- `<br/>` for a line break inside a label.

Use no C4 diagram types, no title block at the top of the diagram, no icons and no Markdown inside labels. Colour may be added with `classDef` and `class`, but never carries meaning on its own.

## Labels

- Label each element with what it is or does, in the user's terms. Put a technology, if there is one, after it in brackets on its own line, as in `"Booking service<br/>(ASP.NET Core)"`. Never label an element with a technology name alone.
- Label every arrow with what flows along it, such as "booking requests" or "nightly export file". Never label an arrow only "uses", and never leave one unlabelled.

## Title, key and caption

Write these in Markdown around the code block, not inside the diagram:

1. Straight above the block, a bold line that starts with "Diagram:" and names the view, such as **Diagram: how a room is booked**.
2. Straight below the block, a line that starts with **Key:** and says what each shape means.
3. Then a caption in italics: one or two plain sentences on what the reader should take from the diagram, naming any component left out.

## One view

Draw one diagram. Add another view only when the user asks for one. When the diagram holds more than 15 elements (people, parts and connected systems), say so in a line after the caption and offer to split it into views. Keep one view unless the user takes the offer.

## Keeping it current

When the components, connected systems or data flows change, for steering, review feedback or an amendment, draw the diagram again in the same run, so that it always matches the architecture.

## Existing apps and marks

Before drawing, decide whether the repo is an existing app. It is one when it has the architecture of an earlier feature (a `03-architecture.md`, or the Architect section of a lite `feature.md`), or application code: source files other than the ones the Pencils Down kit and init-repo install. These do not count as application code: AGENTS.md, CLAUDE.md, GEMINI.md and the other agents' instruction files, the skill folders (`.claude/skills/`, `.agents/skills/` and `.kiro/skills/`), `scripts/feature*.mjs` and the ontology scripts, the narrative files, `ontology.config.json`, and everything under `.github/`, `.pencils-down/` and `docs/`.

In an existing app:

- Begin every label with one mark and a colon: `New:` for an element the feature adds, `Changed:` for one that exists and the feature changes, and `Unchanged:` for one that exists and the feature leaves as it is.
- Show an unchanged element only where it connects to a new or changed one, or further along a flow that starts at one, such as the mail relay a new reminder email goes on through.
- Explain the three marks in the key.
- When there is no earlier architecture, find the existing parts from the shape of the code only: solution or project files, package manifests, entry points and the infrastructure files. Do not read the code line by line. After the caption, write one line that starts "Existing parts read from the code:" and lists each existing part the diagram shows with where it was found, so the reviewer can correct a mark.

In a new app, labels carry no marks and the key names none.

## Example: a new app

**Diagram: how a room is booked**

```mermaid
flowchart TB
  staff(["Staff member<br/>books a meeting room"])
  subgraph app["Room booking app"]
    pages["Booking pages<br/>(React)"]
    service["Booking service: checks a room is free and records the booking<br/>(ASP.NET Core)"]
    store[("Bookings store<br/>(PostgreSQL)")]
  end
  calendar[("Company calendar<br/>(Microsoft 365)")]
  staff -->|"room, date and time"| pages
  pages -->|"booking requests"| service
  service -->|"bookings"| store
  service -->|"calendar invitations"| calendar
```

**Key:** a rounded box is a person, a box is a part of the app, and a cylinder is a data store or a connected system. Each arrow is one way and says what flows.

*A staff member books a room in the booking pages; the booking service records it and sends an invitation to the company calendar.*

## Example: an existing app

The same app, when a later feature adds reminders the day before a booking:

**Diagram: how a booking reminder is sent**

```mermaid
flowchart TB
  staff(["Unchanged: Staff member<br/>books a meeting room"])
  subgraph app["Room booking app"]
    service["Changed: Booking service: records each booking's reminder time<br/>(ASP.NET Core)"]
    job["New: Reminder job: sends each reminder the day before<br/>(Hangfire)"]
    store[("Changed: Bookings store: holds reminder times<br/>(PostgreSQL)")]
  end
  email[("Unchanged: Company email<br/>(Microsoft 365)")]
  staff -->|"booking requests"| service
  service -->|"bookings with reminder times"| store
  store -->|"reminders due tomorrow"| job
  job -->|"reminder emails"| email
  email -->|"reminders"| staff
```

**Key:** a rounded box is a person, a box is a part of the app, and a cylinder is a data store or a connected system. Each label begins with what this feature does to that part: New (added), Changed (exists and changes) or Unchanged (exists, shown because it connects to a new or changed part or carries on its flow). Each arrow is one way and says what flows.

*The booking service now records when to remind, and a new reminder job emails each reminder the day before. The booking pages are left out: this feature does not touch them.*
