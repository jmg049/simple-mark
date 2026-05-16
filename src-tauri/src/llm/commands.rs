use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager, State};

use super::engine::{current_device_label, emit, LlmState};
use super::events::LlmEvent;
use super::providers::{ProviderConfig, Turns};

#[derive(Deserialize)]
pub struct RunActionArgs {
    pub action: String,
    pub input: String,
    /// Active provider + model for this call. The backend keeps no
    /// configuration of its own; every call is fully specified.
    pub provider: ProviderConfig,
    /// Multi-turn refinement: prior assistant turn (full output text) and
    /// the user's refinement instruction. Both or neither.
    #[serde(default)]
    pub prior_assistant: Option<String>,
    #[serde(default)]
    pub refine: Option<String>,
}

#[tauri::command]
pub async fn llm_run_action(
    app: AppHandle,
    state: State<'_, LlmState>,
    args: RunActionArgs,
) -> Result<String, String> {
    let stream_id = state.next_id();
    let (system, user) = build_prompt(&args.action, &args.input)?;
    let refine_pair = match (args.prior_assistant.clone(), args.refine.clone()) {
        (Some(a), Some(r)) if !r.trim().is_empty() => Some((a, r)),
        _ => None,
    };
    let prompt_tokens = estimate_tokens(&system, &user, refine_pair.as_ref());
    let action_label = args.action.clone();
    let provider = args.provider.clone();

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
                action: action_label,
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
        dispatch(&app_task, &st, &id_task, &provider, turns).await;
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

fn build_prompt(action: &str, input: &str) -> Result<(String, String), String> {
    match action {
        "enrich_html" => Ok((
            "You are an expert at writing semantic HTML/CSS to enhance markdown content. \
             Return only the HTML; no commentary, no fences, no explanation."
                .into(),
            format!("Rewrite the following markdown region as styled HTML:\n\n{input}"),
        )),
        "grammar" => Ok((
            "You are a careful editor. Fix grammar, punctuation, and minor style issues \
             while preserving the author's voice and every piece of markdown formatting \
             (headings, lists, links, emphasis, citations). Return only the corrected text."
                .into(),
            format!("Correct the following:\n\n{input}"),
        )),
        "consistency" => Ok((
            "You are a careful editor focused on consistency. Normalise capitalisation \
             of acronyms, terminology, and proper nouns across the passage. Do not change \
             meaning. Preserve all markdown formatting. Return only the corrected text."
                .into(),
            format!("Normalise the following:\n\n{input}"),
        )),
        other => Err(format!("Unknown action: {other}")),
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
) {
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
            )
            .await;
        }
        ProviderConfig::LocalCustom {
            label,
            repo,
            file,
            tok_repo,
        } => {
            run_local(app, state, stream_id, repo, file, tok_repo, label, turns).await;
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
) {
    ensure_local_loaded(app, state, stream_id, repo, file, tok_repo, label).await;
    let guard = state.local_model.lock().await;
    let Some(loaded) = guard.as_ref() else {
        return; // load error already emitted
    };
    if let Err(message) = super::mistral::generate(app, state, loaded, stream_id, turns).await {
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
    match super::mistral::load_gguf(repo, file, tok_repo, label).await {
        Ok(m) => *guard = Some(m),
        Err(message) => emit_error(app, state, stream_id, "load", message),
    }
}
