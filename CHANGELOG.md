# Changelog

All notable changes to this project will be documented in this file.

## [Unreleased]

### Added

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

### Changed

- Welcome doc (`src-tauri/Welcome.md`) gains a "What's new in this build" section grouping the additions above by where the user will discover them
- `FEATURES.md` adds a parallel "New on this branch" index

### Fixed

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
