# Family Records — Roadmap

A working plan for where this project goes next. Organized by what each item
actually requires (frontend-only vs. needs a backend) and a suggested order.
This is a living document — edit it as priorities shift.

---

## Tree view types — the layout plan (added Dec 2026)

The single most important design realization: **a family is not a tree.** The
layout that works for one shape breaks on another, so the app should offer
*distinct view types*, each with the right layout — not one view with toggles.

Three shapes, three behaviors:
- **Descendants (go down)** — a true tree. Fans out cleanly. *We do this well.*
- **Ancestors (go up)** — doubles every generation (2→4→8→16…). A top-down box
  layout physically can't show this past ~3 generations. Needs its own layout
  (bracket or fan). *This is the real gap — the "too many ancestors" problem.*
- **Whole family** — a general graph with many founding couples and marriages
  linking branches. No single root. Unviewable in full past ~50 people.

**The governing rules (apply to every view):**
1. **Ego-centered always** — start from one chosen person/couple + a direction.
   Never render the entire graph by default.
2. **Depth caps with smart defaults** — ancestors default shallow (~4 gens,
   because of doubling); descendants can go deeper. "All" allowed but warned.
3. **Each person appears once per view** — with cycle detection (married-in
   cousins, data loops) so the walk never loops or double-draws.
4. **A couple is the layout unit** — with correct remarriage handling.
5. **"Too big" guardrail** — if a view would exceed ~200 nodes, warn and offer
   to reduce generations before rendering (protects non-technical users).
6. **One shared graph layer, many renderers** — compute "the set of people +
   relationships for this view" ONCE; each view is just a different way to draw
   that set. This is what makes many views maintainable. **Do this refactor
   first** (split graph-walking from drawing in `tree.js`).

**The view catalog (goal: offer them all, built in waves):**

*Wave 1 — fix the ancestor problem*
- **Pedigree / bracket chart** [FE] — ancestors left→right like a bracket.
  Familiar, readable, reuses box rendering. First ancestor view.
- **Hourglass** [FE] — focus person centered, ancestors up + descendants down.
  Cheap once the bracket exists (= descendant view + bracket, stitched).

*Wave 2 — the wow + the delight*
- **Fan chart (ancestors)** [FE] — ancestors radiate outward in rings. Handles
  many generations compactly (circumference grows outward); the real answer to
  deep ancestry. Different (polar) renderer, so its own wave.
- **Relationship path** [FE] — "how are X and Y related?" highlights the chain.
  No new layout; works on the existing graph. High delight, low cost.

*Wave 3 — later / wildcard*
- **Timeline** [FE] — horizontal time axis, lifespans as bars; who was alive
  when. Different renderer, bigger build, high novelty.
- **Descendant fan** [FE] — cosmetic radial variant of the descendant tree.

*Keep / reframe*
- **Descendant tree** — the strong view; leave as-is.
- **Whole-family** — reframe as a zoomed-out **"map" overview** you zoom into,
  not the primary way to read the tree.

**Sequencing caution:** "add as many views as possible" is the right goal but
build in waves — three excellent views beat six half-finished ones, and each
view is its own layout + interaction code that can break on later changes.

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

## Idea backlog (brainstorm)

A wide net of possible features, grouped by theme. Each is tagged **[FE]**
frontend-only (buildable on the current app) or **[BE]** needs a backend
(comes with or after multi-user). ⭐ marks standouts worth prioritizing.
This is a menu, not a commitment — pull from it as energy and interest allow.

### Exploring & visualizing the tree
- ⭐ **Timeline view** [FE] — a horizontal time axis with everyone's lifespans as
  bars; see who was alive at once, overlapping generations, history alongside.
- ⭐ **Fan chart / radial view** [FE] — classic sunburst of ancestors radiating
  outward; beautiful for printing.
- **"This day in family history"** [FE] — births, deaths, marriages on today's date.
- **Family heatmap over time** [FE] — living members per decade.
- **Migration animation** [FE] — play the family moving across the map over time
  (combines the map + dates).
- **Relationship spotlight** [FE] — pick two people, animate the exact path
  between them lighting up in the tree.
- **Descendant counter** [FE] — "X has N living descendants across M generations."

### Memory, stories & media
- ⭐ **Audio/video memories** [FE solo / BE shared] — attach a recorded story to a
  person (a grandparent telling it in their own voice is what families treasure
  most).
- ⭐ **Story prompts** [FE] — suggested questions to ask relatives ("What was your
  first job?") to draw out history.
- **Document vault** [FE solo / BE shared] — scans of certificates, letters,
  immigration papers attached to a person.
- **Recipe keeper** [FE] — family recipes tied to the person they came from.
- **Single-life timeline** [FE] — per-person mini-timeline of events, jobs, moves.
- **"Then and now" photo pairs** [FE] — same place or pose across generations.

### Data entry & intelligence
- ⭐ **Voice / conversational entry** [FE+] — talk to add people ("my grandmother
  Rose was born in 1940 in Kyiv"); parse into records. (Plays to AI-workflow
  interests.)
- ⭐ **GEDCOM import/export** [FE] — the universal genealogy file format; lets you
  pull real data from Ancestry/MyHeritage and makes the tool interoperable.
  Highest-value "get real data in fast" feature.
- ⭐ **Consistency checks** [FE] — flag impossible dates (born after a parent died,
  etc.); prevents the data rot that kills genealogy projects.
- **Duplicate detection** [FE] — flag when two entries might be the same person.
- **Auto-fill suggestions** [FE] — surname inheritance, estimated generations.
- **OCR for documents** [FE+] — pull names/dates off an uploaded certificate.

### Collaboration & sharing  *(all BE — arrive with multi-user)*
- **Invite links with roles** — view-only vs. edit, scoped per branch.
- **Change history** — a family-wiki audit trail of who added what.
- **Comments & questions on a person** — "does anyone know her maiden name?"
- **Suggested edits / approval queue** — relatives propose, an admin confirms.
- **Private/sensitive flags** — some info visible only to certain people.
- **Notifications** — "your cousin added 3 people this week."

### Engagement & delight
- ⭐ **Family quiz mode** [FE] — "who is this?" from a photo, or "guess the
  relationship." Genuinely fun at reunions.
- **Birthday/anniversary digest** [FE solo / BE shared] — upcoming family dates.
- **Printable keepsakes** [FE] — a formatted family book (PDF), poster-size tree,
  holiday cards from the tree.
- **Living family directory** [FE] — contact sheet of living members (uses the
  contact field).
- **Ancestor name ideas for new babies** [FE] — surface family names from the tree.

### Insight & analysis  *(statistics wheelhouse)*
- ⭐ **Family statistics dashboard** [FE] — average lifespan by generation, most
  common names, geographic spread, family-size trends over time. A natural fit
  for a stats major and genuinely fun to build.
- **Longevity / demographic charts** [FE].
- **Surname origin & distribution** [FE] — where each surname concentrates.
- **Relationship-degree explorer** [FE] — how everyone connects to a chosen root.

### Integrations & reach  *(mostly BE)*
- **DNA-match notes** [FE] — a field for 23andMe/Ancestry match info (storage,
  not analysis).
- **Historical records linking** [FE] — link out to census/archive records.
- **Public read-only family site** [BE] — a shareable website generated from the
  data.
- **Mobile capture** [FE/BE] — snap a photo at a reunion and tag people on the spot.

---

## Parking lot (undecided / needs a sketch first)

Half-formed ideas and open questions to resolve before they become real work:

- **What should the 3D view actually look like?** Stacked generation planes, a
  radial burst, or a walkable corridor? Sketch options before building.
- **Geocoding approach for the map** — on-the-fly (needs internet) vs. stored
  coordinates (offline, but manual entry). Decide once; it's hard to change later.
- **Backend choice** — Supabase/Firebase vs. Node vs. Python. Don't decide until
  the multi-user leap is actually next; revisit then.
- **How much AI to bake in** — conversational entry and OCR are powerful but add
  dependencies and cost. Worth it, or keep the tool self-contained and free?
- **Privacy model for living people** — a family tool holds sensitive data about
  living relatives. What's the default visibility, and who controls it? This
  needs a real answer before any public/shared version ships.
- **Does this stay a personal tool or become a product?** If other families
  might use it, that changes data model, privacy, and backend decisions. No need
  to answer now, but worth holding in mind.
- **GEDCOM round-trip fidelity** — GEDCOM is messy in practice; decide how much
  of it to support vs. a clean subset.

---

*Last updated: December 2026 (project at v17 — hosted; search, memories, stories,
semantic zoom, relationship editing, life-status/unknown fields all shipped. Next
design focus: the tree view-types plan at the top of this file).*
