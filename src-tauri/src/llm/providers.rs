use serde::Deserialize;

/// A fully-specified provider+model passed by the frontend on every
/// `llm_run_action` call. The backend is otherwise stateless about provider
/// configuration — settings live entirely on the frontend.
#[derive(Deserialize, Clone)]
#[serde(tag = "kind", rename_all = "snake_case")]
#[allow(dead_code)] // `label` is informational, kept for future status display
pub enum ProviderConfig {
    /// Curated GGUF from the built-in [`super::models::MODELS`] list.
    LocalCurated { model_id: String },
    /// User-added GGUF via HuggingFace repo + filename.
    LocalCustom {
        label: String,
        repo: String,
        file: String,
        tok_repo: String,
    },
    /// Any OpenAI-compatible HTTP endpoint (Ollama at `:11434/v1`,
    /// llama-server, vLLM, hosted APIs, etc.).
    OpenaiCompatible {
        label: String,
        base_url: String,
        api_key: Option<String>,
        model: String,
    },
}

impl ProviderConfig {
    pub fn model_label(&self) -> String {
        match self {
            Self::LocalCurated { model_id } => model_id.clone(),
            Self::LocalCustom { repo, file, .. } => format!("{repo}/{file}"),
            Self::OpenaiCompatible { model, .. } => model.clone(),
        }
    }

    pub fn kind_label(&self) -> &'static str {
        match self {
            Self::LocalCurated { .. } | Self::LocalCustom { .. } => "local",
            Self::OpenaiCompatible { .. } => "openai-compatible",
        }
    }
}

/// Prompt turns derived from an action. `refine` carries the prior assistant
/// turn + the user's refinement instruction; either both fields present or
/// the option is `None`.
pub struct Turns<'a> {
    pub system: &'a str,
    pub user: &'a str,
    pub refine: Option<(&'a str, &'a str)>,
}
