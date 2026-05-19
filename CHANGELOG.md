# Changelog

All notable changes to this project will be documented in this file.

## [Unreleased]

### Changed

- Typography: font stacks now pick up Inter, Source Sans 3, Noto Sans, Ubuntu, Cantarell, JetBrains Mono, Fira Code, Cascadia Code, and many more locally-installed fonts automatically — no web-font request needed if they are already on the system; `--font-display` is now a distinct geometric/rounded sans stack (DM Sans, Outfit, Nunito) rather than a copy of the body stack
- Themes: error, success, and warning colours in diff stats, lint severity badges, KaTeX error blocks, Mermaid failures, and LLM danger/error states now adapt to each theme via semantic tokens instead of hardcoded hex values

### Fixed

- Themes: `--t-fg-3` now passes WCAG AA contrast in all themes (Paper, Mist, Charcoal, Ink were failing at 2.5–3.0:1; all now ≥ 4.5:1); Nocturne improved from borderline 3.2:1 to 5.0:1
- Themes: P2P share UI focus rings and status borders are now visible — `--t-accent-mid` was referenced but never defined, rendering those borders invisible in every theme
- Themes: code blocks in Sepia and Mist now use the correct warm/green text colour instead of inheriting the cool ink-800 fallback
- Themes: Ink theme modal and tab shadows are now visible — pure-black surfaces need faint light-direction shadows; the default rgba(0,0,0,0.07) shadow was invisible on #000

- Review: accept/reject buttons in the annotations panel now apply changes immediately in all modes — they previously did nothing in Review mode (no textarea) and gave no visible feedback in Edit mode; changes now take effect with a synchronous re-render across all modes
- Review: `{>>comment<<}` tokens now show a small amber ▾ marker so they are visible and hoverable; previously the comment anchor was a zero-width invisible element

- Spell check setting now takes effect immediately and custom dictionary words (set in Settings → Behaviour) are written to the Enchant personal dictionary so the OS-level checker respects them; spell check is off by default until enabled
- Settings panel sections are now collapsible; Appearance, Layout, and Behaviour are open by default, all others closed to reduce scroll length
- File watcher no longer shows stale content after an external write — a 100 ms settle delay is applied before re-reading
- Outline navigation from headings now scrolls the editor textarea when no preview pane is visible
- Tab right-click menu now includes a Copy path entry for saved files
- `Ctrl`/`Cmd`+`.` opens the command palette (was previously unbound); emoji picker shortcut removed
- Snippet and command placeholders support `${input}` and `${input:label}` to prompt the user at run time; insertions are now undoable via `execCommand`
- AI toolbar button is removed from the DOM entirely in non-LLM builds

- Tab switching: clicking a document tab now works — the LLM subsystem had declared a duplicate `setActive` function that silently overrode the tab switcher, making all tab clicks a no-op
- AI: small models no longer run indefinitely — `max_tokens` (capped at 2048, scaled to selection length) is now sent to both the OpenAI-compatible and local mistral.rs backends; temperature is set to 0.3 for deterministic editing output. The `enrich_html` skill prompt is rewritten with an explicit element allowlist and a hard stop-after-closing-tag instruction, fixing the list-tag runaway seen on sub-7B models

### Added

- Commands: "Edit: Remove all emojis" strips every emoji from the document (including flags, skin-tone variants, and compound ZWJ sequences); "Edit: Convert to ASCII only" replaces smart quotes, dashes, ligatures, arrows, and accented characters with ASCII equivalents then drops any remaining non-ASCII code points — both are undo-safe and report when there is nothing to change

- Editor: typing an opening bracket/quote/tick with text selected now surrounds the selection (`(`, `"`, `'`, `` ` ``, `$` for inline math); `Ctrl+B` bold-wraps the selection in `**`; sidebar toggle moved to `Ctrl+Shift+B`
- Lint panel: per-issue fix buttons and a "Fix all" action for auto-fixable rules (heading missing space, trailing spaces)

#### Review mode and export

- Review mode (Ctrl+5 or toolbar button): dedicated full-screen markup preview that forces markup view and opens the annotations panel automatically — the go-to mode while actively working through tracked changes
- "Export: Clean copy" palette command saves a new file with all tracked changes accepted; "Export: Review copy" saves the file as-is with CriticMarkup tokens preserved for handoff to other tools

#### Snapshot comparison (diff)

- "Compare to snapshot" palette command diffs the active document against any saved snapshot using a Myers diff engine (word-level by default) and opens the result as a new tab with all differences rendered as CriticMarkup tokens — ready to accept, reject, or annotate

#### CriticMarkup annotations panel

- Annotations side panel lists every tracked change and comment in the active document; each item shows its type (insert/delete/substitute/comment/highlight) with accept/reject buttons for individual resolution. Panel width is draggable and persisted
- Hovering any tracked change in the preview injects inline accept/reject buttons directly on the element; clicking either resolves just that token in the source without touching the rest of the document
- Panel toggled via toolbar bookmark button (hidden when no CriticMarkup tokens present), Ctrl+Shift+A, or Settings → Review

#### CriticMarkup review annotations

- CriticMarkup token rendering in the preview: insertions (`{++…++}`) underlined green, deletions (`{--…--}`) struck red, substitutions (`{~~old~>new~~}`), highlights (`{==…==}`), and inline comments (`{>>…<<}`) with a dotted amber underline and hover tooltip
- "Clean view" mode strips all annotation tokens so the accepted-state prose renders without markup; toggle with the file-diff toolbar button or Ctrl+Shift+M
- Toolbar button is hidden when the active document contains no CriticMarkup tokens, so it never clutters a plain document
- Source-editor overlay highlights all five token types in matching colours so they remain readable while editing raw markup
- Accept all / Reject all palette commands apply the whole set of tracked changes in one step, writing the result back to the document
- Insert comment token shortcut (Ctrl+Shift+/) wraps the cursor position in `{>>@name: <<}` using the reviewer name from Settings → Review
- Compare to snapshot palette command diffs the active document against a chosen snapshot and opens the CriticMarkup diff in a new tab (requires Phase 3 Rust diff engine)
- Settings → Review: reviewer name field and "default to markup view" toggle

#### Prose checker (non-AI)

- Spell-check via vendored nspell + en-GB hunspell dictionary; pure-JS, no sidecar, no network at runtime. Words flagged with browser-native-style red wavy underlines in a sibling overlay layer next to the find-highlight layer.
- Four hand-rolled rule passes: repeated words ("the the"), indefinite article ("a apple" / "an cat"), banned-word list, multiple consecutive spaces. Amber wavy underline for warnings, blue dotted for info-tier hits. All deterministic, no LLM.
- Right-click on any flagged word (or place the caret on it and press <kbd>Alt</kbd>+<kbd>Enter</kbd>) for a popover with suggestions, click to accept; for spell hits, "Add to terminology" appends the word to the document's frontmatter and clears the underline immediately.
- Per-document terminology via YAML frontmatter: `terminology-vocab: word1, word2` (bypass spell-check) and `terminology-banned: weak, very` (flag at info-tier). Project-level and global cascade are planned follow-ups.
- Settings → Prose checker: master toggle plus per-rule switches (spelling, repeated words, indefinite articles, banned words, whitespace). Defaults to on; turning off the master switch clears the overlay instantly.
- Engine in `src/prose.js` (ES module loaded after `app.js`); zero impact on default builds (no new Rust deps, no sidecar process); ~580 KB of vendored assets (10 KB nspell + 550 KB hunspell dictionary + ~20 KB CSS/JS).

#### AI / LLM (opt-in via cargo `--features llm`)

- LLM: prompt composition moved to the frontend skill registry — each skill now supplies its own system and user prompts; the hardcoded backend dispatch table is removed, giving skills full autonomy over their instructions
- LLM: loading-state indicator added to the action panel with a pulsing animation while a model downloads or initialises

- **Provider abstraction**: AI now supports three provider kinds out of the box — built-in curated GGUFs (mistral.rs), user-added custom GGUFs (any HuggingFace repo + filename mistral.rs can load), and any OpenAI-compatible HTTP endpoint (Ollama, llama-server, vLLM, hosted APIs). The HTTP provider is always compiled in, so users without local ML deps can still reach a remote model.
- **Dedicated AI settings panel** with its own sparkles button in the toolbar — separate from the main settings panel. Houses the enable toggle, active-model dropdown, curated model list, user providers (with edit/remove), and an inline "Add provider" form with type-aware fields.
- **Test connection** button on remote providers does a `GET /v1/models` and auto-fills the model list with what the endpoint advertises (Ollama, vLLM, etc).
- **Reasoning visibility**: the action panel has a collapsible "Reasoning" section that fills with chain-of-thought tokens from reasoning models. Frontend recognises both the `reasoning_content` field (DeepSeek R1 / Qwen R1 / Ollama) and the `thinking` field (Anthropic-style) in OpenAI-compatible SSE chunks.
- Curated built-in models: SmolLM2-1.7B-Instruct (HF, FR), SmolLM2-360M-Instruct, Ministral-3B-Instruct (Mistral AI, FR), Mistral-7B-Instruct-v0.3 (Mistral AI, FR), Gemma 4 E4B Instruct (Google, US).
- Three palette actions on a non-empty editor selection: "AI: Enrich selection with HTML/CSS", "AI: Grammar pass on selection", "AI: Consistency pass on selection". Plus a discoverability entry: "AI: Open AI settings" (and when AI is disabled, the only AI palette entry routes the user there).
- Action panel slides in from the right when an action is invoked: live token streaming, in/out token counts, tok/s readout, Accept / Reject controls, and a Refine input that re-runs the action as a multi-turn chat with the prior assistant response preserved as context.
- Accept replaces the selected range in the source through the existing undo system (Ctrl+Z reverts cleanly). Reject and the panel close button cancel the in-flight generation (`llm_cancel` Tauri command aborts the spawned task; partial output shown as `[cancelled]`).
- Status-bar device chip shows `cpu` / `cuda` / `metal` (or `ai off`) and is clickable — opens the AI settings panel.
- Opt-in runtime toggle. Off by default — no model loads and no entry points appear until the user explicitly enables it. Honours the "responsive only, never predictive" stance: there is no ghost-text completion anywhere; the model only ever responds to an explicit user-invoked action.
- Full observability: every step (`loading`, `request`, each `token` with `content`/`reasoning` kind, `done` with tok/s, `cancelled`, `error`) is emitted to the `llm://stream` Tauri channel and appended to `<app_log_dir>/llm.log` as JSONL for after-the-fact inspection.
- Cargo features `llm`, `llm-cuda`, `llm-metal` keep the heavy ML dependencies opt-in so contributors who don't want them still build the editor in under 10 seconds. HTTP provider is always available.

- Find & Replace: all matches are highlighted in the editor with a colour overlay (yellow for matches, orange for the active one); the replace box accepts real newlines (press Enter) for multi-line substitutions; the find box accepts a literal newline via Ctrl+Enter; regex mode gains an accent border, a red border on invalid patterns, and an inline cheat-sheet of common syntax
- Formatting bar in edit and split modes: buttons for bold, italic, strikethrough, inline code, H1–H3, link, and table insertion; Ctrl+I shortcut added for italic
- Table keyboard navigation: Tab moves between cells, Shift+Tab moves back, and Tab from the last cell or Enter on a data row appends a new row
- Format bar H1–H3 buttons highlight automatically when the cursor is on a heading line
- Format bar gains bullet list, numbered list, blockquote, code block, and horizontal rule buttons; list/quote buttons highlight based on cursor position
- Status bar now shows character count alongside word count
- Print / Export PDF command (command palette) switches to view mode and opens the system print dialog; chrome is hidden and the reader expands to full width in print output
- Table: "Format: Align table columns" command (command palette) normalises column widths and separator rows
- Bullet and numbered lists auto-continue on Enter; Enter on an empty item exits the list; ordered list numbers increment automatically
- Spell check toggle in Settings → Behaviour and command palette; defaults to off, takes effect instantly without reopening the file
- Export: Save as HTML (command palette) renders the active document with the current theme and fonts into a self-contained `.html` file; spell-check underlines now work on Linux after enabling the WebKitGTK spell-checking context
- Writing word goal: set a target word count in Settings → Behaviour or via the command palette; the status bar shows a progress bar that turns amber at 80 % and green on completion
- Table toolbar: when the cursor is inside a table the format bar gains contextual +R/−R (add/remove row), +C/−C (add/remove column), and ←/↔/→ column-alignment buttons that reflect and update the current column's separator
- Document statistics popup: click the word count in the status bar or use "View: Document statistics" to see words, characters, sentences, paragraphs, unique words, reading time, and Flesch Reading Ease score
- Editor line shortcuts: Tab/Shift+Tab indents/outdents list items; Ctrl+D duplicates the current line; Alt+Up/Down moves a line up or down; "Edit: Copy document as rich text" copies rendered HTML to the clipboard
- Reader pane shows an estimated reading time above the document content
- Markdown extensions: `==highlight==` renders as `<mark>`, `^text^` as superscript, `~text~` as subscript; image sizing with `![alt](url "=300x")`
- Task list checkboxes in reader/preview are now interactive — clicking toggles the source
- Split pane divider is draggable to resize; ratio persists across sessions (Ctrl+2)
- Daily note command (Ctrl+Shift+D) opens or creates today's `YYYY-MM-DD.md` in the open folder
- Sort selected lines alphabetically via command palette ("Edit: Sort selected lines")
- Tab key inserts 2 spaces on non-list/table lines; Shift+Tab outdents; Enter preserves leading indentation
- Tabs can be dragged to reorder
- File rename: right-click any saved tab and choose "Rename file…" to rename it on disk; the tab, title bar, and recents list update immediately
- Word wrap toggle: new setting in Settings → Behaviour and command palette; disabling shows each source line as a single unwrapped row
- Insert: Table of Contents command generates an indented link list from all headings in the document
- Named snapshots: "Snapshot: Save named snapshot…" and "Snapshot: Restore snapshot…" let you checkpoint and roll back a document (up to 20 per file, persisted locally)
- Snippet expansion: define trigger words in Settings → Snippets; typing a trigger word then Space replaces it with the configured expansion (supports `${date}`, `${time}`, `${file.name}`, `${selection}`)
- Outline section folding: headings that have sub-headings show a ▾/▸ toggle; clicking collapses or expands that branch
- Auto-save timestamp: the status bar shows "saved Xs ago" after each successful save and refreshes every 20 seconds
- Drag image from file sidebar into editor textarea to insert a Markdown image reference
- Edit: Renumber ordered list re-sequences the numbered list at the cursor from 1, 2, 3 …
- Session restore: open tabs and active file are remembered across launches; files that were open when the app closed reopen automatically on next start
- Welcome guide bundled as a markdown file that doubles as a worked example of the renderer; opens from the command palette via "Help: Open Welcome guide", exports a vanilla CommonMark copy via "Export: Save as portable markdown", and the app's first launch starts with side panels closed

#### Session & layout

- Session continuity: open tabs, the active tab, per-file view mode, cursor, selection, scroll position, sidebar / outline widths, split-pane ratio, window size + position, and the find query all restore on relaunch
- Sidebar, outline, and split-pane divider are drag-resizable; widths persist
- Window titlebar double-click maximises / restores; right-click opens a Minimize / Maximize / Close menu

#### Tabs

- Middle-click closes a tab (skipping pinned)
- Tab context menu: Pin / Close / Close others / Close to the right / Reopen closed (with counts)
- Tab strip scrolls horizontally on vertical mouse wheel; active tab auto-scrolled into view
- `Ctrl+Shift+T` reopens the most recently closed tab

#### File tree

- Right-click context menu: New file…, New folder…, Rename…, Duplicate, Move to trash (recoverable), Reveal in file manager, Copy absolute / relative path, Copy markdown link, Copy wikilink, Collapse all folders, Refresh folder
- Rename offers to update markdown links and wikilinks across open buffers that point at the renamed file
- Dirty markers (`•`) now also surface on file rows in the folder tree

#### Recents

- Missing recents dimmed with a "missing" tag (boot-time `paths_exist` probe)
- `Recent: Clear list` and `Recent: Remove missing files` palette commands
- Recents grouped: workspace-folder files first, then "Other folders"

#### Editor typing

- Enter continues bullet, numbered, task, and blockquote lines; exits on an empty marker
- Auto-pair gains `{}`, `"`, `'`, with smart suppression for `don't`-style apostrophes and `snake_case` underscores
- Type-through close characters for `)`, `]`, `}`, `` ` ``, `"`, `'`; Backspace deletes the pair
- Triple-backtick at line start auto-expands to a fenced code block
- Bold / Italic / Code / Strike wrap commands toggle (unwrap on re-fire) and trim surrounding whitespace
- `Ctrl+Enter` toggles a task on the current line (or promotes a plain bullet to a task)

#### Smart paste

- URL over a selection becomes a markdown link `[selection](url)`
- Tab-separated clipboard content (Excel, Sheets) becomes a markdown table
- Browser / Word HTML is converted to markdown via DOMParser (headings, lists, links, code, tables, blockquotes, images)

#### Find panel

- Case-sensitive (`Aa`) and whole-word (`ab|`) toggles next to regex; all three persist across sessions
- Find query persists across sessions; reopening the panel prefills from the current selection
- Esc closes the panel and returns focus to the editor

#### Status bar

- Live `Ln / Col` and selected-word count
- Heading-path breadcrumb of the caret position
- Save-state pill: `Saving…` / `Saved <ago>` / red `Save failed` (clickable to reopen the error dialog)
- `LF` / `CRLF` and `UTF-8` / `UTF-8 (BOM)` chips — click to toggle (and preserved through saves)
- Task counter (`☑ done / total`); clicking moves completed tasks to a `## Done` section
- Citation counter (`@ N`); unknown keys flagged with `· M?`
- Word-count opens a document statistics modal (chars / paragraphs / sentences / headings / reading time / code blocks, with an optional writing-stats mode that excludes frontmatter, code, and references)
- Lint indicator breaks counts down by severity (error / warning / info)

#### Save UX

- Save errors classified (permission / missing / read-only / disk-full) with a dialog offering Retry / Save As… / Reveal folder / Copy error
- Watcher self-write mute so saves don't trigger the external-change handler
- Large file (> 20 MB) prompts before opening
- LF / CRLF and UTF-8 BOM are detected on open and preserved on every save (Rust `read_opened_file` + `save_file`)

#### External-change handling

- 4-way conflict dialog: Reload from disk / Keep editor version / Compare changes (inline LCS diff) / Save editor version as copy…
- Esc keeps the editor version — work is never silently overwritten
- Byte-identical "changes" are suppressed

#### Preview

- Heading-anchor scroll sync in split mode (replaces proportional sync)
- Code blocks gain a hover copy button; headings gain a hover `#` copy-link affordance
- External links (`http(s):`, `mailto:`) route through the OS opener; relative file paths open as editor tabs
- Task checkboxes in the preview flip the matching source line
- Mermaid rendering is per-diagram and resilient: one failing diagram doesn't blank the others, and failures show the parser error with the source behind a `<details>` toggle
- KaTeX errors are visibly styled
- `<script>` tags stripped from rendered preview; `<style>` blocks scoped into a foldable placeholder so a stray rule can't blank the chrome

#### Outline + navigation

- Per-file collapsible parent headings
- Filter input
- Active heading highlights as you scroll
- `Alt+Left` / `Alt+Right` walk a jump history populated by outline / wikilink / anchor clicks
- `File: Reveal current in sidebar` palette command expands ancestors and scrolls the sidebar

#### Command palette

- Recent commands ranked higher (MRU)
- Synonym expansion (`zen` → distraction-free, `toc` → table of contents, `rename` → save as, etc.)
- Context-aware availability — commands that can't run are visibly dimmed
- Settings panel gains a live search filter

#### Frontmatter

- Ordered tolerant parser (scalars, quoted strings, inline + block lists); key order preserved through render
- Lint rules for missing close fence, duplicate keys, non-ISO dates, non-boolean `draft`
- Autocomplete dropdown for common keys (title, tags, date, slug, author, draft, …)

#### Citations

- `.bib` files in the open folder are auto-indexed (Rust `collect_bib_keys` parses `@type{key, …}` records)
- `@key` autocomplete with `Author — Title · Year` annotation
- Lint warnings for unknown citation keys
- `Citations: Refresh from .bib` palette command (also fires on folder refresh)

#### Linter

- Severity tiers (error / warning / info) with coloured badges in the panel
- Gutter dots when line numbers are visible
- New rules: duplicate headings, heading-level skips, image alt missing, undefined reference links, trailing-spaces hard breaks, table column mismatches

#### Typography

- Per-context font sizes (editor / preview / code), independent editor line height, code-ligatures toggle (`font-variant-ligatures: contextual`)
- Live theme preview in Settings → Appearance showing every surface affected by the active theme + accent

#### Accessibility

- `prefers-reduced-motion` clamps transitions and disables smooth scroll
- Scroll-sync extends its pause window on active wheel / touch input
- All interactive elements (toolbar buttons, format bar, mode toggle, links) now show a visible focus ring on keyboard navigation via a global `:focus-visible` rule; inputs with border-based focus indicators use box-shadow instead to avoid double-ring; bare dialog inputs (settings search, command palette, switcher) that previously had no indicator at all are restored
- Screen readers now correctly identify the editing area — the editor textarea and lens textbox are both labelled "Document editor" via `aria-label`
- Toolbar and formatting bar now expose correct `role="toolbar"` and `aria-label` so screen readers can identify and navigate them; icon-only buttons gain explicit `aria-label` attributes for reliable announcement
- Toggle buttons (View/Split/Edit/Lens modes, sidebar, outline, find panel, match-case, whole-word, regex) now carry `aria-pressed` that updates dynamically, so screen readers announce whether each toggle is on or off
- Settings and Share panels are now proper dialogs (`role=dialog`, `aria-modal`): keyboard focus is trapped inside while open, moves to the first control on open, and returns to the triggering button on close
- All settings form controls (theme, fonts, word goal, custom commands, etc.) are now properly labelled so screen readers announce what each field is for
- Status bar interactive items (file path, line endings, encoding, word count, task counter, theme, save-failed) are now `<button>` elements, making them keyboard-navigable and screen-reader-announced
- Screen readers now announce find result counts as you type, and hear "Saved" or "Save failed" after each save operation via `aria-live` regions
- Muted text colour (`--ink-400`) darkened to achieve 4.7:1 contrast on light backgrounds, meeting WCAG 1.4.3 AA for normal-size text
- Theme now follows the OS dark/light preference automatically on first launch and whenever the OS setting changes; manually picking a theme from Settings or the palette locks in that choice
- Formatting toolbar is now keyboard-accessible: press Alt+F to move focus to it, then use Tab/arrow keys to choose a format, and Escape to return to the editor
- Keyboard users can now leave the editor with Tab: press Escape to arm pass-through mode, then Tab moves focus out; any other key resumes normal indent-insert behaviour

### Changed

- Syntax highlight overlay is now incremental: only lines from the edit point to end are re-processed per keystroke; lines above the cursor reuse cached output; KaTeX equations are memoised so unchanged math is not re-rendered each cycle; preview updates diff only the changed top-level nodes instead of replacing the whole DOM
- Preview re-render delay now scales with document length (150 ms for short docs, up to 500 ms for long ones) so the parser is never queued faster than it can complete
- Mermaid diagram library (3.2 MB) is now loaded on demand the first time a diagram block appears, cutting startup JS payload for users who don't write diagrams
- Editor syntax-highlight overlay and split-pane divider are composited on their own GPU layers, reducing repaint cost during typing and pane resizing
- Editor syntax-highlight overlay no longer causes a forced browser layout on every keystroke; typing feels smoother on long documents
- Welcome doc (`src-tauri/Welcome.md`) gains a "What's new in this build" section grouping the additions above by where the user will discover them
- `FEATURES.md` adds a parallel "New on this branch" index

### Fixed

- Editor no longer fires spurious preview re-renders during CJK/Korean/Arabic IME composition; intermediate keystrokes are suppressed until the character is committed
- Ctrl+B now bolds the selection (was incorrectly bound to Toggle Sidebar); sidebar moves to Ctrl+Shift+B. Bold tooltip updated to show the shortcut, matching Italic (Ctrl+I)
- Settings: "Spell check" renamed to "Browser spell check" to distinguish it from the prose checker's Spelling rule — both systems now have tooltips explaining they are independent; toggling one no longer appears to break the other
- Closing the window with unsaved new-file drafts now shows a confirmation dialog that explains the draft is auto-saved locally and will be restored on next launch
- Error messages from file operations (open, export, font loading, sidebar rename/delete) are now shown as non-blocking toasts instead of freezing native alert dialogs
- Preview and reader now display images referenced with relative paths; previously the Tauri webview resolved them against the app origin and they rendered as broken
- Format bar no longer appears on the welcome screen when no file is open
- Layout no longer shows a large blank gap above the reader in view mode (app grid row mismatch)
- App failed to load (blank window) due to raw backticks in the code block button label breaking the HTML template literal
- Print output rendered with dark theme backgrounds; all CSS theme tokens are now overridden to neutral light values in @media print
- Ctrl+P now triggers Print / Export PDF; Ctrl+Shift+P opens the command palette
- Find & Replace: searching in edit/split mode no longer steals focus from the search input on every keystroke (caused typed characters to land in the editor instead of the query, and locked up tab switching in WebKitGTK)
- Find & Replace: regex patterns with capture groups (e.g. `(\w+)-(\w+)`) now highlight correctly in view mode; the previous `String.replace` callback misread the match offset when groups were present
- Editor: line-number gutter now stays aligned on wrapped lines — each gutter row mirrors the textarea's actual line text (rendered transparent) so CSS wrapping is identical; numbers are supplied by CSS counters
- Quick file switcher: `state.files[id]` lookup bug meant the "open" badge never showed; now resolves IDs correctly, surfaces unsaved drafts, and routes Enter through a helper that re-uses existing tabs

## 0.3.0

### Added

- Global folder search (`Ctrl+Shift+G`): searches all markdown files in the open folder; results are grouped by file with highlighted matches and a case-sensitive toggle; clicking any row opens the file and jumps to that line
- Vim mode (opt-in via Settings or command palette): modal Normal / Insert / Visual editing in the editor textarea, covering movement (`hjkl`, `w`/`b`, `0`/`$`, `gg`/`G`), operators (`d`/`c`/`y` with motions, `dd`/`yy`/`cc`), insertion (`i`/`I`/`a`/`A`/`o`/`O`), unnamed register, visual selection, and count prefixes; active mode shown in the status bar
- Wikilinks: `[[Note Name]]` and `[[Note Name|Label]]` syntax renders as clickable links in preview; clicking opens the target file from the active folder, with a toast if the file is not found; the outline panel shows a Backlinks section listing open files that reference the current document
- Lint panel (`Ctrl+Shift+L`): on-demand markdown linter surfaces unclosed code fences, headings missing a space after `#`, more than two consecutive blank lines, and duplicate heading text; clicking any row jumps to that line in the editor
- Writing session timer in the status bar: tracks active editing time per session; resets after 5 minutes of inactivity or when switching files
- Callout/admonition blocks: `> [!NOTE]`, `> [!TIP]`, `> [!WARNING]`, `> [!CAUTION]`, `> [!IMPORTANT]` render as styled cards with colour-coded borders and emoji headers
- Footnote rendering: `[^id]` inline references and `[^id]: text` definitions are numbered on first use and appended as a linked footnotes section
- Frontmatter card: YAML `---` blocks at the start of a document are parsed and rendered as a metadata card above the document body instead of raw text
- Pinned tabs: right-click any tab to pin it; pinned tabs sort to the front, show a pin icon, cannot be closed until unpinned, and their paths persist across sessions
- Custom titlebar with traffic-light window controls, replacing the native window frame
- Focus mode (`Ctrl+Shift+F`): dims content above and below the current line so only the paragraph you're writing stays fully visible; tracks the cursor in real time
- Ko-fi and GitHub Sponsors buttons in the settings panel for supporting the project; links open in the system browser via the Tauri opener plugin
- Auto-pair delimiters: typing `[`, `(`, `` ` ``, `*`, `_`, or `~` inserts the closing pair; wraps selected text when a selection is active; Backspace removes empty pairs
- Smart punctuation (opt-in): straight quotes become curly, `--` becomes em-dash, `...` becomes ellipsis
- Quick file switcher (`Ctrl+Shift+E`): fuzzy-search overlay across open tabs, folder files, and recent files

### Changed

- Folder search is faster on large vaults: the per-file hit cap no longer rescans accumulated results on every match (was O(n²)); the case-insensitive lowercasing is also hoisted out of the per-line loop
- Removed toolbar backdrop blur and CSS smooth-scroll to fix scroll and transition jank on Linux/WebKitGTK; programmatic smooth scrolling (e.g. outline jump-to-heading) is unaffected
- Find bar no longer lags on large documents — highlight updates are debounced so the DOM tree walk fires at most once per 50 ms while typing; command palette no longer rebuilds its full command list on every keystroke

## v0.2.0

### Changed

- Editing and scrolling are now significantly smoother: syntax highlighting is coalesced to one pass per animation frame, markdown preview rendering is debounced to 150 ms so rapid keystrokes no longer trigger a full document re-parse on every character, the toolbar blur effect is removed (it was composited on every scroll frame), and the release binary now uses LTO and single codegen-unit for better optimisation

### Fixed

- Confirm dialog (unsaved file warning) now renders correctly with a styled backdrop, centred card, and themed buttons; buttons now dismiss the dialog properly
- App viewport layout restored — toolbar, editor, and status bar now occupy the correct proportions (status bar was incorrectly claiming the main grow area)
