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

## Batch 4 — Tab polish + file tree affordances

### Tabs

- [x] **Middle-click closes a tab** — auxclick on a tab fires `closeTab` (skips pinned tabs).
- [x] **Close tabs to the right** — added to the tab context menu with a count.
- [x] **Close other tabs** — existing item, now shows the count of unpinned siblings.
- [x] **Reopen closed tab** — `Ctrl+Shift+T` (and palette entries) pops the most-recent path off the closed-tab stack and re-opens it.
- [x] **Dirty markers in the folder tree** — files modified in tabs now show a `•` next to their name in the sidebar tree (was only visible in the "Open" section).
- [x] **Polished context-menu chrome** — separator support, hover affordance, viewport clamping when the menu would overflow.

### File tree

- [x] **New file…** — context-menu action; creates an empty file under the targeted folder (or sibling of the clicked file) and opens it.
- [x] **New folder…** — creates a directory under the targeted folder, expands it in the tree.
- [x] **Rename…** — renames a file or folder; open tabs pointing at the old path are updated in place.
- [x] **Duplicate** — copies a file (or recursively a folder) to `<name>-copy.<ext>` with auto-numbered suffix on collisions.
- [x] **Move to trash** — uses the `trash` crate so deletions are recoverable from the OS recycle bin; closes any open tab that lives under the deleted path.
- [x] **Reveal in file manager** — opens the containing folder in the OS shell (xdg-open / open / explorer).
- [x] **Copy absolute path** / **Copy relative path** — clipboard write of the full path or the path relative to the open folder.
- [x] **Collapse all folders** / **Refresh folder** — quick-access shortcuts to the sidebar's tree-state controls.

### Rust commands added

- `create_file(path)`, `create_folder(path)`, `rename_path(old_path, new_path)`, `duplicate_path(path) -> String`, `delete_path(path)` (to-trash), `reveal_in_os(path)`.

## Batch 5 — Status bar + command palette + settings polish

### Status bar

- [x] **Line / column indicator** — `Ln X, Col Y` for the editor caret (updates live on keyup / click).
- [x] **Selected word count** — shown alongside the document word count whenever there's a selection.
- [x] **Current heading path** — breadcrumb-style trail of the ancestor headings up to the caret (e.g. `Section › Subsection`). Clamps to 38vw with ellipsis.
- [x] **Clickable status items** — file-path opens the containing folder in the OS file manager; word-count opens the new document statistics modal; theme name opens the palette prefilled with `theme`.
- [x] **Document statistics modal** — words / characters / chars-no-spaces / paragraphs / sentences / headings / reading-time / code-blocks. Optional **writing-stats mode** excludes frontmatter, code blocks, and reference definitions for academic-style counts.

### Command palette

- [x] **Recent commands rank higher** — palette tracks the last 12 commands you ran. With an empty query they're listed first (MRU); with a query they get a score bonus.
- [x] **Synonym expansion** — `zen` → distraction-free, `toc` → table of contents, `rename` → save as, `pref` / `config` → settings, `wrap` → bold/italic, `trash` → delete/close, `explorer` → sidebar, etc.
- [x] **Shortcuts visible alongside** — already rendered via the `SHORTCUTS` table; preserved.
- [x] **Context-aware availability** — `Save`, `Save As`, `Close tab`, `Reopen closed tab`, and `Reload from disk` render dimmed and non-executable when they wouldn't make sense (no active file, no closed-tab history, etc.).

### Settings

- [x] **Settings search bar** — live filter across every settings row; sections with zero matches collapse out. Inline clear button when the query is non-empty.

## Batch 6 — Preview, outline, navigation

### Preview

- [x] **Heading-anchor scroll sync** — split-mode sync now aligns the *block above the viewport* in both panes instead of fighting with proportional heights. Falls back to proportional only when the document has no headings.
- [x] **Heading copy-link affordance** — every preview heading gets a `#` anchor that copies `path#slug` (or `#slug` for untitled drafts) to the clipboard. Hidden until the heading is hovered.
- [x] **Code block copy buttons** — every fenced code block has a corner button that copies the original (un-highlighted) source. Hidden until hover; flashes ✓ on success.
- [x] **External links open externally** — `http(s)://` and `mailto:` URLs in the preview route through the OS opener instead of navigating the app webview.
- [x] **Local relative links open in editor** — clicking a relative-path link in the preview opens it as a new tab (when resolvable).
- [x] **Preview task checkboxes update source** — toggling a checkbox in the rendered view flips the matching `- [ ]` / `- [x]` line in the buffer.

### Outline

- [x] **Collapsible headings** — each parent heading gets a chevron; collapsed state is per-file (keyed by path).
- [x] **Filter input** — type to filter the heading list; clears via an inline button.
- [x] **Active heading highlight as you scroll** — outline tracks the heading nearest the top of the preview and highlights it on scroll (no focus stolen from the filter input).

### Navigation history

- [x] **Back / forward stack** — `Alt+Left` / `Alt+Right` (and palette entries) move through a 50-deep jump history populated when you click an outline entry, in-document anchor, or wikilink.
- [x] **Reveal current file in sidebar** — palette command that expands all parent folders for the active file and scrolls the sidebar to it.

## Batch 7 — Find polish + save UX

### Find

- [x] **Case-sensitive toggle** — `Aa` button next to regex; state persists across sessions.
- [x] **Whole-word toggle** — `ab|` button; under the hood, wraps the pattern in `\b…\b` (literal mode only — leaves regex queries untouched).
- [x] **Regex toggle persisted** — already added in batch 1; called out here for completeness.
- [x] **Prefill from selection** — already added in batch 1.
- [x] **Esc returns focus to editor** — already added in batch 1.

### Save state & errors

- [x] **Save state pill in the status bar** — shows `Saving…`, `Saved <relative time>`, or red `Save failed` next to the file path. The last-saved timestamp is exposed in the tooltip (absolute clock time).
- [x] **Save-failure classifier** — distinguishes permission, missing path, read-only mount, and disk-full conditions with an actionable explanation.
- [x] **Save-error dialog** — Retry / Save As… / Reveal folder / Copy error / Cancel. Opens automatically on a non-silent save failure, and stays one click away through the red status pill afterwards.

## Batch 8 — External-change 4-way dialog

- [x] **Conflict-aware reload** — when a file changes on disk *and* the buffer is dirty, the editor no longer overwrites either side. Instead it pops a dialog with Reload from disk / Keep editor version / Compare changes / Save editor version as copy…
- [x] **Self-write mute** — saves issued by the editor are tagged so the watcher's own callback doesn't reopen the dialog.
- [x] **Identical content suppressed** — if the on-disk and in-memory contents match (mtime touched but bytes unchanged), nothing surfaces.
- [x] **Inline diff** — Compare changes opens a line-level +/− diff inside the dialog without opening a separate view. Added/removed line counts shown in the header.
- [x] **Esc keeps editor version** — safer default; never silently discards work.
- [x] **Save editor version as copy** — picks a new path (suggested `…-copy.md`), writes the editor buffer there, and re-points the tab so the original file is free to be reloaded later if desired.

## Batch 9 — Resilient rendering

- [x] **Mermaid errors render the source + message** — one bad diagram no longer blanks the block; the failure block shows the parser error, with the original source available behind a `<details>` toggle. Other diagrams in the same document still render.
- [x] **KaTeX errors visible** — `throwOnError: false` was already in place; added a `.katex-error` style so the user can actually see when a math block didn't parse.
- [x] **`<script>` blocks stripped** — raw `<script>` tags (paired or unclosed) are removed from rendered preview to prevent accidental code execution from copy-pasted markdown.
- [x] **`<style>` blocks scoped out** — raw `<style>` is replaced with a foldable `<details>` placeholder so a stray `body { display: none }` can't blank the chrome.

## Batch 10 — Tab overflow + tab search

- [x] **Vertical wheel scrolls tabs horizontally** — mouse-wheel users can now scroll a long tab strip without trackpad gestures.
- [x] **Active tab auto-scrolled into view** — switching tabs scrolls the strip so the active tab is always visible.
- [x] **Quick switcher fix** — the open-files section had a `state.files[id]` lookup bug that left the "open" badge missing; now resolves IDs correctly, surfaces unsaved drafts, and shows a • next to dirty files.
- [x] **Switcher activates correctly for open buffers and drafts** — picking an open file re-uses its tab instead of re-opening it; picking a path-less draft just switches to it.

## Batch 11 — Line endings, encoding, file size + window-bar polish

### File data fidelity (Rust)

- [x] **Detect & preserve LF / CRLF** — `open_file_at` and `pick_and_open` now return the file's line ending; `save_file` writes it back unchanged. Editor buffer holds LF-only; conversion happens at the I/O boundary.
- [x] **Detect & preserve UTF-8 BOM** — if the original file begins with `EF BB BF` the BOM survives a save round-trip.
- [x] **Large-file warning** — files over 20 MB return `LARGE_FILE:<size>`; the JS layer surfaces a confirm dialog and retries with `allowLarge: true` if the user says yes.
- [x] **UTF-8 validation surface** — non-UTF-8 files now fail with a readable message instead of silently using replacement characters.

### Status bar

- [x] **EOL indicator** — `LF` / `CRLF` shown in the status bar; click to toggle the buffer's EOL setting (marks file dirty so the next save persists the choice).
- [x] **BOM indicator** — `UTF-8` becomes `UTF-8 (BOM)` when the source has one; click to toggle.

### Window bar

- [x] **Double-click titlebar to maximise / restore** — the decoration-less window now mirrors the native gesture.
- [x] **Right-click titlebar menu** — Minimize / Maximize-Restore / Close, so users don't have to aim at the tiny corner controls.

## Batch 12 — Recent files polish + onboarding

- [x] **Detect missing recents** — at boot, a `paths_exist` batch check probes every recent entry; missing files are dimmed in the sidebar with a "missing" tag.
- [x] **`Recent: Clear list`** — palette command that empties the recents.
- [x] **`Recent: Remove missing files`** — palette command that prunes only the missing ones, with a toast reporting how many were removed.
- [x] **Group by workspace folder** — when a folder is open, recents inside it appear first; everything else is grouped under an "Other folders" subheader.
- [x] **Richer empty state** — the "no file open" screen now offers `Open file` / `Open folder` / `New document` buttons, shows the platform shortcut chord row, and lists the last five recent files inline (with relative time stamps).

## Batch 13 — Move/rename with link updates + copy-link conveniences

- [x] **Rename offers to update links** — after renaming a file via the tree, every open buffer is scanned for markdown links to the old absolute path and for wikilinks to the old stem; if any are found, a single prompt asks before rewriting them.
- [x] **Same-name relative links handled** — when the link target happens to end with the renamed file's basename inside a longer relative path, only the trailing name is rewritten (so identically-named siblings in other folders aren't clobbered).
- [x] **Copy: Markdown link to current file** — palette command that puts `[stem](path)` on the clipboard.
- [x] **Copy: Wikilink to current file** — palette command that puts `[[stem]]` on the clipboard.
- [x] **Sidebar context menu link copies** — every file row in the tree gains "Copy markdown link" and "Copy wikilink"; the markdown link is relative to the open folder when available.

## Batch 14 — Frontmatter parse + validate + autocomplete

- [x] **Proper frontmatter parser** — replaces the old `Map(line→value)` with an ordered, tolerant parser that handles scalars, quoted strings, inline lists (`tags: [a, b]`), and block lists (`- a\n- b`). Key order is preserved through the render.
- [x] **Frontmatter linting** — missing closing fence, duplicate keys, suspicious key names, non-ISO date values, non-boolean `draft`/`private`, and lines without a colon all surface as severity-tagged lint issues.
- [x] **Key autocomplete** — typing a partial key on a bare line inside the `---` block pops a small dropdown with completions from a curated list (title, tags, date, author, slug, …). Arrow keys / Enter / Tab to accept; Esc to dismiss; click to commit. Inserts `key: ` ready for value entry.
- [x] **Lint diagnostics now have severity** — error / warning / info badges in the lint panel, with coloured indicators. Frontmatter rules emit at the appropriate level so visual noise is dialed to actual risk.

## Batch 15 — Per-context typography + ligatures

- [x] **Editor font size override** — separate slider in Settings → Typography; `0` keeps the existing "follow body size" behaviour.
- [x] **Preview font size override** — same, for the rendered reader pane.
- [x] **Code-block font size override** — single knob for both inline `` `code` `` and fenced blocks; `0` falls back to the CSS default (`0.92em`).
- [x] **Editor line height** — independent of preview / export line height; `0` follows the global body line height.
- [x] **Code ligatures toggle** — switches `font-variant-ligatures: contextual` for code spans, fenced blocks, and the editor textarea.

## Batch 16 — Task list conveniences

- [x] **`Ctrl+Enter` toggles a task** on the current line. Flips `[ ]` ↔ `[x]` on an existing task, promotes a plain bullet to `- [ ]`, or prepends a fresh task if the line has no bullet.
- [x] **`Tasks: Move completed to bottom`** palette command groups every checked-off task under a `## Done` heading at the end of the document, in original order.
- [x] **Task counter in the status bar** — `☑ done / total` pill (turns accented when all tasks are done). Clicking it runs the "move completed" command.

## Batch 17 — Linter polish + new rules

- [x] **More rules** — duplicate headings, heading-level skips (h2 → h4), images missing alt text, undefined reference-link IDs, trailing-spaces-as-hard-break, and table header/separator column mismatches join the existing fence + heading-space + blank-run checks. Frontmatter diagnostics (from batch 14) flow through too.
- [x] **Severity tiers** — every issue now ships with `error` / `warning` / `info`; lint panel rows show coloured severity badges, status-bar indicator shows per-severity counts.
- [x] **Gutter markers** — when the editor's line-numbers gutter is enabled, lined-with-lint lines pick up a coloured dot in the gutter; updates incrementally so it doesn't steal editor focus.

## Batch 18 — Motion, scroll sync, undo

- [x] **`prefers-reduced-motion` respected** — global CSS short-circuits transitions and animations to ~0ms when the OS preference is set; smooth heading-jump scrolls fall back to instant.
- [x] **Scroll-sync pause on active scroll** — wheel and touchstart events on either pane extend the leader-lock to ~700 ms so trackpad momentum scrolling doesn't ping-pong against the sync logic.
- [x] **Undo grouping reviewed** — confirmed programmatic edits (wrap, insert, paste, list continuation) already push exactly one history snapshot per command; typing snapshots are still debounced at 600 ms. No additional change required.

## Batch 19 — Citation conveniences

- [x] **Auto-index `.bib` files in the open folder** — new Rust command `collect_bib_keys` walks the workspace (skipping the usual heavy dirs), parses every `.bib` for `@type{key, title=…, author=…, year=…}` records, and hands back a structured list. Refreshes on folder load and refresh.
- [x] **`@key` autocomplete** — typing `@` followed by word chars in the editor (outside fenced code) opens the existing autocomplete popover with matching citation keys. Shows the key, a short label (`Author — Title`), and the year. Same Arrow / Enter / Tab / Esc keys as frontmatter autocomplete.
- [x] **Citation status pill** — `@ N` in the status bar, with `· M?` appended (and a yellow accent) when M of those keys aren't in any indexed `.bib`.
- [x] **Lint integration** — unknown `@key` references show up as warnings in the lint panel.
- [x] **`Citations: Refresh from .bib`** palette command for re-indexing on demand (also fires automatically on folder refresh).

## Batch 20 — Theme preview + token coverage

- [x] **Theme preview block** — Settings → Appearance now hosts a self-contained sample showing headings, body text, links, bold/italic/code, blockquote, fenced code block (with language label + copy button), table, task list, and a callout — all rendered through the active theme + accent. Selection (`--t-selection`) and search-highlight colour previews live alongside the body text so custom themes can be checked against every surface in one glance.

