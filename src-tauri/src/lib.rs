mod diff;
mod llm;

use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

#[cfg(feature = "sharing")]
mod sharing;

/// Always compiled. Returns true only when the binary was built with
/// `--features sharing`, letting the frontend gate all sharing UI in one place.
#[tauri::command]
fn sharing_enabled() -> bool {
    cfg!(feature = "sharing")
}

use base64::Engine;
use notify::{Event, RecommendedWatcher, RecursiveMode, Watcher};
use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager};
use tauri_plugin_dialog::DialogExt;

#[derive(Serialize, Clone)]
pub struct OpenedFile {
    path: String,
    name: String,
    content: String,
    eol: String, // "lf" | "crlf"
    bom: bool,
    size: u64,
}

const DEFAULT_LARGE_FILE_LIMIT: u64 = 20 * 1024 * 1024; // 20 MB

fn classify_contents(bytes: Vec<u8>) -> Result<(String, String, bool), String> {
    let mut bytes = bytes;
    let bom = bytes.starts_with(&[0xEF, 0xBB, 0xBF]);
    if bom {
        bytes.drain(0..3);
    }
    let content = String::from_utf8(bytes).map_err(|e| format!("File is not valid UTF-8: {e}"))?;
    // Detect line endings by sampling the first 4 KB: if any CRLF is present,
    // call the file CRLF; otherwise LF (we normalise CR-only to LF on read).
    let sample = &content[..content.len().min(4096)];
    let eol = if sample.contains("\r\n") {
        "crlf"
    } else {
        "lf"
    }
    .to_string();
    Ok((content.replace("\r\n", "\n"), eol, bom))
}

fn read_opened_file(p: &Path, allow_large: bool) -> Result<OpenedFile, String> {
    let meta = std::fs::metadata(p).map_err(|e| e.to_string())?;
    let size = meta.len();
    if size > DEFAULT_LARGE_FILE_LIMIT && !allow_large {
        return Err(format!("LARGE_FILE:{size}"));
    }
    let bytes = std::fs::read(p).map_err(|e| e.to_string())?;
    let (content, eol, bom) = classify_contents(bytes)?;
    Ok(OpenedFile {
        path: p.to_string_lossy().to_string(),
        name: file_name(p),
        content,
        eol,
        bom,
        size,
    })
}

#[derive(Default)]
struct WatcherState {
    watcher: Mutex<Option<RecommendedWatcher>>,
    /// (path, last_emit_time) used to debounce notify's chatty event stream.
    last: Arc<Mutex<Option<(PathBuf, Instant)>>>,
}

/// Holds a CLI-supplied path captured at startup, before the frontend has
/// attached its `cli://open-file` listener. The JS boot sequence drains this
/// via `take_pending_cli_path` so the file opens on first paint.
#[derive(Default)]
struct PendingCliPath(Mutex<Option<String>>);

/// Parse argv for the first plausible file argument, skipping the program
/// name, flags (anything starting with `-`), and Tauri-internal markers.
/// Returns the canonical absolute path if it exists on disk.
fn first_path_arg<I, S>(args: I) -> Option<String>
where
    I: IntoIterator<Item = S>,
    S: AsRef<str>,
{
    let mut iter = args.into_iter();
    // Skip program name.
    iter.next();
    for raw in iter {
        let s = raw.as_ref();
        if s.is_empty() || s.starts_with('-') {
            continue;
        }
        // Tauri / webview internals occasionally arrive as `key=value`
        // (e.g. `--remote-debugging-port=...` already filtered above, but
        // belt-and-braces for things like `--flag value` pairs that survive).
        let p = PathBuf::from(s);
        match std::fs::canonicalize(&p) {
            Ok(abs) if abs.is_file() => return Some(abs.to_string_lossy().to_string()),
            Ok(_) => {
                eprintln!("simple-mark: ignoring non-file path argument: {s}");
            }
            Err(e) => {
                eprintln!("simple-mark: ignoring path argument {s:?}: {e}");
            }
        }
    }
    None
}

#[tauri::command]
fn take_pending_cli_path(state: tauri::State<'_, PendingCliPath>) -> Option<String> {
    state.0.lock().ok().and_then(|mut g| g.take())
}

fn file_name(p: &Path) -> String {
    p.file_name()
        .and_then(|s| s.to_str())
        .unwrap_or("Untitled")
        .to_string()
}

#[tauri::command]
async fn open_file_at(path: String, allow_large: Option<bool>) -> Result<OpenedFile, String> {
    let p = PathBuf::from(&path);
    read_opened_file(&p, allow_large.unwrap_or(false))
}

#[tauri::command]
async fn pick_and_open(app: AppHandle) -> Result<Option<OpenedFile>, String> {
    let (tx, rx) = std::sync::mpsc::channel::<Option<PathBuf>>();
    app.dialog()
        .file()
        .add_filter("Markdown", &["md", "markdown", "mdx", "txt"])
        .pick_file(move |file| {
            let path = file.and_then(|fp| fp.into_path().ok());
            let _ = tx.send(path);
        });

    let path = rx.recv().map_err(|e| e.to_string())?;
    match path {
        None => Ok(None),
        Some(p) => Ok(Some(read_opened_file(&p, false)?)),
    }
}

#[tauri::command]
async fn save_file(
    path: String,
    content: String,
    eol: Option<String>,
    bom: Option<bool>,
) -> Result<(), String> {
    let mut body = content;
    if eol.as_deref() == Some("crlf") {
        // Normalise just in case the JS side mixed endings.
        body = body.replace("\r\n", "\n").replace('\n', "\r\n");
    }
    let mut bytes: Vec<u8> = Vec::with_capacity(body.len() + 3);
    if bom.unwrap_or(false) {
        bytes.extend_from_slice(&[0xEF, 0xBB, 0xBF]);
    }
    bytes.extend_from_slice(body.as_bytes());
    std::fs::write(&path, bytes).map_err(|e| e.to_string())
}

#[tauri::command]
async fn pick_save_path(
    app: AppHandle,
    default_name: Option<String>,
) -> Result<Option<String>, String> {
    let (tx, rx) = std::sync::mpsc::channel::<Option<PathBuf>>();
    let mut dlg = app
        .dialog()
        .file()
        .add_filter("Markdown", &["md", "markdown"]);
    if let Some(name) = default_name {
        dlg = dlg.set_file_name(&name);
    }
    dlg.save_file(move |file| {
        let path = file.and_then(|fp| fp.into_path().ok());
        let _ = tx.send(path);
    });

    let path = rx.recv().map_err(|e| e.to_string())?;
    Ok(path.map(|p| p.to_string_lossy().to_string()))
}

/// Read a UTF-8 file at `path`. Used by the settings import flow.
#[tauri::command]
async fn read_text_file(path: String) -> Result<String, String> {
    std::fs::read_to_string(&path).map_err(|e| e.to_string())
}

#[tauri::command]
async fn read_file_as_base64(path: String) -> Result<String, String> {
    let bytes = std::fs::read(&path).map_err(|e| e.to_string())?;
    Ok(base64::engine::general_purpose::STANDARD.encode(bytes))
}

/// Settings-export dialog: same shape as `pick_save_path` but with a JSON
/// extension filter.
#[tauri::command]
async fn pick_save_json(
    app: AppHandle,
    default_name: Option<String>,
) -> Result<Option<String>, String> {
    let (tx, rx) = std::sync::mpsc::channel::<Option<PathBuf>>();
    let mut dlg = app.dialog().file().add_filter("JSON", &["json"]);
    if let Some(name) = default_name {
        dlg = dlg.set_file_name(&name);
    }
    dlg.save_file(move |file| {
        let _ = tx.send(file.and_then(|fp| fp.into_path().ok()));
    });
    Ok(rx
        .recv()
        .map_err(|e| e.to_string())?
        .map(|p| p.to_string_lossy().to_string()))
}

#[tauri::command]
async fn pick_save_html(
    app: AppHandle,
    default_name: Option<String>,
) -> Result<Option<String>, String> {
    let (tx, rx) = std::sync::mpsc::channel::<Option<PathBuf>>();
    let mut dlg = app.dialog().file().add_filter("HTML", &["html", "htm"]);
    if let Some(name) = default_name {
        dlg = dlg.set_file_name(&name);
    }
    dlg.save_file(move |file| {
        let _ = tx.send(file.and_then(|fp| fp.into_path().ok()));
    });
    Ok(rx
        .recv()
        .map_err(|e| e.to_string())?
        .map(|p| p.to_string_lossy().to_string()))
}

#[tauri::command]
async fn pick_open_json(app: AppHandle) -> Result<Option<String>, String> {
    let (tx, rx) = std::sync::mpsc::channel::<Option<PathBuf>>();
    app.dialog()
        .file()
        .add_filter("JSON", &["json"])
        .pick_file(move |file| {
            let _ = tx.send(file.and_then(|fp| fp.into_path().ok()));
        });
    Ok(rx
        .recv()
        .map_err(|e| e.to_string())?
        .map(|p| p.to_string_lossy().to_string()))
}

#[tauri::command]
async fn pick_open_css(app: AppHandle) -> Result<Option<String>, String> {
    let (tx, rx) = std::sync::mpsc::channel::<Option<PathBuf>>();
    app.dialog()
        .file()
        .add_filter("CSS", &["css"])
        .pick_file(move |file| {
            let _ = tx.send(file.and_then(|fp| fp.into_path().ok()));
        });
    Ok(rx
        .recv()
        .map_err(|e| e.to_string())?
        .map(|p| p.to_string_lossy().to_string()))
}

/// Save a base64-encoded blob next to `doc_path`, inside an `assets/` folder.
/// Returns the relative path you can drop straight into a `![...](...)`.
#[tauri::command]
async fn save_asset_next_to(
    doc_path: Option<String>,
    suggested_name: String,
    data_b64: String,
) -> Result<String, String> {
    let bytes = base64::engine::general_purpose::STANDARD
        .decode(data_b64.as_bytes())
        .map_err(|e| format!("base64 decode: {e}"))?;

    let doc = match doc_path {
        Some(p) => PathBuf::from(p),
        None => return Err("save the document first so I know where to put the image".into()),
    };
    let parent = doc
        .parent()
        .ok_or_else(|| "document has no parent directory".to_string())?
        .to_path_buf();
    let assets = parent.join("assets");
    std::fs::create_dir_all(&assets).map_err(|e| e.to_string())?;

    let mut target = assets.join(&suggested_name);
    let mut n = 1;
    while target.exists() {
        let stem = Path::new(&suggested_name)
            .file_stem()
            .and_then(|s| s.to_str())
            .unwrap_or("image");
        let ext = Path::new(&suggested_name)
            .extension()
            .and_then(|s| s.to_str())
            .unwrap_or("png");
        target = assets.join(format!("{stem}-{n}.{ext}"));
        n += 1;
    }
    std::fs::write(&target, &bytes).map_err(|e| e.to_string())?;
    Ok(format!(
        "assets/{}",
        target.file_name().unwrap().to_string_lossy()
    ))
}

/// Watch `path` for external modifications. Drops any previous watcher.
/// Emits `file-changed` with the watched path on modify/create events
/// (debounced to ~250ms to absorb notify's bursty events).
#[tauri::command]
fn watch_file(
    app: AppHandle,
    path: String,
    state: tauri::State<'_, WatcherState>,
) -> Result<(), String> {
    let mut guard = state.watcher.lock().map_err(|e| e.to_string())?;
    *guard = None;

    let app_clone = app.clone();
    let watched = PathBuf::from(&path);
    let last_handle = state.last.clone();
    let mut watcher = notify::recommended_watcher(move |res: notify::Result<Event>| {
        let Ok(event) = res else { return };
        if !(event.kind.is_modify() || event.kind.is_create()) {
            return;
        }
        // debounce
        let mut last = match last_handle.lock() {
            Ok(g) => g,
            Err(_) => return,
        };
        let now = Instant::now();
        if let Some((p, t)) = last.as_ref() {
            if p == &watched && now.duration_since(*t) < Duration::from_millis(250) {
                return;
            }
        }
        *last = Some((watched.clone(), now));
        drop(last);
        let _ = app_clone.emit("file-changed", watched.to_string_lossy().to_string());
    })
    .map_err(|e| e.to_string())?;

    let p = Path::new(&path);
    let target = if p.is_file() {
        p.parent().unwrap_or(p)
    } else {
        p
    };
    watcher
        .watch(target, RecursiveMode::NonRecursive)
        .map_err(|e| e.to_string())?;
    *guard = Some(watcher);
    Ok(())
}

#[tauri::command]
fn unwatch_file(state: tauri::State<'_, WatcherState>) -> Result<(), String> {
    state.watcher.lock().map_err(|e| e.to_string())?.take();
    Ok(())
}

#[derive(Serialize)]
pub struct DirNode {
    name: String,
    path: String,
    is_dir: bool,
    children: Vec<DirNode>,
}

const MD_EXTS: &[&str] = &["md", "markdown", "mdx", "txt"];
const SKIP_DIRS: &[&str] = &[
    "node_modules",
    ".git",
    "target",
    "dist",
    "build",
    ".next",
    ".cache",
    "__pycache__",
];

fn walk_dir(root: &Path, depth: usize) -> Vec<DirNode> {
    if depth > 8 {
        return vec![]; // protect against infinite symlinks
    }
    let mut out = Vec::new();
    let entries = match std::fs::read_dir(root) {
        Ok(e) => e,
        Err(_) => return out,
    };
    let mut items: Vec<_> = entries.flatten().collect();
    items.sort_by_key(|e| (!e.path().is_dir(), e.file_name()));
    for e in items {
        let path = e.path();
        let name = match path.file_name().and_then(|s| s.to_str()) {
            Some(n) => n.to_string(),
            None => continue,
        };
        if name.starts_with('.') {
            continue;
        }
        if path.is_dir() {
            if SKIP_DIRS.contains(&name.as_str()) {
                continue;
            }
            let children = walk_dir(&path, depth + 1);
            // Only surface a folder if it (eventually) contains a markdown file.
            if !children.is_empty() {
                out.push(DirNode {
                    name,
                    path: path.to_string_lossy().to_string(),
                    is_dir: true,
                    children,
                });
            }
        } else {
            let ext = path
                .extension()
                .and_then(|s| s.to_str())
                .map(|s| s.to_ascii_lowercase());
            if let Some(ext) = ext {
                if MD_EXTS.contains(&ext.as_str()) {
                    out.push(DirNode {
                        name,
                        path: path.to_string_lossy().to_string(),
                        is_dir: false,
                        children: vec![],
                    });
                }
            }
        }
    }
    out
}

#[tauri::command]
async fn list_dir(path: String) -> Result<DirNode, String> {
    let root = PathBuf::from(&path);
    if !root.is_dir() {
        return Err(format!("Not a directory: {}", root.display()));
    }
    let name = root
        .file_name()
        .and_then(|s| s.to_str())
        .unwrap_or("Folder")
        .to_string();
    Ok(DirNode {
        name,
        path: root.to_string_lossy().to_string(),
        is_dir: true,
        children: walk_dir(&root, 0),
    })
}

#[derive(Serialize)]
pub struct SearchHit {
    path: String,
    name: String,
    line: usize,
    text: String,
}

fn search_dir(root: &Path, query: &str, case_sensitive: bool, out: &mut Vec<SearchHit>) {
    let entries = match std::fs::read_dir(root) {
        Ok(e) => e,
        Err(_) => return,
    };
    let mut items: Vec<_> = entries.flatten().collect();
    items.sort_by_key(|e| e.file_name());
    for e in items {
        let path = e.path();
        let name = match path.file_name().and_then(|s| s.to_str()) {
            Some(n) => n.to_string(),
            None => continue,
        };
        if name.starts_with('.') {
            continue;
        }
        if path.is_dir() {
            if SKIP_DIRS.contains(&name.as_str()) {
                continue;
            }
            search_dir(&path, query, case_sensitive, out);
        } else {
            let ext = path
                .extension()
                .and_then(|s| s.to_str())
                .map(|s| s.to_ascii_lowercase());
            let Some(ext) = ext else { continue };
            if !MD_EXTS.contains(&ext.as_str()) {
                continue;
            }
            let content = match std::fs::read_to_string(&path) {
                Ok(c) => c,
                Err(_) => continue,
            };
            let path_str = path.to_string_lossy().to_string();
            let query_lower = if case_sensitive {
                String::new()
            } else {
                query.to_ascii_lowercase()
            };
            let mut file_hits: usize = 0;
            for (i, line) in content.lines().enumerate() {
                let matched = if case_sensitive {
                    line.contains(query)
                } else {
                    line.to_ascii_lowercase().contains(&query_lower)
                };
                if matched {
                    out.push(SearchHit {
                        path: path_str.clone(),
                        name: name.clone(),
                        line: i + 1,
                        text: line.trim().to_string(),
                    });
                    file_hits += 1;
                    if file_hits >= 50 {
                        break;
                    }
                }
            }
        }
    }
}

#[tauri::command]
async fn search_folder(
    path: String,
    query: String,
    case_sensitive: bool,
) -> Result<Vec<SearchHit>, String> {
    if query.trim().is_empty() {
        return Ok(vec![]);
    }
    let root = PathBuf::from(&path);
    if !root.is_dir() {
        return Err(format!("Not a directory: {}", root.display()));
    }
    let mut hits = Vec::new();
    search_dir(&root, &query, case_sensitive, &mut hits);
    // Global cap: return at most 500 hits total.
    hits.truncate(500);
    Ok(hits)
}

/// Check whether each `path` still exists on disk. Returns a parallel
/// boolean array. Used by the recent-files list to dim missing entries.
#[tauri::command]
async fn paths_exist(paths: Vec<String>) -> Result<Vec<bool>, String> {
    Ok(paths
        .into_iter()
        .map(|p| PathBuf::from(&p).exists())
        .collect())
}

/// Create an empty file at `path`. Errors if it already exists.
#[tauri::command]
async fn create_file(path: String) -> Result<(), String> {
    let p = PathBuf::from(&path);
    if p.exists() {
        return Err(format!("Already exists: {}", p.display()));
    }
    if let Some(parent) = p.parent() {
        std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    std::fs::write(&p, "").map_err(|e| e.to_string())
}

/// Create a new directory at `path`. Errors if it already exists.
#[tauri::command]
async fn create_folder(path: String) -> Result<(), String> {
    let p = PathBuf::from(&path);
    if p.exists() {
        return Err(format!("Already exists: {}", p.display()));
    }
    std::fs::create_dir_all(&p).map_err(|e| e.to_string())
}

/// Rename / move `old_path` to `new_path`. Errors if `new_path` exists.
#[tauri::command]
async fn rename_path(old_path: String, new_path: String) -> Result<(), String> {
    let from = PathBuf::from(&old_path);
    let to = PathBuf::from(&new_path);
    if to.exists() {
        return Err(format!("Already exists: {}", to.display()));
    }
    if let Some(parent) = to.parent() {
        std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    std::fs::rename(&from, &to).map_err(|e| e.to_string())
}

/// Duplicate `path` to a sibling with `-copy` (or `-copy-N`) suffix.
/// Returns the new path so the frontend can refresh selection / open it.
#[tauri::command]
async fn duplicate_path(path: String) -> Result<String, String> {
    let src = PathBuf::from(&path);
    if !src.exists() {
        return Err(format!("Not found: {}", src.display()));
    }
    let parent = src
        .parent()
        .ok_or_else(|| "path has no parent directory".to_string())?;
    let stem = src.file_stem().and_then(|s| s.to_str()).unwrap_or("copy");
    let ext = src.extension().and_then(|s| s.to_str()).unwrap_or("");

    let mut target = if ext.is_empty() {
        parent.join(format!("{stem}-copy"))
    } else {
        parent.join(format!("{stem}-copy.{ext}"))
    };
    let mut n = 2;
    while target.exists() {
        target = if ext.is_empty() {
            parent.join(format!("{stem}-copy-{n}"))
        } else {
            parent.join(format!("{stem}-copy-{n}.{ext}"))
        };
        n += 1;
    }

    if src.is_dir() {
        copy_dir_recursive(&src, &target).map_err(|e| e.to_string())?;
    } else {
        std::fs::copy(&src, &target).map_err(|e| e.to_string())?;
    }
    Ok(target.to_string_lossy().to_string())
}

fn copy_dir_recursive(from: &Path, to: &Path) -> std::io::Result<()> {
    std::fs::create_dir_all(to)?;
    for entry in std::fs::read_dir(from)? {
        let entry = entry?;
        let typ = entry.file_type()?;
        let src = entry.path();
        let dest = to.join(entry.file_name());
        if typ.is_dir() {
            copy_dir_recursive(&src, &dest)?;
        } else if typ.is_file() {
            std::fs::copy(&src, &dest)?;
        }
    }
    Ok(())
}

/// Move `path` to the OS trash (recoverable). Falls back to nothing on error.
#[tauri::command]
async fn delete_path(path: String) -> Result<(), String> {
    let p = PathBuf::from(&path);
    trash::delete(&p).map_err(|e| e.to_string())
}

/// Open the OS file manager focused on `path` (or its containing folder when
/// `path` points at a file). Best-effort: depends on the platform shell.
#[tauri::command]
async fn reveal_in_os(path: String) -> Result<(), String> {
    let p = PathBuf::from(&path);
    let target: PathBuf = if p.is_file() {
        p.parent().map(|x| x.to_path_buf()).unwrap_or(p.clone())
    } else {
        p
    };
    #[cfg(target_os = "linux")]
    {
        std::process::Command::new("xdg-open")
            .arg(&target)
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    #[cfg(target_os = "macos")]
    {
        std::process::Command::new("open")
            .arg(&target)
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    #[cfg(target_os = "windows")]
    {
        std::process::Command::new("explorer")
            .arg(&target)
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    Ok(())
}

/// Write the user's custom word list to the Enchant personal dictionary so
/// WebKitGTK's spell checker accepts those words without underlining them.
#[tauri::command]
async fn update_spell_dict(words: Vec<String>) -> Result<(), String> {
    #[cfg(target_os = "linux")]
    {
        let base = std::env::var("XDG_DATA_HOME")
            .map(std::path::PathBuf::from)
            .unwrap_or_else(|_| {
                let home = std::env::var("HOME").unwrap_or_else(|_| ".".to_string());
                std::path::PathBuf::from(home).join(".local").join("share")
            });
        let dir = base.join("enchant");
        std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
        let path = dir.join("en_US.dic");
        let count = words.len();
        let content = format!("personal_ws-1.1 en_US {}\n{}\n", count, words.join("\n"));
        std::fs::write(&path, content).map_err(|e| e.to_string())?;
    }
    #[cfg(not(target_os = "linux"))]
    let _ = words;
    Ok(())
}

/// Toggle WebKitGTK spell-checking on or off to match the user's setting.
#[tauri::command]
async fn set_spell_checking(app: AppHandle, enabled: bool) -> Result<(), String> {
    #[cfg(target_os = "linux")]
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.with_webview(move |webview| {
            use webkit2gtk::{WebContextExt, WebViewExt};
            if let Some(ctx) = webview.inner().web_context() {
                ctx.set_spell_checking_enabled(enabled);
            }
        });
    }
    #[cfg(not(target_os = "linux"))]
    let _ = (app, enabled);
    Ok(())
}

/// Collect citation keys from every .bib file under `root`. Returns
/// `{ key, type, file, label, year? }` entries for the JS autocomplete.
#[tauri::command]
async fn collect_bib_keys(root: String) -> Result<Vec<BibEntry>, String> {
    let p = PathBuf::from(&root);
    if !p.is_dir() {
        return Ok(vec![]);
    }
    let mut out = Vec::new();
    collect_bib_dir(&p, &mut out, 0);
    Ok(out)
}

#[derive(Serialize)]
pub struct BibEntry {
    key: String,
    #[serde(rename = "type")]
    kind: String,
    file: String,
    label: String,
    year: Option<String>,
    author: Option<String>,
    title: Option<String>,
    journal: Option<String>,
    booktitle: Option<String>,
    publisher: Option<String>,
    volume: Option<String>,
    number: Option<String>,
    pages: Option<String>,
}

fn collect_bib_dir(root: &Path, out: &mut Vec<BibEntry>, depth: usize) {
    if depth > 6 {
        return;
    }
    let entries = match std::fs::read_dir(root) {
        Ok(e) => e,
        Err(_) => return,
    };
    for entry in entries.flatten() {
        let path = entry.path();
        let name = match path.file_name().and_then(|s| s.to_str()) {
            Some(n) => n.to_string(),
            None => continue,
        };
        if name.starts_with('.') {
            continue;
        }
        if path.is_dir() {
            if SKIP_DIRS.contains(&name.as_str()) {
                continue;
            }
            collect_bib_dir(&path, out, depth + 1);
            continue;
        }
        if path
            .extension()
            .and_then(|s| s.to_str())
            .map(|s| s.to_ascii_lowercase())
            != Some("bib".into())
        {
            continue;
        }
        let content = match std::fs::read_to_string(&path) {
            Ok(c) => c,
            Err(_) => continue,
        };
        let file_str = path.to_string_lossy().to_string();
        parse_bib(&content, &file_str, out);
    }
}

fn parse_bib(src: &str, file: &str, out: &mut Vec<BibEntry>) {
    // Hand-rolled scan: find `@type{key,` headers; pick up `title = …` and
    // `year = …` from the same record using the simplest brace balancing.
    let bytes = src.as_bytes();
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] != b'@' {
            i += 1;
            continue;
        }
        let start = i + 1;
        // type up to '{'
        let mut j = start;
        while j < bytes.len()
            && bytes[j] != b'{'
            && bytes[j] != b'('
            && !bytes[j].is_ascii_whitespace()
        {
            j += 1;
        }
        if j >= bytes.len() {
            break;
        }
        let kind = src[start..j].trim().to_string();
        // skip optional whitespace
        while j < bytes.len() && bytes[j].is_ascii_whitespace() {
            j += 1;
        }
        if j >= bytes.len() || (bytes[j] != b'{' && bytes[j] != b'(') {
            i = j;
            continue;
        }
        j += 1; // past '{'
                // key up to ','
        let key_start = j;
        while j < bytes.len() && bytes[j] != b',' && bytes[j] != b'}' && bytes[j] != b')' {
            j += 1;
        }
        let key = src[key_start..j].trim().to_string();
        if key.is_empty() || key.contains(char::is_whitespace) {
            i = j + 1;
            continue;
        }
        // Body: balance braces to find record end.
        let body_start = j;
        let mut depth = 1usize;
        let mut k = j;
        while k < bytes.len() && depth > 0 {
            match bytes[k] {
                b'{' => depth += 1,
                b'}' => depth -= 1,
                b'(' => { /* loose mode */ }
                b')' if depth == 1 => depth = 0,
                _ => {}
            }
            k += 1;
        }
        let body = &src[body_start..k.saturating_sub(1)];
        let title = field(body, "title");
        let author = field(body, "author");
        let year = field(body, "year");
        let label = match (author.as_ref(), title.as_ref()) {
            (Some(a), Some(t)) => format!("{} — {}", short_author(a), shorten(t, 80)),
            (None, Some(t)) => shorten(t, 100),
            (Some(a), None) => short_author(a),
            (None, None) => key.clone(),
        };
        let journal = field(body, "journal");
        let booktitle = field(body, "booktitle");
        let publisher = field(body, "publisher");
        let volume = field(body, "volume");
        let number = field(body, "number");
        let pages = field(body, "pages");
        out.push(BibEntry {
            key,
            kind: kind.to_lowercase(),
            file: file.to_string(),
            label,
            year,
            author,
            title,
            journal,
            booktitle,
            publisher,
            volume,
            number,
            pages,
        });
        i = k;
    }
}

fn field(body: &str, name: &str) -> Option<String> {
    let lower = body.to_ascii_lowercase();
    let lname = name.to_ascii_lowercase();
    let mut idx = 0;
    while let Some(pos) = lower[idx..].find(&lname) {
        let at = idx + pos;
        // must be a word boundary on the left
        let prev = if at == 0 {
            b' '
        } else {
            body.as_bytes()[at - 1]
        };
        if prev.is_ascii_alphanumeric() || prev == b'_' {
            idx = at + lname.len();
            continue;
        }
        let rest = &body[at + lname.len()..];
        let rest_trimmed = rest.trim_start();
        if !rest_trimmed.starts_with('=') {
            idx = at + lname.len();
            continue;
        }
        let after_eq = rest_trimmed[1..].trim_start();
        if after_eq.starts_with('{') {
            // balanced
            let bytes = after_eq.as_bytes();
            let mut depth = 1usize;
            let mut k = 1;
            while k < bytes.len() && depth > 0 {
                match bytes[k] {
                    b'{' => depth += 1,
                    b'}' => depth -= 1,
                    _ => {}
                }
                k += 1;
            }
            return Some(after_eq[1..k.saturating_sub(1)].trim().to_string());
        } else if let Some(rest) = after_eq.strip_prefix('"') {
            if let Some(end) = rest.find('"') {
                return Some(rest[..end].trim().to_string());
            }
        } else {
            // unquoted token
            let end = after_eq.find([',', '\n', '}']).unwrap_or(after_eq.len());
            return Some(after_eq[..end].trim().to_string());
        }
        idx = at + lname.len();
    }
    None
}

fn short_author(a: &str) -> String {
    let first = a.split(" and ").next().unwrap_or(a);
    let trimmed = first.trim();
    if let Some(comma) = trimmed.find(',') {
        trimmed[..comma].trim().to_string()
    } else {
        trimmed
            .split_whitespace()
            .last()
            .unwrap_or(trimmed)
            .to_string()
    }
}

fn shorten(s: &str, n: usize) -> String {
    let s = s.replace('\n', " ");
    if s.chars().count() <= n {
        s
    } else {
        let mut out: String = s.chars().take(n).collect();
        out.push('…');
        out
    }
}

#[tauri::command]
async fn pick_folder(app: AppHandle) -> Result<Option<String>, String> {
    let (tx, rx) = std::sync::mpsc::channel::<Option<PathBuf>>();
    app.dialog().file().pick_folder(move |folder| {
        let _ = tx.send(folder.and_then(|fp| fp.into_path().ok()));
    });
    Ok(rx
        .recv()
        .map_err(|e| e.to_string())?
        .map(|p| p.to_string_lossy().to_string()))
}

#[tauri::command]
async fn rename_file(old_path: String, new_path: String) -> Result<(), String> {
    std::fs::rename(&old_path, &new_path).map_err(|e| e.to_string())
}

#[tauri::command]
async fn file_exists(path: String) -> bool {
    std::path::Path::new(&path).exists()
}

/// The bundled welcome document, embedded at compile time so the binary
/// always carries it regardless of install layout.
#[tauri::command]
fn read_welcome() -> &'static str {
    include_str!("../Welcome.md")
}

/// Diff two documents and return a CriticMarkup-annotated string.
///
/// `granularity` is "word" (default), "line", or "char".
/// The result uses CriticMarkup tokens so it can be rendered and resolved
/// in the editor using the existing annotation machinery.
#[tauri::command]
fn diff_documents(a: String, b: String, granularity: String) -> String {
    let g = diff::Granularity::from_str(&granularity);
    let differ = diff::MyersDiffer;
    let edits = differ.diff(&a, &b, g);
    diff::edits_to_critic(&edits)
}

// ---------- Pandoc-backed export ----------
// Detect once per process; the binary's location rarely changes mid-session
// and shelling out to `pandoc --version` is too slow to repeat on every UI
// query.
static PANDOC_VERSION_CACHE: std::sync::OnceLock<Option<String>> = std::sync::OnceLock::new();

fn detect_pandoc() -> Option<String> {
    // Windows uses pandoc.exe; std::process::Command resolves PATH for both
    // on the respective platform, so a single "pandoc" works everywhere as
    // long as the binary is on PATH.
    let out = std::process::Command::new("pandoc")
        .arg("--version")
        .output()
        .ok()?;
    if !out.status.success() {
        return None;
    }
    let stdout = String::from_utf8_lossy(&out.stdout);
    Some(stdout.lines().next().unwrap_or("pandoc").trim().to_string())
}

fn tool_on_path(name: &str) -> bool {
    // `--version` is the cheapest, most universal probe. We don't care about
    // the exit code — many tools return non-zero on `--version` — only that
    // the binary itself was launchable.
    std::process::Command::new(name)
        .arg("--version")
        .output()
        .is_ok()
}

/// Returns the first line of `pandoc --version` if Pandoc is available, or
/// `None`. Cached for the process lifetime.
#[tauri::command]
fn pandoc_check() -> Option<String> {
    PANDOC_VERSION_CACHE.get_or_init(detect_pandoc).clone()
}

// Hand-rolled temp path so we don't need a new dep. The combination of
// timestamp-nanos, PID, and a per-call counter is overwhelmingly unlikely to
// collide on a single host, and the file is deleted again immediately.
static TEMP_COUNTER: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(0);

fn make_temp_md_path() -> PathBuf {
    let n = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_nanos())
        .unwrap_or(0);
    let pid = std::process::id();
    let c = TEMP_COUNTER.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
    let mut p = std::env::temp_dir();
    p.push(format!("simple-mark-pandoc-{pid}-{n}-{c}.md"));
    p
}

/// Export the given markdown to `output_path` via Pandoc.
///
/// `format` is one of "pdf", "docx", "odt". `extra_args` is appended verbatim
/// to the pandoc invocation (used for `--css`, `-V` overrides, etc.).
///
/// For PDF we try `--pdf-engine=xelatex` first (it handles unicode and
/// custom fonts correctly), falling back to `wkhtmltopdf`, and finally
/// erroring out with a friendly message if neither is available.
#[tauri::command]
async fn export_via_pandoc(
    input_markdown: String,
    output_path: String,
    format: String,
    extra_args: Vec<String>,
) -> Result<(), String> {
    if PANDOC_VERSION_CACHE
        .get_or_init(detect_pandoc)
        .is_none()
    {
        return Err("Pandoc not detected on PATH. Install pandoc to enable this export.".to_string());
    }

    let fmt = format.to_ascii_lowercase();
    if !matches!(fmt.as_str(), "pdf" | "docx" | "odt") {
        return Err(format!("Unsupported pandoc format: {format}"));
    }

    let tmp = make_temp_md_path();
    std::fs::write(&tmp, input_markdown.as_bytes())
        .map_err(|e| format!("Could not write temp file: {e}"))?;

    // Defer cleanup to a guard so it runs on every path (success, error, or
    // panic-unwinding).
    struct Cleanup(PathBuf);
    impl Drop for Cleanup {
        fn drop(&mut self) {
            let _ = std::fs::remove_file(&self.0);
        }
    }
    let _guard = Cleanup(tmp.clone());

    let mut cmd = std::process::Command::new("pandoc");
    cmd.arg(&tmp)
        .arg("-o")
        .arg(&output_path)
        .arg("--standalone");

    if fmt == "pdf" {
        if tool_on_path("xelatex") {
            cmd.arg("--pdf-engine=xelatex");
        } else if tool_on_path("wkhtmltopdf") {
            cmd.arg("--pdf-engine=wkhtmltopdf");
        } else {
            return Err(
                "PDF export needs xelatex or wkhtmltopdf on PATH. Install a TeX distribution \
                 (TeX Live / MiKTeX) or wkhtmltopdf, then retry."
                    .to_string(),
            );
        }
    }

    for a in &extra_args {
        cmd.arg(a);
    }

    let out = cmd
        .output()
        .map_err(|e| format!("Failed to invoke pandoc: {e}"))?;
    if !out.status.success() {
        let stderr = String::from_utf8_lossy(&out.stderr);
        return Err(format!("Pandoc failed: {}", stderr.trim()));
    }
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let initial_cli_path = first_path_arg(std::env::args());

    let mut builder = tauri::Builder::default();

    #[cfg(desktop)]
    {
        builder = builder.plugin(tauri_plugin_single_instance::init(|app, argv, _cwd| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.show();
                let _ = window.set_focus();
            }
            if let Some(path) = first_path_arg(argv) {
                let _ = app.emit("cli://open-file", path);
            }
        }));
    }

    let builder = builder
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .manage(WatcherState::default())
        .manage(llm::LlmState::default())
        .manage(PendingCliPath(Mutex::new(initial_cli_path)));

    // Two invoke_handler! blocks — identical base commands, the sharing build
    // additionally registers sharing commands and manages ShareState.
    // Keeping them separate avoids cfg() inside generate_handler! (unsupported).
    #[cfg(not(feature = "sharing"))]
    let builder = builder.invoke_handler(tauri::generate_handler![
        sharing_enabled,
        diff_documents,
        pandoc_check,
        export_via_pandoc,
        open_file_at,
        pick_and_open,
        save_file,
        pick_save_path,
        read_text_file,
        read_file_as_base64,
        pick_save_json,
        pick_save_html,
        pick_open_json,
        pick_open_css,
        save_asset_next_to,
        watch_file,
        unwatch_file,
        list_dir,
        pick_folder,
        search_folder,
        rename_file,
        file_exists,
        read_welcome,
        paths_exist,
        collect_bib_keys,
        create_file,
        create_folder,
        rename_path,
        duplicate_path,
        delete_path,
        reveal_in_os,
        set_spell_checking,
        update_spell_dict,
        take_pending_cli_path,
        llm::commands::llm_run_action,
        llm::commands::llm_status,
        llm::commands::llm_cancel,
        llm::commands::llm_curated_models,
        llm::commands::llm_test_provider,
    ]);

    #[cfg(feature = "sharing")]
    let builder = builder.invoke_handler(tauri::generate_handler![
        sharing_enabled,
        diff_documents,
        pandoc_check,
        export_via_pandoc,
        open_file_at,
        pick_and_open,
        save_file,
        pick_save_path,
        read_text_file,
        read_file_as_base64,
        pick_save_json,
        pick_save_html,
        pick_open_json,
        pick_open_css,
        save_asset_next_to,
        watch_file,
        unwatch_file,
        list_dir,
        pick_folder,
        search_folder,
        rename_file,
        file_exists,
        read_welcome,
        paths_exist,
        collect_bib_keys,
        create_file,
        create_folder,
        rename_path,
        duplicate_path,
        delete_path,
        reveal_in_os,
        set_spell_checking,
        update_spell_dict,
        take_pending_cli_path,
        llm::commands::llm_run_action,
        llm::commands::llm_status,
        llm::commands::llm_cancel,
        llm::commands::llm_curated_models,
        llm::commands::llm_test_provider,
        sharing::get_node_identity,
        sharing::set_display_name,
        sharing::share_document_start,
        sharing::receive_document,
        sharing::cancel_share,
        sharing::accept_connection,
        sharing::deny_connection,
        sharing::block_peer,
        sharing::unblock_peer,
        sharing::get_block_list,
        sharing::list_local_peers,
        sharing::pause_local_discovery,
        sharing::resume_local_discovery,
        sharing::push_local_change,
        sharing::end_session,
    ]);

    builder
        .setup(|app| {
            // Linux/X11 reads the window icon from _NET_WM_ICON. Bundle icons
            // are only used by the installer / .desktop launcher — for a
            // running window (especially under `tauri dev`) we need to set
            // the icon explicitly. Embed the PNG at compile time so the dev
            // binary still has it.
            if let Some(window) = app.get_webview_window("main") {
                let icon = tauri::include_image!("icons/icon.png");
                let _ = window.set_icon(icon);

                // Disable spell checking by default; JS calls set_spell_checking
                // once settings load so the saved preference takes effect.
                #[cfg(target_os = "linux")]
                let _ = window.with_webview(|webview| {
                    use webkit2gtk::{WebContextExt, WebViewExt};
                    if let Some(ctx) = webview.inner().web_context() {
                        ctx.set_spell_checking_enabled(false);
                    }
                });
            }

            // Lazily create ShareState here so we have access to the resolved
            // app data directory. The endpoint itself is not opened until the
            // first sharing command is invoked.
            #[cfg(feature = "sharing")]
            {
                let data_dir = app
                    .path()
                    .app_data_dir()
                    .expect("app data directory unavailable");
                app.manage(sharing::ShareState::new(data_dir));
            }

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
