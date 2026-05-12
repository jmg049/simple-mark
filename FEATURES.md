# Features

## View Modes

- **View mode** — read-only rendered markdown preview
- **Edit mode** — raw markdown source editor with syntax highlighting overlay
- **Split mode** — side-by-side editor and live preview
- **Mode switching** — cycle between modes with `Ctrl+1` / `Ctrl+2` / `Ctrl+3`

## Editor

- **Markdown syntax highlighting** — inline overlay for headings, bold, italic, strikethrough, code, links, images, lists, blockquotes
- **Line numbers** — toggleable gutter
- **Typewriter mode** — keeps the caret vertically centred as you type
- **Undo / Redo** — up to 200 snapshots per file (`Ctrl+Z` / `Ctrl+Shift+Z`)
- **Auto-save** — saves to disk after a configurable idle delay (default 1500 ms)
- **Scroll-position restoration** — each tab remembers its scroll offset between sessions

## Markdown Rendering

- **CommonMark + GFM** — full GitHub-Flavored Markdown via marked.js
- **Syntax highlighting** — 189 languages via highlight.js, with language label on code blocks
- **Inline math** — KaTeX rendering for `$...$`
- **Block math** — KaTeX rendering for `$$...$$`
- **Mermaid diagrams** — rendered in-preview, theme auto-adapts to light/dark
- **Task lists** — interactive `[x]` / `[ ]` checkboxes
- **Tables** — GFM table syntax
- **HTML pass-through** — raw HTML including CSS custom properties

## File Management

- **Open file** — native picker for `.md`, `.markdown`, `.mdx`, `.txt` (`Ctrl+O`)
- **Save** — write to disk (`Ctrl+S`)
- **Save As** — choose a new path (`Ctrl+Shift+S`)
- **New document** — blank tab (`Ctrl+N`)
- **Close tab** — with unsaved-changes confirmation (`Ctrl+W`)
- **Multiple tabs** — open many files simultaneously, switch with `Ctrl+Tab` / `Ctrl+Shift+Tab`
- **Folder browser** — sidebar tree with nested directory support (`Ctrl+Shift+O`)
- **Refresh folder** — re-scan the open folder
- **Recent files** — persisted list shown in the sidebar
- **External-change detection** — watches open files for disk changes and prompts to reload
- **Drag-and-drop open** — drop a file onto the window to open it

## Image Handling

- **Paste images** — paste from clipboard; image saved to an `assets/` folder beside the document, markdown reference inserted automatically
- **Relative asset paths** — backend resolves paths relative to the current file

## Find & Replace

- **Find** — search within the document with match counter (`Ctrl+F`)
- **Regex toggle** — switch to regular-expression search (`Alt+R`)
- **Navigate matches** — `Enter` / `Shift+Enter` to move forward / backward
- **Replace** — replace the current match
- **Replace All** — replace every match in one action
- **View-mode find** — highlights matches inside the rendered preview

## Outline

- **Heading outline** — auto-generated hierarchy from all headings in the document
- **Outline sidebar** — collapsible panel (`Ctrl+\`)
- **Jump to heading** — click any outline entry to scroll to it

## Command Palette

- **Fuzzy search** — find any built-in or custom command by keyword (`Ctrl+P` / `Ctrl+Shift+P`)
- **Keyboard navigation** — arrow keys + Enter to execute

## Text Formatting Commands

| Command | Effect |
|---|---|
| Bold | Wraps selection in `**...**` |
| Italic | Wraps selection in `*...*` |
| Inline code | Wraps selection in `` `...` `` |
| Strikethrough | Wraps selection in `~~...~~` |
| Insert link | Inserts `[text](url)` template |
| Insert image | Inserts `![alt](url)` template |
| Insert table | Inserts a Markdown table skeleton |
| Insert code block | Fenced block with language prompt |
| Insert date | Inserts today's date |
| Insert time | Inserts current time |
| Insert ToC | Inserts a table-of-contents heading |
| Insert frontmatter | Inserts YAML frontmatter block |

## Custom Commands

- **Custom snippets** — user-defined insert commands with text interpolation
- **Custom wraps** — user-defined prefix/suffix wrappers for selected text
- **Placeholders** — `${date}`, `${time}`, `${file.name}`, `${file.path}`, `${selection}`
- **Keywords** — each command can have search keywords for palette discovery
- **CRUD** — add, edit, and delete custom commands from the settings panel

## Themes & Appearance

- **8 built-in themes** — Eggshell, Warm, Paper, Sepia, Mist, Nocturne, Charcoal, Ink
- **5 accent presets** — Emerald, Amber, Indigo, Crimson, Slate
- **Custom accent color** — hex color picker for arbitrary accent values
- **Custom theme tokens** — override individual CSS tokens (`--t-app-bg`, `--t-canvas`, `--t-sidebar-bg`, `--t-fg-1`, `--t-fg-2`, `--t-hairline`)
- **Save / load theme presets** — persist and restore named theme configurations
- **Mermaid theme sync** — diagram theme automatically matches the active light/dark theme

## Typography

- **Body font** — choose from System UI, Serif, Inter, Poppins, or Mono
- **Heading font** — choose from System UI, Poppins, Inter, or Serif
- **Custom font upload** — load `.ttf`, `.otf`, `.woff`, `.woff2` files as a custom font
- **Google Fonts** — loaded on demand for supported font choices
- **Body text size** — adjustable from 13 px to 22 px (`Ctrl+=` / `Ctrl+-` / `Ctrl+0` to reset)
- **Line height** — adjustable from 1.3 to 2.0

## Layout

- **Content width** — adjustable from 520 px to 1200 px
- **Density presets** — Compact, Cozy, or Spacious spacing
- **Distraction-free mode** — hide toolbar and status bar (`Ctrl+/`)
- **Toggle sidebar** — show/hide the file browser (`Ctrl+B`)
- **Toggle outline** — show/hide the heading outline (`Ctrl+\`)
- **Scroll sync** — editor and preview scroll positions linked in split mode

## Status Bar

- **Word count** — live word count for the current document
- **Reading time** — estimated reading time (words ÷ 220 wpm)
- **File path** — name and path of the open file
- **Format indicator** — shows "Markdown"
- **Encoding indicator** — shows "UTF-8"
- **Active theme** — name of the current theme

## Settings & Preferences

- **Export settings** — save all preferences to a JSON file
- **Import settings** — restore preferences from a JSON file
- **Reset to defaults** — revert all settings at once
- **Persistent storage** — preferences saved to `localStorage` and restored on launch
- **Draft restoration** — unsaved content recovered between sessions
- **Last folder** — most recently opened folder re-opened on next launch

## Keyboard Shortcuts (summary)

| Shortcut | Action |
|---|---|
| `Ctrl+1` / `2` / `3` | View / Split / Edit mode |
| `Ctrl+O` | Open file |
| `Ctrl+Shift+O` | Open folder |
| `Ctrl+S` | Save |
| `Ctrl+Shift+S` | Save As |
| `Ctrl+N` | New file |
| `Ctrl+W` | Close tab |
| `Ctrl+Tab` / `Ctrl+Shift+Tab` | Next / previous tab |
| `Ctrl+Z` / `Ctrl+Shift+Z` | Undo / Redo |
| `Ctrl+F` | Find |
| `Ctrl+P` / `Ctrl+Shift+P` | Command palette |
| `Ctrl+B` | Toggle sidebar |
| `Ctrl+\` | Toggle outline |
| `Ctrl+/` | Toggle distraction-free |
| `Ctrl+,` | Settings panel |
| `Ctrl+=` / `Ctrl+-` / `Ctrl+0` | Font size up / down / reset |
| `Alt+R` | Toggle regex in Find |
