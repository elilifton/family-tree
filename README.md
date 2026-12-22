# Family Records

A browser-based family tree tool: enter family relationships and view them as
navigable, printable trees. Now organized as a small multi-file web app (not a
single HTML file), which makes it easier to grow — a map view, a 3D view, and a
future multi-user version each become their own file.

## Running it (local)

Because the app is split into modules loaded as separate files, browsers won't
open it correctly straight from `file://` — you need to serve it over a tiny
local web server (any one of these, run from this folder):

```
python3 -m http.server 8000
```

Then open **http://localhost:8000** in your browser. Stop the server with
Ctrl+C. (Node users can instead run `npx serve` and open the URL it prints.)

> Why a server? Modern browsers block one local file from loading sibling script
> files for security. A local server sidesteps that. When this app is hosted
> online later (the multi-user goal), it's always served, so this is the normal
> way to run it.

## What it does

- **People** — names, dates, places, gender, contact, notes, a profile photo,
  and extra photo links.
- **Relationships** — parent–child and partnerships (married, partnered,
  divorced, separated) with an optional year.
- **Tree view** — tidy generational layout; couples bonded; children descend
  from the correct union, including across remarriages.
- **Scope controls** — center on anyone; descendants / ancestors / both;
  generation-depth sliders; follow one parent line; show/hide ex-partners,
  married-in spouses, living-only, immediate family; collapse/expand; zoom/pan.
- **Person detail** — full profile, photo gallery, clickable relatives, and
  inline "add a relative."
- **Search** — by name, place, contact, or notes.
- **How are two people related?** — names the relationship (with gendered terms)
  and the nearest shared ancestor.
- **Print / PDF** — fit the current tree to a chosen paper size and orientation.
- **Data safety** — auto-backup to the browser, restore on reopen, undo for
  deletes, confirm-before-overwrite on import, unsaved-changes warning on close.
  Export remains the real, portable backup.

## Project structure

```
family-tree/
├── index.html          # the shell; loads the CSS and JS modules in order
├── css/
│   └── styles.css
├── js/
│   ├── util.js          # shared helpers (loaded first)
│   ├── data.js          # data model, data-safety, import/export, tabs
│   ├── people.js        # people list, person form, detail view, add-relative
│   ├── relationships.js # relationship form + list
│   ├── kinship.js       # "how are two people related"
│   ├── print.js         # print / PDF
│   ├── tree.js          # layout engine, rendering, scope, zoom/pan
│   └── main.js          # seed data + startup wiring (loaded last)
├── family-records.json  # the current family data (import this in the app)
└── README.md
```

The modules load as classic scripts sharing one scope, in the order listed in
`index.html` (util → data → features → main). That order matters: later files
call helpers defined in earlier ones.

## Data format

Two lists: `people` (each with an `id` and profile fields) and `rels` (typed
links — `parent`, or `partner-<status>`). The tree is computed from this graph,
which is what lets any person be the center and any branch stand alone.

## Roadmap

- **Map** — plot where people lived (frontend only; uses the place data already
  stored). Would live in `js/map.js`.
- **3D view** — move through the tree in 3D to explore tangled branches
  (frontend only). Would live in `js/three-d.js`.
- **Photo tagging** — photos tagged to people / tied to places.
- **Multi-user** — a shared backend (database + accounts) so family members add
  their own branches. The only piece that needs a server; everything above is
  browser-side.

## Version history

- **v6** — real-website pass: a book cover (frontispiece) that turns open into
  the app on entry; a dark spine-rail navigation with Home / Tree / People /
  Relationships; an "On this day in the family" home view computed from records;
  a configurable family name (cover, rail, page title, favicon); inline favicon
  (no more 404); footer; and account-shell placeholders for the future
  multi-family login. Runs as served modules (open via a local server).
- **v5** — refactored from one HTML file into modular files (this structure).
- **v4** — data safety, gender + gendered kinship, inline add-relative, print/PDF.
- **v3** — richer person records, person detail view, search, kinship tool.
- **v2** — tidy-tree layout engine; remarriage handling; scope controls; zoom/pan.
- **v1** — people, relationships, basic graph view, JSON import/export.
