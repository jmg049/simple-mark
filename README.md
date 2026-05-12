# Simple-Mark

A reader-first markdown viewer and editor. Native desktop via Tauri 2,
with a plain HTML/CSS/JS frontend and a thin Rust backend that handles file
I/O.

## Architecture

- **Rust backend** (`src-tauri/`) — Tauri commands for opening, saving, and
  picking markdown files. No business logic; the frontend drives everything
  else.
- **Frontend** (`src/`) — a single `index.html`, vanilla JS modules, a
  vendored `marked` build for rendering, and one compiled CSS file. No
  bundler, no npm.
- **Styles** (`styles_src/`) — SCSS sources compiled to `src/styles.css` at
  build time via the [`grass`](https://github.com/connorskees/grass) CLI (a
  Rust SASS compiler invoked from `build.rs`).
- **WebView** — Tauri uses the OS WebView (WebKit on macOS/Linux, WebView2 on
  Windows). Nothing bundled.

## Build & run

You need:

- Rust (stable)
- `grass` (`cargo install grass`)
- The Tauri 2 platform deps for your OS (see <https://tauri.app/start/prerequisites/>)

Then:

```sh
cargo install tauri-cli --version "^2"
cargo tauri dev          # development run
cargo tauri build        # production bundle
```

The `build.rs` script compiles `styles_src/main.scss → src/styles.css` on
every change to a `.scss` file, so editing styles works without a separate
watcher.

## Tauri commands (Rust → JS)

| Command          | Purpose                                              |
| ---------------- | ---------------------------------------------------- |
| `pick_and_open`  | Open a system file picker, return path + contents.   |
| `open_file_at`   | Read a file at a known path.                         |
| `pick_save_path` | Open a save dialog, return chosen path.              |
| `save_file`      | Write content to a path.                             |

## Keyboard shortcuts

| Shortcut       | Action                  |
| -------------- | ----------------------- |
| `Ctrl + 1/2/3` | View / Split / Edit     |
| `Ctrl + B`     | Toggle sidebar          |
| `Ctrl + \`     | Toggle outline          |
| `Ctrl + F`     | Find                    |
| `Ctrl + O`     | Open file               |
| `Ctrl + S`     | Save                    |
| `Ctrl + ,`     | Settings panel            |
