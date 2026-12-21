# Family Records — Roadmap

A working plan for where this project goes next. Organized by what each item
actually requires (frontend-only vs. needs a backend) and a suggested order.
This is a living document — edit it as priorities shift.

---

## The one architectural fork

Almost everything below is **frontend** work (runs in the browser: HTML, CSS,
JavaScript) and can be built on the current app as-is. Only one thing —
**multi-user / shared editing** — requires a **backend** (a server + shared
database). That split drives the whole plan:

- Build the frontend features first. They're self-contained, high-payoff, and
  carry straight over to a hosted version later.
- Do the backend leap once, deliberately, when the single-user tool is rich
  enough to be worth sharing.

Building the frontend features first is **not** wasted work before multi-user —
each one teaches us what the data model needs to hold, which makes the backend
design better when we get there.

---

## Near-term: frontend features (no backend needed)

### 1. Map view  — *recommended next*
Plot where people lived on an interactive map, using the `bplace` / `dplace`
data already stored on every person.
- **Needs:** a JS map library (Leaflet, free/open), plus geocoding (turning
  "Moscow" into coordinates).
- **Effort:** moderate. Would live in `js/map.js`.
- **Why first:** highest payoff for least complexity; the location data already
  exists, so this is "put what we have on a map."
- **Open question:** geocode on the fly (needs internet) vs. store coordinates
  in the data (works offline, but someone has to fill them in).

### 2. 3D family visualization
A 3D view of the tree you can move through, to explore tangled branches that are
hard to read in 2D.
- **Needs:** a JS 3D library (Three.js).
- **Effort:** significant but self-contained. Would live in `js/three-d.js`.
- **Why:** directly solves a real pain — different legs of the family are hard
  to explore in the flat layout.
- **Open question:** what does "a generation" look like in 3D — stacked planes,
  a radial burst, a walkable corridor? Worth sketching before building.

### 3. Photo tagging (solo version)
Tag photos to specific people, and tie photos to places.
- **Needs:** frontend only *while single-user* (uses the existing photo-link
  storage). Becomes a shared feature once multi-user lands.
- **Effort:** moderate.
- **Note:** this is the natural bridge item — it's useful solo now and becomes
  collaborative later without a rewrite.

---

## Smaller improvements (quick wins, frontend)

These are low-effort, high-value polish items worth slotting in between the
bigger features:

- **"Unsaved changes" indicator** in the header, so it's obvious when edits
  haven't been exported to a file yet. (The app keeps a browser backup, but the
  exported JSON is the real save — this makes that status visible.)
- **Export reminder** after meaningful edits without an export.
- **Gender-aware tree labels** elsewhere in the UI (the kinship tool already
  uses gender; the rest of the app could too).
- **Collapse/expand badges** on tree nodes showing where hidden branches are.
- **Reduce remaining line-crossings** in the full ancestors+descendants view
  (the descendants-only view is already clean).
- **Inline editing refinements** — e.g. add a sibling directly, not just
  parent/child/partner.

---

## The big leap: multi-user / collaborative (needs a backend)

Let family members add and edit their own branches, with shared photos. This is
the original vision and the only item that requires leaving the single-file
model.

- **What it needs:** a shared database, user accounts (or invite links), file
  storage for shared photos, and a server to coordinate edits from multiple
  people.
- **Backend options (a real decision to make when we get here):**
  - **Supabase / Firebase** — database + accounts + file storage with little
    backend code. Likely the fastest first route; skips the hardest parts
    (auth, hosting, security plumbing). *Leading candidate.*
  - **Node backend** — one language across the whole project (the frontend is
    already JavaScript). Less context-switching.
  - **Python backend** (FastAPI/Django) — excellent and familiar-adjacent, but
    adds a second language to the project.
- **Hard questions to answer before building:** who can edit whom; how to merge
  two people's contributions; moderation; privacy (this holds real family data).
- **Note:** "HTML vs Python" is a false choice — the frontend stays
  HTML/CSS/JS regardless; Python (if used at all) is only ever the backend.

---

## Suggested order

1. **Map view** — frontend, uses existing data, high payoff.
2. **3D visualization** — frontend, self-contained, solves a named pain.
3. **Photo tagging (solo)** — frontend, bridges to the shared version.
4. **Multi-user + shared photos** — the backend leap; map, tagging, and photos
   all become shared here.

Quick-win polish items can be slotted in anytime between the big pieces.

---

## Housekeeping / technical health

- The app is now modular (`index.html` + `css/` + `js/`), which keeps it
  maintainable as features are added — each new feature is its own file.
- It's version-controlled in git/GitHub, so refactors and experiments are safe
  (branch, try, revert if needed).
- **Consider using GitHub Issues** to track these roadmap items as a backlog,
  and **branches** to build a feature without touching the working version.
- Current data-save model is manual Export/Import plus a browser auto-backup.
  The multi-user backend is what ultimately removes that friction (edits save to
  a shared database automatically).

---

*Last updated: December 2026 (project at v5 — modular refactor complete).*
