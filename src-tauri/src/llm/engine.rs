use std::collections::HashMap;
use std::sync::atomic::{AtomicUsize, Ordering};

use tauri::{AppHandle, Emitter};
use tokio::task::JoinHandle;

use super::events::LlmEvent;
use super::log::LlmLog;

#[derive(Default)]
pub struct LlmState {
    pub log: LlmLog,
    counter: AtomicUsize,
    /// In-flight generation tasks keyed by stream_id. `llm_cancel` aborts
    /// the JoinHandle; dropping the future drops the inner stream which in
    /// turn cancels generation (mistral.rs and reqwest both honour drop).
    pub active: tokio::sync::Mutex<HashMap<String, JoinHandle<()>>>,
    /// Cache of the currently-loaded local model (mistral.rs). One at a
    /// time; switching providers/models drops this so memory is freed.
    #[cfg(feature = "llm")]
    pub local_model: tokio::sync::Mutex<Option<super::mistral::LoadedModel>>,
}

impl LlmState {
    pub fn next_id(&self) -> String {
        let n = self.counter.fetch_add(1, Ordering::Relaxed);
        format!("llm-{n}")
    }
}

/// Mirror each event to the structured log and the frontend channel.
/// One channel `llm://stream` carries every stream; the frontend filters
/// by `stream_id` from the payload.
pub fn emit(app: &AppHandle, state: &LlmState, event: LlmEvent) {
    state.log.append(app, &event);
    let _ = app.emit("llm://stream", &event);
}

pub fn current_device_label() -> &'static str {
    #[cfg(feature = "llm")]
    {
        super::mistral::current_device_label()
    }
    #[cfg(not(feature = "llm"))]
    {
        "remote-only"
    }
}
