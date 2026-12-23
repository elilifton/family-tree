# Family Records

A browser-based family tree tool: enter family relationships and view them as
navigable, printable trees. Now organized as a small multi-file web app (not a
single HTML file), which makes it easier to grow — a map view, a 3D view, and a
future multi-user version each become their own file.

## Opening it (hosted)

Once GitHub Pages is turned on for this repo, the app lives at:

**https://elilifton.github.io/family-tree/**

Anyone with that link can open it in a browser — no install, no server. That's
the link to share with family.

### Turning Pages on (one-time, repo owner)

1. Push this repo to GitHub (`git push`).
2. On GitHub: **Settings → Pages**.
3. Under **Build and deployment → Source**, choose **Deploy from a branch**.
4. Set **Branch** to `main` and the folder to `/ (root)`, then **Save**.
5. Wait ~1 minute, then open the URL above. (Updates go live a minute after each
   push.)

## Running it locally (for development)

Because the app is split into modules, browsers won't open it from `file://` —
serve it over a tiny local web server from this folder:

```
python3 -m http.server 8000
```

Then open **http://localhost:8000**. Stop with Ctrl+C.

## For family members — how to use it

- **Open the link**, then click the cover to go in.
- **Find someone**: go to **The Tree** and type a name in the search box, or
  browse the **People** page.
- **Explore**: click a card to re-center the tree on that person; double-click to
  zoom in; drag to pan; use **Focus** to see just one person and their immediate
  family; switch **Top-down / Left-to-right** layout; **Fullscreen** for a big view.
- **Add memories & stories**: the **Memories** page holds photos (tag who's in
  them, add a date); the **Stories** page holds written stories about people.
  Both show up on each person's page and in "On this day."
- **Saving your work**: edits auto-save in your browser (see the "Saved" dot in
  the sidebar). To keep a copy you can't lose, click **Back up to file** — that
  downloads a `family-records.json`. To load that file later (or on another
  device), click **Open a backup file**.

> Note: this is currently a single-person tool — each person's edits live in
> their own browser and are shared by passing the backup file around. A true
> shared multi-user version is the next big step (see Roadmap).

## What it does

- **People** — names, dates, places, gender, contact, notes, a profile photo,
  and extra photo links.
- **Relationships** — parent–child and partnerships (married, partnered,
  divorced, separated) with an optional year.
- **Tree view** — tidy generational layout; couples bonded; children descend
  from the correct union, including across remarriages. Numbered generation
  labels; top-down or left-to-right orientation; photo-forward cards that reveal
  more detail as you zoom in (semantic zoom); hover a card for a quick preview;
  living vs. deceased shown at a glance; fold a branch from its line; **Focus
  mode** to isolate one person and a few generations; **Fullscreen**.
- **Search** — a search box on the tree jumps and zooms straight to a person.
- **Memories** — upload photos, tag the people in them, add a date and
  description. Surfaces on each person's page and on its anniversary.
- **Stories** — write stories about people, optionally tied to a photo. Shown in
  the Stories tab, on each tagged person's page, and behind the linked photo.
- **On this day** — birthdays, anniversaries, deaths and dated memories that fall
  on today.
- **Scope controls** — center on anyone; descendants / ancestors / both;
  generation-depth sliders; follow one parent line; show/hide ex-partners,
  married-in spouses, living-only, immediate family; collapse/expand; zoom/pan.
- **Person detail** — full profile, tagged photos, stories, clickable relatives,
  and inline "add a relative."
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

- **v14** — small-screen header layout; GitHub Pages hosting.
- **v13** — person search, fullscreen tree, visible save-state indicator (V1).
- **v12** — semantic zoom, photo-forward nodes, hover card, living/deceased
  styling, focus mode.
- **v11** — numbered generation labels; photos & stories on each person; Stories.
- **v10** — Memories (photo album) page; tighter left-to-right tree.
- **v9** — no-overlap collision pass; refit on collapse; collapse-from-the-line;
  horizontal orientation toggle.
- **v6–v8** — book-cover shell; archival restyle; interactive near-fullscreen
  tree (Explore/Build, minimap, trace-line, collapse).
- **v5** — refactored from one HTML file into modular files (this structure).
- **v4** — data safety, gender + gendered kinship, inline add-relative, print/PDF.
- **v3** — richer person records, person detail view, search, kinship tool.
- **v2** — tidy-tree layout engine; remarriage handling; scope controls; zoom/pan.
- **v1** — people, relationships, basic graph view, JSON import/export.
