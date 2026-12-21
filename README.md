# Family Records

A browser-based family tree tool for entering family relationships and viewing
them as printable, navigable trees. Built as a single self-contained HTML file —
no server, no install, no accounts. Open it in any modern browser and it runs.

## What it does

- **People** — add family members with names, maiden names, birth/death dates,
  places, a contact field, notes, a profile photo, and extra photo links.
- **Relationships** — parent–child links and partnerships (married, partnered,
  divorced, separated) with an optional year.
- **Tree view** — a tidy, generational layout where couples sit bonded together
  and each child descends from the specific union it belongs to. Handles
  remarriages and children from past unions correctly.
- **Scope controls** — center on anyone and choose what to show:
  - "Descendants of [person]" (the default), ancestors only, or both
  - generation-depth sliders (up and down)
  - follow a single parent line
  - show/hide ex-partners, married-in spouses, living-only, immediate family only
  - click a box to collapse/expand its branch; zoom and pan
- **Person detail view** — click any card for a full profile with photo gallery
  and clickable relationship links.
- **Search** — find anyone by name, place, contact, or notes.
- **How are two people related?** — pick two people; it names the relationship
  (sibling, cousin, "1st cousin once removed," great-grandparent, etc.) and
  shows the nearest shared ancestor.

## How to use it

1. Open `family-tree.html` in a browser (double-click it).
2. Add people on the **People** tab, then connect them on **Relationships**.
3. Switch to **Tree view** to see and navigate the tree.
4. Use **Export file** often — it saves everything to a JSON file. That file is
   your database. **Import file** loads it back.

> The app keeps data in the browser session only. Nothing is saved automatically
> between sessions, so export your work before closing. The exported JSON is the
> source of truth and the file to back up.

## Files

- `family-tree.html` — the entire application.
- `family-records.json` — the current family data (import this into the app).

## Data format

The JSON holds two lists: `people` (each with an `id` and profile fields) and
`rels` (typed links between person ids — `parent`, or `partner-<status>`). The
tree is computed from this graph on demand, which is what lets any person be the
center and any branch be shown on its own.

## Roadmap

- Print / PDF export sized to fit a page
- Multi-user editing so family members can add their own branches
  (this is the reason the project now lives in git: it's the foundation for a
  hosted, shared version)

## Version history

- **v4** — data safety (browser auto-backup, restore on reopen, undo for
  deletes, confirm-before-overwrite on import, unsaved-changes warning on close);
  a gender field driving gendered kinship terms (father/mother, aunt/uncle, etc.);
  inline "add a relative" from a person's detail view; and print / PDF export
  that scales the current tree to fit a chosen paper size and orientation.
- **v3** — richer person records (photos, contact, notes), person detail view,
  search, and the "how are two people related" tool.
- **v2** — the tidy-tree layout engine; correct handling of couples,
  remarriages, and children from past unions; scope controls; zoom/pan.
- **v1** — people, relationships, a basic graph view, and JSON import/export.
