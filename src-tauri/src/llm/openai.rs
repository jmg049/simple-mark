use std::time::Instant;

use futures_util::StreamExt;
use reqwest::Client;
use serde::Deserialize;
use serde_json::json;
use tauri::AppHandle;
use tokio::io::AsyncBufReadExt;

use super::engine::{emit, LlmState};
use super::events::{LlmEvent, TokenKindLabel};
use super::providers::Turns;

#[derive(Deserialize)]
struct ChunkDelta {
    content: Option<String>,
    /// DeepSeek / Qwen R1 / some Ollama models emit chain-of-thought here.
    #[serde(default)]
    reasoning_content: Option<String>,
    /// Anthropic-style alternative spelling some endpoints use.
    #[serde(default)]
    thinking: Option<String>,
}

#[derive(Deserialize)]
struct ChunkChoice {
    delta: ChunkDelta,
}

#[derive(Deserialize)]
struct StreamChunk {
    choices: Vec<ChunkChoice>,
}

#[allow(clippy::too_many_arguments)]
pub async fn generate(
    app: &AppHandle,
    state: &LlmState,
    base_url: &str,
    api_key: Option<&str>,
    model: &str,
    stream_id: &str,
    turns: Turns<'_>,
    max_tokens: u32,
) -> Result<usize, String> {
    let url = format!(
        "{}/v1/chat/completions",
        base_url.trim_end_matches('/').trim_end_matches("/v1")
    );

    let mut messages = vec![
        json!({"role": "system", "content": turns.system}),
        json!({"role": "user", "content": turns.user}),
    ];
    if let Some((assistant, refine)) = turns.refine {
        messages.push(json!({"role": "assistant", "content": assistant}));
        messages.push(json!({"role": "user", "content": refine}));
    }

    let body = json!({
        "model": model,
        "messages": messages,
        "stream": true,
        "max_tokens": max_tokens,
        "temperature": 0.3,
    });

    let client = Client::builder()
        .build()
        .map_err(|e| format!("HTTP client init failed: {e}"))?;
    let mut req = client.post(&url).json(&body);
    if let Some(key) = api_key {
        if !key.is_empty() {
            req = req.bearer_auth(key);
        }
    }

    let resp = req
        .send()
        .await
        .map_err(|e| format!("request failed: {e}"))?;
    if !resp.status().is_success() {
        let status = resp.status();
        let text = resp.text().await.unwrap_or_default();
        return Err(format!("HTTP {status}: {text}"));
    }

    let stream = resp
        .bytes_stream()
        .map(|r| r.map_err(std::io::Error::other));
    let reader = tokio_util::io::StreamReader::new(stream);
    let mut lines = reader.lines();

    let start = Instant::now();
    let mut index = 0usize;

    while let Ok(Some(line)) = lines.next_line().await {
        let line = line.trim();
        if line.is_empty() {
            continue;
        }
        let Some(data) = line
            .strip_prefix("data: ")
            .or_else(|| line.strip_prefix("data:"))
        else {
            continue;
        };
        let data = data.trim();
        if data == "[DONE]" {
            break;
        }
        let chunk: StreamChunk = match serde_json::from_str(data) {
            Ok(c) => c,
            Err(_) => continue, // ignore unparseable lines (e.g. keepalives)
        };
        for choice in chunk.choices {
            // Reasoning first so the panel can render chain-of-thought
            // ahead of the final answer.
            let reasoning = choice
                .delta
                .reasoning_content
                .or(choice.delta.thinking)
                .filter(|s| !s.is_empty());
            if let Some(text) = reasoning {
                emit(
                    app,
                    state,
                    LlmEvent::Token {
                        stream_id: stream_id.into(),
                        index,
                        token_kind: TokenKindLabel::Reasoning,
                        text,
                    },
                );
                index += 1;
            }
            if let Some(text) = choice.delta.content.filter(|s| !s.is_empty()) {
                emit(
                    app,
                    state,
                    LlmEvent::Token {
                        stream_id: stream_id.into(),
                        index,
                        token_kind: TokenKindLabel::Content,
                        text,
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

/// `GET <base_url>/v1/models` for the provider-edit "test connection"
/// button. Returns the model ids the endpoint advertises.
pub async fn list_models(base_url: &str, api_key: Option<&str>) -> Result<Vec<String>, String> {
    #[derive(Deserialize)]
    struct ModelsResp {
        data: Vec<ModelEntry>,
    }
    #[derive(Deserialize)]
    struct ModelEntry {
        id: String,
    }

    let url = format!(
        "{}/v1/models",
        base_url.trim_end_matches('/').trim_end_matches("/v1")
    );
    let client = Client::builder()
        .build()
        .map_err(|e| format!("HTTP client init failed: {e}"))?;
    let mut req = client.get(&url);
    if let Some(key) = api_key {
        if !key.is_empty() {
            req = req.bearer_auth(key);
        }
    }
    let resp = req
        .send()
        .await
        .map_err(|e| format!("request failed: {e}"))?;
    if !resp.status().is_success() {
        // Some endpoints (Ollama on older versions) don't implement /v1/models
        // but the chat endpoint still works. Surface a soft error so the UI
        // can tell the user "couldn't list, you'll need to type the model
        // name manually".
        return Err(format!("HTTP {} from /v1/models", resp.status()));
    }
    let parsed: ModelsResp = resp
        .json()
        .await
        .map_err(|e| format!("parse failed: {e}"))?;
    Ok(parsed.data.into_iter().map(|m| m.id).collect())
}
