use serde::Serialize;

#[derive(Serialize, Clone)]
#[serde(tag = "kind", rename_all = "snake_case")]
#[allow(dead_code)] // Reasoning variant emitted only by reasoning-tier models
pub enum LlmEvent {
    Request {
        stream_id: String,
        action: String,
        backend: String,
        model: Option<String>,
        device: String,
        system: String,
        user: String,
        prompt_tokens: usize,
    },
    Token {
        stream_id: String,
        index: usize,
        token_kind: TokenKindLabel,
        text: String,
    },
    Done {
        stream_id: String,
        completion_tokens: usize,
        total_ms: u64,
        tokens_per_sec: f32,
    },
    Cancelled {
        stream_id: String,
        partial_tokens: usize,
    },
    /// Emitted while the model is being downloaded / loaded into memory.
    /// `message` is human-readable; no byte-level progress because the
    /// mistralrs builder doesn't currently expose hooks for it.
    Loading { stream_id: String, message: String },
    Error {
        stream_id: String,
        stage: String,
        message: String,
    },
}

#[derive(Serialize, Clone, Copy)]
#[serde(rename_all = "snake_case")]
#[allow(dead_code)]
pub enum TokenKindLabel {
    Reasoning,
    Content,
}
