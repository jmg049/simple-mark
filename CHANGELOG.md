# Changelog

All notable changes to this project will be documented in this file.

## [Unreleased]

### Added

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

### Fixed

- Preview and reader now display images referenced with relative paths; previously the Tauri webview resolved them against the app origin and they rendered as broken
- Format bar no longer appears on the welcome screen when no file is open
- Layout no longer shows a large blank gap above the reader in view mode (app grid row mismatch)
- App failed to load (blank window) due to raw backticks in the code block button label breaking the HTML template literal
- Print output rendered with dark theme backgrounds; all CSS theme tokens are now overridden to neutral light values in @media print
- Ctrl+P now triggers Print / Export PDF; Ctrl+Shift+P opens the command palette
- Editor: line-number gutter now stays aligned on wrapped lines — each gutter row mirrors the textarea's actual line text (rendered transparent) so CSS wrapping is identical; numbers are supplied by CSS counters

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
