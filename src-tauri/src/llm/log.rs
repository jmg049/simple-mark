use std::fs::OpenOptions;
use std::io::Write;
use std::path::PathBuf;
use std::sync::OnceLock;

use tauri::{AppHandle, Manager};

use super::events::LlmEvent;

#[derive(Default)]
pub struct LlmLog {
    path: OnceLock<Option<PathBuf>>,
}

impl LlmLog {
    pub fn append(&self, app: &AppHandle, event: &LlmEvent) {
        let path = self.path.get_or_init(|| {
            let dir = app.path().app_log_dir().ok()?;
            let _ = std::fs::create_dir_all(&dir);
            Some(dir.join("llm.log"))
        });
        let Some(path) = path else { return };
        let Ok(json) = serde_json::to_string(event) else {
            return;
        };
        if let Ok(mut f) = OpenOptions::new().create(true).append(true).open(path) {
            let _ = writeln!(f, "{json}");
        }
    }
}
