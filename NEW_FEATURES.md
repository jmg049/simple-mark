# New features (this branch)

Running log of additions made on top of the baseline documented in `FEATURES.md`. Updated as each batch lands.

## Status legend

- [x] Shipped on this branch
- [~] Partially done; remaining work in description
- [ ] Planned

---

## Batch 1 — Session continuity

- [x] **Re-open last session's tabs** — files open in the same order at next launch, with the previously-active tab focused. Toggle via the `restoreSession` setting.
- [x] **Per-file cursor & selection restore** — caret position and selection range are persisted per path and restored when you return to a tab (or relaunch).
- [x] **Per-file scroll position** — editor and reader scrolltops are persisted across launches (previously in-memory only).
- [x] **Per-file view mode** — each file remembers whether it was last in View / Split / Edit. Switching modes for a file updates only that file.
- [x] **Resizable sidebar** — drag the right edge to set the width (180–560 px). Persisted via `sidebarWidth`.
- [x] **Resizable outline** — drag the left edge to set the width (160–560 px). Persisted via `outlineWidth`.
- [x] **Draggable split-pane divider** — the source/preview ratio is draggable (0.15–0.85) and persisted via `splitRatio`.
- [x] **Window size & position persistence** — outerSize and outerPosition saved (debounced) via Tauri window API; restored on launch.
- [x] **Persistent find state** — find query, regex toggle, and last-replace text survive panel close and relaunch. Find panel prefills from the current selection when opened, then selects the prefill so the next keystroke replaces it.
- [x] **Esc returns focus to editor** — closing the find panel now focuses the editor textarea instead of leaving focus dangling on the toolbar.
- [x] **Closed-tab stack** — closing a tab pushes its path onto a 20-deep stack ready for "Reopen Closed Tab" (wired up in batch 4).
- [x] **Pre-unload flush** — beforeunload writes session and tab-state immediately so nothing is lost on a hard quit.

