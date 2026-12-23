# Our Family Tree

A website for our family — see how everyone is connected, read stories, and
look at old photos.

## 👉 Open it here

**https://elilifton.github.io/family-tree/**

Open that link on a computer, phone, or tablet. There is nothing to install.
When it opens, click the cover to go inside.

---

## How to use it (the short version)

**Look around the tree**
- Click **The Tree** at the top left.
- **Click a person** to move the tree to them.
- **Drag** with your mouse (or finger) to move around.
- **Pinch or use the + / – buttons** to zoom in and out.
- Rest your mouse on a person to see a quick card. Click the small **ⓘ** on a
  person to open their full page.

**Find a person fast**
- On the tree, type a name in the **Search a person** box and click them.
- Or click **People** at the top to see everyone in a list.

**See just one branch**
- Click **Focus** to show one person with only their parents and children.
- Click **Fullscreen** for a big, full-screen view.

**Add photos and stories**
- **Memories** is for photos — add a picture, tick who is in it, add the date.
- **Stories** is for writing things down about people.
- Both show up on each person's page.

**Add or change people**
- Open a person and click **Edit** to change their details.
- To connect people, open a person, click **Edit links**, and use the **+ Link**
  buttons. From there you can connect someone already in the tree *or* create a
  brand-new person.

---

## ⚠️ Very important: saving your work

Your changes are saved automatically **in the browser you're using** — you'll see
a green **“Saved”** dot on the left.

But that copy can be lost if the browser is cleared or you switch computers. So:

- Click **“Save a copy to my computer”** (left side) now and then. This downloads
  a file called `family-records.json`. **That file is your real backup — keep it
  safe.**
- To bring a saved copy back (or open it on another computer), click
  **“Open a saved copy”** and choose that file.

**If you and a relative both make changes:** each person's changes live on their
own device. To combine them, one person saves a copy and sends the file to the
other to open. (A shared online version where everyone edits the same tree is
planned for the future.)

---

## Printing a big tree

Click **Print / PDF** on the tree. You'll get three choices:

- **Fit on one page** — best for a small tree.
- **Tiled across sheets** — splits a big tree over several ordinary pages that
  you trim and tape together into a wall chart. It tells you how many sheets.
- **One big poster** — makes a single large PDF to take to a print shop.

To make a PDF instead of paper, choose **“Save as PDF”** as the printer.

---

## Questions?

Ask Eli.

---
---

## For whoever maintains this (technical)

A browser-based family tree: a small multi-file static web app (`index.html` +
`css/` + `js/`). No build step, no framework.

### Hosting (GitHub Pages)
Repo: `elilifton/family-tree`, served at `https://elilifton.github.io/family-tree/`.
Settings → Pages → Deploy from a branch → `main` / `/ (root)`. The repo must be
public for free Pages. Updates go live ~1 min after each `git push`. A `.nojekyll`
file keeps the `js/` and `css/` folders served as-is.

### Running locally
Modules won't load from `file://`, so serve the folder:
`python3 -m http.server 8000`, then open `http://localhost:8000`.

### Data
- Everything lives in one `DB` object (`people`, `rels`, `memories`, `stories`)
  autosaved to `localStorage` and exported/imported as `family-records.json`.
- The committed `family-records.json` is a neutral fictional demo — the real
  family data is **not** in the repo (public). It's loaded via “Open a saved copy.”
- People: `{id, first, last, maiden, born, died, bplace, dplace, gender,
  lifeUnknown, photo, gallery, notes}`. `died` empty = living; a value (or `'?'`)
  = deceased; `lifeUnknown:true` = status unknown. Any date/place of `'?'` means
  "unknown". Rels: `{id, type, a, b}` where `parent` is a→b (a is the parent) and
  `partner-married/partnered/divorced/separated` are mutual. Siblings are computed
  from shared parents, never stored.

### Files
`util.js` (helpers) · `data.js` (DB, save/load, tabs) · `people.js` (list, edit
form, detail, relationship editing) · `relationships.js` · `memories.js` ·
`stories.js` · `tree.js` (layout + interactive canvas) · `home.js` (home + on
this day) · `shell.js` (cover, identity) · `print.js` · `main.js` (startup).

### Version history
- **v17** — living/deceased/unknown status; dynamic death-vs-residence label;
  Unknown option for dates & places; “Add a new relative” folded into Edit links.
- **v16** — edit relationships from a person's detail tab.
- **v15** — fullscreen hover, open profile from tree, pan clamp, how-to home,
  tiled + poster printing.
- **v13–v14** — person search, fullscreen, visible saving, mobile header, hosting.
- **v10–v12** — Memories, Stories, generation labels, semantic zoom, focus mode.
- **v5–v9** — modular refactor, archival restyle, interactive tree, no-overlap
  layout, horizontal orientation.

### Roadmap
See `ROADMAP.md`. Big next steps: shared multi-user editing (needs a backend),
a map view, and a customizable "canvas extras" layer for the tree's empty space
(stats, a title cartouche, a timeline).
