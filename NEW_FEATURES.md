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

## Batch 2 — Editor typing intelligence

- [x] **Enter continues lists** — `-`, `*`, `+`, and numbered (`1.`, `2.`, …) lists carry their marker (with incrementing numbers) to the next line.
- [x] **Enter continues task lists** — `- [ ]` and `- [x]` items add a new unchecked `- [ ]` on the next line.
- [x] **Enter exits an empty list / task / blockquote** — pressing Enter on an empty marker strips the marker (keeps indent), so a single Enter ends the list.
- [x] **Enter continues blockquotes** — lines starting with `>` keep the `>` prefix on the next line, including nested `> >` levels.
- [x] **Enter preserves leading indent** — plain indented lines (tabs / spaces) keep the same indentation on the next line.
- [x] **Fenced code blocks bypass continuation** — Enter inside ` ``` … ``` ` falls back to plain newline.
- [x] **Triple-backtick at line-start auto-expands** — typing ` ``` ` at the start of a line opens a fenced block with the caret on the body line, ready for content.
- [x] **Auto-pair `{}`, `"`, `'`** — added to the existing autopair set (`[`, `(`, `` ` ``, `*`, `_`, `~`).
- [x] **Smarter quote/brace suppression** — apostrophes inside / next to words no longer auto-pair (so `don't`, `Jack's` type correctly); quotes and braces don't pair when butting straight against a word; `_` inside `snake_case` isn't paired either.
- [x] **Type-through close characters** — typing the same closing char that's already next to the caret skips past it instead of duplicating, now for `)`, `` ` ``, `}`, `]`, `"`, `'`.
- [x] **Backspace deletes the pair** — pressing Backspace between any of the autopaired delimiters removes both.
- [x] **Whitespace-aware wrap commands** — Bold / Italic / Code / Strike (and any `wrapSelection` consumer) now: trim leading/trailing whitespace before wrapping, place the caret between markers on an empty selection, and unwrap when the same command runs over already-wrapped text (inside or just outside the selection).

## Batch 3 — Smart paste

- [x] **Paste URL over selection → link** — pasting a single `https?://…` URL while text is selected wraps it as `[selected](url)`.
- [x] **Paste TSV → markdown table** — Excel / Sheets / Numbers content (tab-separated, ≥ 2 columns, consistent shape) becomes a markdown table on paste. Pipe characters in cell content are escaped.
- [x] **Paste HTML → markdown** — when the clipboard's HTML payload has actual structure (headings, links, lists, emphasis, code, tables, blockquotes, images), it's converted to Markdown before insert. Falls back silently to plain-text paste when conversion adds no value.
- [x] **Conversions covered**: `<h1>`–`<h6>`, `<p>`, `<br>`, `<hr>`, `<strong>`/`<b>`, `<em>`/`<i>`, `<del>`/`<s>`, inline `<code>`, `<pre><code class="language-…">`, `<a href>`, `<img>`, nested `<ul>`/`<ol>`/`<li>`, `<blockquote>`, `<table>` with header row.

