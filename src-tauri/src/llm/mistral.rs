use std::time::Instant;

use mistralrs::{
    ChatCompletionChunkResponse, ChunkChoice, Delta, GgufModelBuilder, Model, RequestBuilder,
    Response, TextMessageRole,
};
use tauri::AppHandle;

use super::engine::{emit, LlmState};
use super::events::{LlmEvent, TokenKindLabel};
use super::providers::Turns;

pub struct LoadedModel {
    pub model: Model,
    /// `(repo, file)` is the cache key used by `commands::ensure_local_loaded`
    /// to decide whether the loaded model matches the requested one.
    pub repo: String,
    pub file: String,
    #[allow(dead_code)] // displayed in future status panel
    pub label: String,
    #[allow(dead_code)] // kept for future per-model device override
    pub device: &'static str,
}

pub async fn load_gguf(
    repo: &str,
    file: &str,
    tok_repo: &str,
    label: &str,
) -> Result<LoadedModel, String> {
    let model = GgufModelBuilder::new(repo, vec![file])
        .with_tok_model_id(tok_repo)
        .build()
        .await
        .map_err(|e| format!("failed to load {label}: {e}"))?;

    Ok(LoadedModel {
        model,
        repo: repo.into(),
        file: file.into(),
        label: label.into(),
        device: current_device_label(),
    })
}

pub fn current_device_label() -> &'static str {
    #[cfg(feature = "llm-cuda")]
    {
        return "cuda";
    }
    #[cfg(feature = "llm-metal")]
    {
        return "metal";
    }
    #[cfg(not(any(feature = "llm-cuda", feature = "llm-metal")))]
    {
        "cpu"
    }
}

pub async fn generate(
    app: &AppHandle,
    state: &LlmState,
    loaded: &LoadedModel,
    stream_id: &str,
    turns: Turns<'_>,
    max_tokens: u32,
) -> Result<usize, String> {
    let mut request = RequestBuilder::new()
        .add_message(TextMessageRole::System, turns.system)
        .add_message(TextMessageRole::User, turns.user)
        .set_sampler_max_len(max_tokens as usize)
        .set_sampler_temperature(0.3);
    if let Some((assistant, refine)) = turns.refine {
        request = request
            .add_message(TextMessageRole::Assistant, assistant)
            .add_message(TextMessageRole::User, refine);
    }

    let mut stream = loaded
        .model
        .stream_chat_request(request)
        .await
        .map_err(|e| format!("stream request failed: {e}"))?;

    let start = Instant::now();
    let mut index = 0usize;

    while let Some(chunk) = stream.next().await {
        if let Response::Chunk(ChatCompletionChunkResponse { choices, .. }) = chunk {
            if let Some(ChunkChoice {
                delta:
                    Delta {
                        content: Some(text),
                        ..
                    },
                ..
            }) = choices.first()
            {
                emit(
                    app,
                    state,
                    LlmEvent::Token {
                        stream_id: stream_id.into(),
                        index,
                        token_kind: TokenKindLabel::Content,
                        text: text.clone(),
                    },
                );
                index += 1;
            }
        }
    }

    let total_ms = start.elapsed().as_millis() as u64;
    let tokens_per_sec = if total_ms > 0 {
        index as f32 * 1000.0 / total_ms as f32
    } else {
        0.0
    };

    emit(
        app,
        state,
        LlmEvent::Done {
            stream_id: stream_id.into(),
            completion_tokens: index,
            total_ms,
            tokens_per_sec,
        },
    );

    Ok(index)
}
