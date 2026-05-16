#[cfg(feature = "llm")]
use std::panic::AssertUnwindSafe;

#[cfg(feature = "llm")]
use futures_util::FutureExt as _;
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager, State};

use super::engine::{current_device_label, emit, LlmState};
use super::events::LlmEvent;
use super::providers::{ProviderConfig, Turns};

#[derive(Deserialize)]
pub struct RunActionArgs {
    /// Human-readable skill name, used for logging only.
    pub label: String,
    /// System prompt, fully composed by the frontend skill registry.
    pub system: String,
    /// User message with {{input}} already expanded to the selected text.
    pub user: String,
    /// Active provider + model for this call. The backend keeps no
    /// configuration of its own; every call is fully specified.
    pub provider: ProviderConfig,
    /// Multi-turn refinement: prior assistant turn (full output text) and
    /// the user's refinement instruction. Both or neither.
    #[serde(default)]
    pub prior_assistant: Option<String>,
    #[serde(default)]
    pub refine: Option<String>,
    /// Hard cap on completion tokens. Prevents small models from running
    /// indefinitely when EOS instincts are weak. Frontend should always supply
    /// this; backend falls back to 1536 if absent.
    #[serde(default)]
    pub max_tokens: Option<u32>,
}

#[tauri::command]
pub async fn llm_run_action(
    app: AppHandle,
    state: State<'_, LlmState>,
    args: RunActionArgs,
) -> Result<String, String> {
    let stream_id = state.next_id();
    let system = args.system.clone();
    let user = args.user.clone();
    let refine_pair = match (args.prior_assistant.clone(), args.refine.clone()) {
        (Some(a), Some(r)) if !r.trim().is_empty() => Some((a, r)),
        _ => None,
    };
    let prompt_tokens = estimate_tokens(&system, &user, refine_pair.as_ref());
    let action_label = args.label.clone();
    let provider = args.provider.clone();
    let max_tokens = args.max_tokens;

    let app_task = app.clone();
    let id_task = stream_id.clone();
    let handle = tokio::spawn(async move {
        let st = app_task.state::<LlmState>();
        // Emit Request inside the spawn so it cannot race with the IPC
        // return value reaching the JS side.
        emit(
            &app_task,
            &st,
            LlmEvent::Request {
                stream_id: id_task.clone(),
                label: action_label,
                backend: provider.kind_label().into(),
                model: Some(provider.model_label()),
                device: current_device_label().into(),
                system: system.clone(),
                user: user.clone(),
                prompt_tokens,
            },
        );
        let turns = Turns {
            system: &system,
            user: &user,
            refine: refine_pair.as_ref().map(|(a, r)| (a.as_str(), r.as_str())),
        };
        dispatch(&app_task, &st, &id_task, &provider, turns, max_tokens).await;
        st.active.lock().await.remove(&id_task);
    });
    state.active.lock().await.insert(stream_id.clone(), handle);

    Ok(stream_id)
}

#[tauri::command]
pub async fn llm_cancel(
    app: AppHandle,
    state: State<'_, LlmState>,
    stream_id: String,
) -> Result<(), String> {
    let removed = state.active.lock().await.remove(&stream_id);
    if let Some(handle) = removed {
        handle.abort();
        emit(
            &app,
            &state,
            LlmEvent::Cancelled {
                stream_id,
                partial_tokens: 0,
            },
        );
    }
    Ok(())
}

#[derive(Serialize)]
pub struct LlmStatus {
    pub feature_enabled: bool,
    pub backend: String,
    pub device: String,
    pub loaded_local_repo: Option<String>,
    pub loaded_local_file: Option<String>,
}

#[tauri::command]
pub async fn llm_status(state: State<'_, LlmState>) -> Result<LlmStatus, String> {
    #[cfg(feature = "llm")]
    let (loaded_repo, loaded_file) = {
        let guard = state.local_model.lock().await;
        match guard.as_ref() {
            Some(m) => (Some(m.repo.clone()), Some(m.file.clone())),
            None => (None, None),
        }
    };
    #[cfg(not(feature = "llm"))]
    let (loaded_repo, loaded_file) = {
        let _ = &state;
        (None, None)
    };
    Ok(LlmStatus {
        feature_enabled: cfg!(feature = "llm"),
        backend: if cfg!(feature = "llm") {
            "mistralrs+http"
        } else {
            "http-only"
        }
        .into(),
        device: current_device_label().into(),
        loaded_local_repo: loaded_repo,
        loaded_local_file: loaded_file,
    })
}

#[tauri::command]
pub fn llm_curated_models() -> Vec<super::models::ModelInfo> {
    super::models::MODELS.to_vec()
}

#[derive(Deserialize)]
pub struct TestProviderArgs {
    pub base_url: String,
    pub api_key: Option<String>,
}

#[derive(Serialize)]
pub struct TestProviderResp {
    pub ok: bool,
    pub models: Vec<String>,
    pub error: Option<String>,
}

#[tauri::command]
pub async fn llm_test_provider(args: TestProviderArgs) -> Result<TestProviderResp, String> {
    match super::openai::list_models(&args.base_url, args.api_key.as_deref()).await {
        Ok(models) => Ok(TestProviderResp {
            ok: true,
            models,
            error: None,
        }),
        Err(e) => Ok(TestProviderResp {
            ok: false,
            models: vec![],
            error: Some(e),
        }),
    }
}

fn estimate_tokens(system: &str, user: &str, refine: Option<&(String, String)>) -> usize {
    let mut total = system.len() + user.len();
    if let Some((a, r)) = refine {
        total += a.len() + r.len();
    }
    total.div_ceil(4)
}

async fn dispatch(
    app: &AppHandle,
    state: &LlmState,
    stream_id: &str,
    provider: &ProviderConfig,
    turns: Turns<'_>,
    max_tokens: Option<u32>,
) {
    let max_tokens = max_tokens.unwrap_or(1536);
    match provider {
        ProviderConfig::OpenaiCompatible {
            base_url,
            api_key,
            model,
            ..
        } => {
            if let Err(message) = super::openai::generate(
                app,
                state,
                base_url,
                api_key.as_deref(),
                model,
                stream_id,
                turns,
                max_tokens,
            )
            .await
            {
                emit(
                    app,
                    state,
                    LlmEvent::Error {
                        stream_id: stream_id.into(),
                        stage: "generate".into(),
                        message,
                    },
                );
            }
        }
        ProviderConfig::LocalCurated { model_id } => {
            let Some(info) = super::models::find(model_id) else {
                emit_error(
                    app,
                    state,
                    stream_id,
                    "lookup",
                    format!("unknown curated model id: {model_id}"),
                );
                return;
            };
            run_local(
                app,
                state,
                stream_id,
                info.repo,
                info.file,
                info.tok_repo,
                info.label,
                turns,
                max_tokens,
            )
            .await;
        }
        ProviderConfig::LocalCustom {
            label,
            repo,
            file,
            tok_repo,
        } => {
            run_local(
                app, state, stream_id, repo, file, tok_repo, label, turns, max_tokens,
            )
            .await;
        }
    }
}

fn emit_error(app: &AppHandle, state: &LlmState, stream_id: &str, stage: &str, message: String) {
    emit(
        app,
        state,
        LlmEvent::Error {
            stream_id: stream_id.into(),
            stage: stage.into(),
            message,
        },
    );
}

#[cfg(feature = "llm")]
#[allow(clippy::too_many_arguments)] // explicit spec; refactoring to a struct adds noise here
async fn run_local(
    app: &AppHandle,
    state: &LlmState,
    stream_id: &str,
    repo: &str,
    file: &str,
    tok_repo: &str,
    label: &str,
    turns: Turns<'_>,
    max_tokens: u32,
) {
    ensure_local_loaded(app, state, stream_id, repo, file, tok_repo, label).await;
    let guard = state.local_model.lock().await;
    let Some(loaded) = guard.as_ref() else {
        return; // load error already emitted
    };
    if let Err(message) =
        super::mistral::generate(app, state, loaded, stream_id, turns, max_tokens).await
    {
        emit_error(app, state, stream_id, "generate", message);
    }
}

#[cfg(not(feature = "llm"))]
#[allow(clippy::too_many_arguments)]
async fn run_local(
    app: &AppHandle,
    state: &LlmState,
    stream_id: &str,
    _repo: &str,
    _file: &str,
    _tok_repo: &str,
    _label: &str,
    _turns: Turns<'_>,
    _max_tokens: u32,
) {
    emit_error(
        app,
        state,
        stream_id,
        "load",
        "Local models require building with --features llm (or llm-cuda / llm-metal).".into(),
    );
}

#[cfg(feature = "llm")]
#[allow(clippy::too_many_arguments)]
async fn ensure_local_loaded(
    app: &AppHandle,
    state: &LlmState,
    stream_id: &str,
    repo: &str,
    file: &str,
    tok_repo: &str,
    label: &str,
) {
    let mut guard = state.local_model.lock().await;
    if guard
        .as_ref()
        .is_some_and(|m| m.repo == repo && m.file == file)
    {
        return; // already loaded
    }
    *guard = None; // drop previous to free memory before downloading new

    emit(
        app,
        state,
        LlmEvent::Loading {
            stream_id: stream_id.into(),
            message: format!("Loading {label} from {repo} (downloads on first use, cached after).",),
        },
    );
    // Wrap in catch_unwind: mistralrs may panic on unknown GGUF architectures
    // rather than returning Err. Convert such panics into a visible error event.
    let result = AssertUnwindSafe(super::mistral::load_gguf(repo, file, tok_repo, label))
        .catch_unwind()
        .await;
    match result {
        Ok(Ok(m)) => *guard = Some(m),
        Ok(Err(message)) => emit_error(app, state, stream_id, "load", message),
        Err(_panic) => emit_error(
            app,
            state,
            stream_id,
            "load",
            format!("Failed to load {label}: unsupported architecture or corrupt file. Check that the GGUF is compatible with this version of simple-mark."),
        ),
    }
}
