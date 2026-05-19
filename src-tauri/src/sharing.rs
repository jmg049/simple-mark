// Only compiled when the `sharing` feature is enabled.
// Phase 1: internet document handoff via iroh 0.98 (QUIC + n0 relay/DNS).
// Phase 2 (MVP, this batch): live CRDT sessions via diamond-types over a
// bi-directional stream opened immediately after the one-shot handoff.

use std::collections::{HashMap, VecDeque};
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex as StdMutex};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

use diamond_types::list::{encoding::EncodeOptions, ListCRDT};
use iroh::{endpoint::presets, Endpoint, EndpointAddr, EndpointId, SecretKey};
use mdns_sd::{ServiceDaemon, ServiceEvent, ServiceInfo};
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, Manager};
use tokio::sync::{mpsc, oneshot, Mutex};

// ---------------------------------------------------------------------------
// mDNS / DNS-SD constants
// ---------------------------------------------------------------------------

/// Service type advertised on the local network for simple-mark peers.
/// Uses the unregistered `_simplemark._tcp.local.` domain — pure-Rust
/// `mdns-sd` requires the trailing dot.
const MDNS_SERVICE_TYPE: &str = "_simplemark._tcp.local.";
/// Placeholder port number — the actual iroh transport uses its own QUIC
/// socket and is dialled by NodeId, not by an mDNS host:port pair. The port
/// must still be non-zero to satisfy mdns-sd; we publish 1 as a sentinel.
const MDNS_PORT: u16 = 1;

const ALPN: &[u8] = b"simplemark/transfer/1";
const MAX_DOC_BYTES: usize = 50 * 1024 * 1024;
const MAX_OP_BYTES: u32 = 8 * 1024 * 1024; // per CRDT op frame
const SEND_TIMEOUT: Duration = Duration::from_secs(300);
const RECV_TIMEOUT: Duration = Duration::from_secs(120); // covers connect + decision wait
const DECISION_TIMEOUT: Duration = Duration::from_secs(60);

const RATE_LIMIT_WINDOW: Duration = Duration::from_secs(120); // 2-minute sliding window
const RATE_LIMIT_MAX: usize = 5; // > 5 within the window → rate-limited
const AUTO_BLOCK_AFTER: usize = 15; // ≥ 15 attempts → automatically blocked

// ---------------------------------------------------------------------------
// Pet-name wordlists — deterministic human-readable alias derived from EndpointId.
// 128 × 128 = 16 384 unique names across peers.
// ---------------------------------------------------------------------------

static ADJECTIVES: &[&str] = &[
    "amber", "ancient", "arctic", "ashen", "azure", "bare", "bold", "brave", "brisk", "broad",
    "calm", "clean", "clear", "clever", "cold", "cool", "coral", "crisp", "cyan", "dark", "dawn",
    "deep", "dim", "dry", "dusk", "dusty", "early", "even", "fair", "faint", "fast", "fine",
    "firm", "fleet", "free", "fresh", "full", "gilt", "gold", "good", "grand", "gray", "green",
    "grim", "hard", "hazy", "high", "hollow", "iron", "jade", "just", "keen", "kind", "late",
    "lean", "light", "live", "lone", "long", "lost", "loud", "low", "mild", "misty", "near",
    "neat", "new", "nice", "noble", "north", "odd", "open", "pale", "pink", "plain", "pure",
    "quiet", "rare", "raw", "real", "red", "rich", "rough", "round", "royal", "safe", "sage",
    "salt", "sharp", "short", "silent", "slim", "slow", "small", "smart", "soft", "solid", "still",
    "stone", "strong", "sure", "swift", "tall", "thick", "thin", "tidal", "tight", "true", "vast",
    "warm", "west", "wide", "wild", "wise", "young", "blue", "teal", "bronze", "cedar", "chalk",
    "ember", "flint", "frost", "grove", "ivory", "lunar", "maple", "slate",
];

static NOUNS: &[&str] = &[
    "arc", "ash", "bay", "beam", "bell", "blade", "blaze", "bloom", "bolt", "bond", "brook",
    "brush", "cape", "cave", "claw", "clay", "cliff", "cloud", "coast", "cog", "coil", "crest",
    "crown", "dale", "dash", "deck", "den", "depth", "dock", "dome", "door", "drift", "drop",
    "dune", "edge", "fall", "fern", "field", "fire", "flag", "flame", "flare", "fleet", "flow",
    "foam", "fold", "forge", "form", "gale", "gate", "glade", "glow", "grain", "grove", "gulf",
    "hand", "hatch", "heath", "helm", "hill", "hold", "hook", "hull", "isle", "key", "knot",
    "lake", "lark", "leaf", "lens", "link", "lock", "loop", "marsh", "mast", "maze", "mill",
    "mist", "moon", "mount", "nook", "oak", "orb", "path", "peak", "pine", "plain", "pool", "port",
    "pulse", "rail", "rift", "rim", "rise", "road", "rock", "root", "rope", "sage", "sand", "seed",
    "shade", "shore", "sky", "slate", "snow", "spark", "spire", "star", "stem", "stone", "storm",
    "stream", "surge", "thorn", "tide", "torch", "trail", "vale", "veil", "vein", "wake", "wave",
    "web", "well", "wheel", "wind", "wire",
];

/// Stable human-readable alias for a peer, derived from the first two bytes of
/// their EndpointId. Same node always produces the same name.
pub fn pet_name_for(id: &EndpointId) -> String {
    let b = id.as_bytes();
    let adj = ADJECTIVES[(b[0] as usize) % ADJECTIVES.len()];
    let noun = NOUNS[(b[1] as usize) % NOUNS.len()];
    format!("{adj}-{noun}")
}

// ---------------------------------------------------------------------------
// Persistent config (display name) and secret key storage
// ---------------------------------------------------------------------------

#[derive(Serialize, Deserialize, Default)]
struct SharingConfig {
    display_name: Option<String>,
}

fn config_path(data_dir: &Path) -> PathBuf {
    data_dir.join("sharing.json")
}

fn load_config(data_dir: &Path) -> SharingConfig {
    std::fs::read_to_string(config_path(data_dir))
        .ok()
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or_default()
}

fn save_config(data_dir: &Path, config: &SharingConfig) -> Result<(), String> {
    std::fs::create_dir_all(data_dir).map_err(|e| e.to_string())?;
    let s = serde_json::to_string_pretty(config).map_err(|e| e.to_string())?;
    std::fs::write(config_path(data_dir), s).map_err(|e| e.to_string())
}

fn load_or_generate_secret_key(data_dir: &Path) -> Result<SecretKey, String> {
    let path = data_dir.join("node.key");
    if let Ok(bytes) = std::fs::read(&path) {
        let arr: [u8; 32] = bytes
            .try_into()
            .map_err(|_| "node.key is corrupt (wrong size)".to_string())?;
        return Ok(SecretKey::from_bytes(&arr));
    }
    let key = SecretKey::generate();
    std::fs::create_dir_all(data_dir).map_err(|e| e.to_string())?;
    std::fs::write(&path, key.to_bytes()).map_err(|e| e.to_string())?;
    Ok(key)
}

// ---------------------------------------------------------------------------
// Block list — persisted to {data_dir}/block_list.json
// ---------------------------------------------------------------------------

#[derive(Serialize, Deserialize, Clone)]
pub struct BlockedPeer {
    pub peer_id: String,
    pub peer_name: String,
    pub blocked_at: u64, // unix seconds
}

fn block_list_path(data_dir: &Path) -> PathBuf {
    data_dir.join("block_list.json")
}

fn load_block_list(data_dir: &Path) -> HashMap<String, BlockedPeer> {
    std::fs::read_to_string(block_list_path(data_dir))
        .ok()
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or_default()
}

fn save_block_list(data_dir: &Path, list: &HashMap<String, BlockedPeer>) -> Result<(), String> {
    std::fs::create_dir_all(data_dir).map_err(|e| e.to_string())?;
    let s = serde_json::to_string_pretty(list).map_err(|e| e.to_string())?;
    std::fs::write(block_list_path(data_dir), s).map_err(|e| e.to_string())
}

fn unix_now() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs()
}

// ---------------------------------------------------------------------------
// In-memory rate limiter — sliding window per peer
// ---------------------------------------------------------------------------

struct RateLimiter {
    attempts: HashMap<String, VecDeque<Instant>>,
}

impl RateLimiter {
    fn new() -> Self {
        Self {
            attempts: HashMap::new(),
        }
    }

    /// Returns `(is_rate_limited, should_auto_block)`.
    fn check_and_record(&mut self, peer_id: &str) -> (bool, bool) {
        let now = Instant::now();
        let q = self.attempts.entry(peer_id.to_string()).or_default();

        while let Some(&front) = q.front() {
            if now.duration_since(front) > RATE_LIMIT_WINDOW {
                q.pop_front();
            } else {
                break;
            }
        }

        q.push_back(now);
        let count = q.len();
        (count > RATE_LIMIT_MAX, count >= AUTO_BLOCK_AFTER)
    }
}

// ---------------------------------------------------------------------------
// Pending connection — oneshot resolved by accept_connection / deny_connection
// ---------------------------------------------------------------------------

enum Decision {
    Accept,
    Deny,
    Block,
}

struct PendingDecision {
    peer_id: String,
    tx: oneshot::Sender<Decision>,
}

// ---------------------------------------------------------------------------
// Managed state
// ---------------------------------------------------------------------------

pub struct ShareState {
    pub data_dir: PathBuf,
    endpoint: Mutex<Option<Arc<Endpoint>>>,
    active_task: Mutex<Option<tokio::task::JoinHandle<()>>>,
    /// At most one connection waiting for user approval at a time.
    pending_decision: Mutex<Option<PendingDecision>>,
    block_list: Mutex<HashMap<String, BlockedPeer>>,
    rate_limiter: Mutex<RateLimiter>,
    mdns: StdMutex<MdnsHandle>,
    sessions: Mutex<HashMap<String, Arc<Mutex<Session>>>>,
}

impl ShareState {
    pub fn new(data_dir: PathBuf) -> Self {
        let block_list = load_block_list(&data_dir);
        Self {
            data_dir,
            endpoint: Mutex::new(None),
            active_task: Mutex::new(None),
            pending_decision: Mutex::new(None),
            block_list: Mutex::new(block_list),
            rate_limiter: Mutex::new(RateLimiter::new()),
            mdns: StdMutex::new(MdnsHandle::new()),
            sessions: Mutex::new(HashMap::new()),
        }
    }
}

// ---------------------------------------------------------------------------
// CRDT Session — one per peer-pair-per-document. Holds the diamond-types
// document and a back-channel queue of outbound op frames.
//
// MVP scope:
//   - Two-peer only. No fan-out.
//   - No reconnect / catch-up: closing the connection ends the session.
//   - Concurrent local typing + inbound remote op can diverge for the writer
//     because we replace the textarea value wholesale. Documented as a
//     known limitation; convergence happens once both sides stop typing.
//   - Diff against `last_content` uses common-prefix/common-suffix only.
//     A burst of local edits that crosses a moved region collapses to a
//     single insert/delete pair; this still produces correct convergence
//     but may produce sub-optimal CRDT history.
// ---------------------------------------------------------------------------

#[allow(dead_code)]
struct Session {
    /// Diamond-types document. Initialised from the seed content on both peers.
    crdt: ListCRDT,
    /// Local agent id inside `crdt` (derived from our own EndpointId).
    agent_id: diamond_types::AgentId,
    /// Last content we know both sides agree on (post-merge, post-local-apply).
    /// Used to compute the diff against the next local push.
    last_content: String,
    /// Outbound op queue. The session task drains this onto the wire.
    /// `None` after `end_session` / connection drop.
    outbound: Option<mpsc::UnboundedSender<SessionFrame>>,
    /// Pretty info for the frontend.
    peer_id: String,
    peer_name: String,
}

#[derive(Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "snake_case")]
enum SessionFrame {
    /// Diamond-types `encode_from` delta bytes.
    Op { delta: Vec<u8> },
    /// Graceful shutdown.
    Bye,
}

/// Compute (prefix_len, suffix_len) such that
/// `old[..prefix_len] == new[..prefix_len]` and
/// `old[old.len()-suffix_len..] == new[new.len()-suffix_len..]`,
/// with the two ranges not overlapping in either string.
/// All counts are in **chars**, not bytes — diamond-types positions are char
/// offsets. Returns `(prefix_chars, suffix_chars, removed_chars, inserted_str)`.
fn char_diff(old: &str, new: &str) -> (usize, usize, usize, String) {
    let o: Vec<char> = old.chars().collect();
    let n: Vec<char> = new.chars().collect();
    let mut prefix = 0usize;
    while prefix < o.len() && prefix < n.len() && o[prefix] == n[prefix] {
        prefix += 1;
    }
    let mut suffix = 0usize;
    while suffix < o.len() - prefix
        && suffix < n.len() - prefix
        && o[o.len() - 1 - suffix] == n[n.len() - 1 - suffix]
    {
        suffix += 1;
    }
    let removed = o.len() - prefix - suffix;
    let inserted: String = n[prefix..n.len() - suffix].iter().collect();
    (prefix, suffix, removed, inserted)
}

fn encode_oplog_from(crdt: &ListCRDT, from: &[usize]) -> Vec<u8> {
    crdt.oplog.encode_from(EncodeOptions::default(), from)
}

fn current_content(crdt: &ListCRDT) -> String {
    crdt.branch.content().to_string()
}

/// Apply the local-change diff to the CRDT and return the delta-encoded ops
/// to broadcast. `last_content` is updated in place to the new content.
fn apply_local_and_encode(
    crdt: &mut ListCRDT,
    agent: diamond_types::AgentId,
    last_content: &mut String,
    new_content: &str,
) -> Option<Vec<u8>> {
    if new_content == last_content {
        return None;
    }
    let version_before = crdt.oplog.local_version();
    let (prefix, _suffix, removed, inserted) = char_diff(last_content, new_content);
    // Delete first so the insert position is well-defined.
    if removed > 0 {
        crdt.delete(agent, prefix..prefix + removed);
    }
    if !inserted.is_empty() {
        crdt.insert(agent, prefix, &inserted);
    }
    *last_content = new_content.to_string();
    Some(encode_oplog_from(crdt, &version_before))
}

/// Read a u32-BE length-prefixed frame from a recv stream. Returns Ok(None)
/// on clean EOF, Err on any other error.
async fn read_frame<S>(stream: &mut S) -> Result<Option<Vec<u8>>, String>
where
    S: tokio::io::AsyncReadExt + Unpin,
{
    let mut len_buf = [0u8; 4];
    match stream.read_exact(&mut len_buf).await {
        Ok(_) => {}
        Err(e) if e.kind() == std::io::ErrorKind::UnexpectedEof => return Ok(None),
        Err(e) => return Err(format!("read frame len: {e}")),
    }
    let len = u32::from_be_bytes(len_buf);
    if len > MAX_OP_BYTES {
        return Err(format!("frame too large: {len}"));
    }
    let mut buf = vec![0u8; len as usize];
    stream
        .read_exact(&mut buf)
        .await
        .map_err(|e| format!("read frame body: {e}"))?;
    Ok(Some(buf))
}

async fn write_frame<S>(stream: &mut S, bytes: &[u8]) -> Result<(), String>
where
    S: tokio::io::AsyncWriteExt + Unpin,
{
    let len = bytes.len() as u32;
    stream
        .write_all(&len.to_be_bytes())
        .await
        .map_err(|e| format!("write frame len: {e}"))?;
    stream
        .write_all(bytes)
        .await
        .map_err(|e| format!("write frame body: {e}"))?;
    Ok(())
}

#[derive(Serialize, Clone)]
pub struct SessionStartedEvent {
    pub session_id: String,
    pub peer_id: String,
    pub peer_name: String,
    /// "sender" — we initiated the share; or "receiver" — we received it.
    pub role: String,
}

#[derive(Serialize, Clone)]
pub struct RemoteEditEvent {
    pub session_id: String,
    pub content: String,
}

#[derive(Serialize, Clone)]
pub struct SessionEndedEvent {
    pub session_id: String,
    pub reason: String,
}

/// Bridges one bi-di stream onto a Session. Reads inbound frames, applies CRDT
/// ops, emits `share-remote-edit`; pulls outbound frames from the mpsc and
/// writes them.
async fn run_session_task(
    app: AppHandle,
    session_id: String,
    session: Arc<Mutex<Session>>,
    mut send: iroh::endpoint::SendStream,
    mut recv: iroh::endpoint::RecvStream,
    mut out_rx: mpsc::UnboundedReceiver<SessionFrame>,
) {
    #[allow(unused_assignments)]
    let mut closed_reason = "closed".to_string();
    loop {
        tokio::select! {
            // Inbound: read frames from peer, decode, apply, emit content.
            frame = read_frame(&mut recv) => {
                match frame {
                    Ok(Some(bytes)) => {
                        let parsed: Result<SessionFrame, _> = serde_json::from_slice(&bytes);
                        match parsed {
                            Ok(SessionFrame::Op { delta }) => {
                                // Empty deltas are used as a "hello" handshake
                                // (open_bi requires the opener to write first).
                                if delta.is_empty() { continue; }
                                let new_content = {
                                    let mut s = session.lock().await;
                                    if let Err(e) = s.crdt.merge_data_and_ff(&delta) {
                                        eprintln!("[sharing] crdt merge error: {e:?}");
                                        continue;
                                    }
                                    let c = current_content(&s.crdt);
                                    s.last_content = c.clone();
                                    c
                                };
                                let _ = app.emit("share-remote-edit", RemoteEditEvent {
                                    session_id: session_id.clone(),
                                    content: new_content,
                                });
                            }
                            Ok(SessionFrame::Bye) => {
                                closed_reason = "peer_left".into();
                                break;
                            }
                            Err(e) => {
                                eprintln!("[sharing] session frame decode: {e}");
                            }
                        }
                    }
                    Ok(None) => { closed_reason = "peer_disconnected".into(); break; }
                    Err(e) => {
                        eprintln!("[sharing] session read: {e}");
                        closed_reason = "transport_error".into();
                        break;
                    }
                }
            }
            // Outbound: drain the mpsc, write to peer.
            maybe_out = out_rx.recv() => {
                match maybe_out {
                    Some(frame) => {
                        let json = match serde_json::to_vec(&frame) {
                            Ok(j) => j,
                            Err(e) => { eprintln!("[sharing] encode frame: {e}"); continue; }
                        };
                        if let Err(e) = write_frame(&mut send, &json).await {
                            eprintln!("[sharing] session write: {e}");
                            closed_reason = "transport_error".into();
                            break;
                        }
                        // Best-effort: graceful end after a Bye.
                        if matches!(frame, SessionFrame::Bye) {
                            closed_reason = "local_left".into();
                            break;
                        }
                    }
                    None => { closed_reason = "local_left".into(); break; }
                }
            }
        }
    }

    // Tear down: drop session entry, mark outbound closed.
    {
        let mut s = session.lock().await;
        s.outbound = None;
    }
    let ss: tauri::State<'_, ShareState> = app.state();
    ss.sessions.lock().await.remove(&session_id);
    let _ = send.finish();
    let _ = app.emit(
        "share-session-ended",
        SessionEndedEvent {
            session_id,
            reason: closed_reason,
        },
    );
}

fn agent_name_from_id(id: &EndpointId) -> String {
    // Diamond-types just needs a stable, unique string per peer. The full
    // EndpointId (hex) is fine and ensures no collisions between agents.
    id.to_string()
}

async fn get_or_init_endpoint(state: &ShareState) -> Result<Arc<Endpoint>, String> {
    let mut guard = state.endpoint.lock().await;
    if let Some(ep) = guard.as_ref() {
        return Ok(ep.clone());
    }
    let secret_key = load_or_generate_secret_key(&state.data_dir)?;
    let ep = Endpoint::builder(presets::N0)
        .secret_key(secret_key)
        .alpns(vec![ALPN.to_vec()])
        .bind()
        .await
        .map_err(|e| format!("failed to bind iroh endpoint: {e}"))?;
    let ep = Arc::new(ep);
    *guard = Some(ep.clone());
    Ok(ep)
}

// ---------------------------------------------------------------------------
// Wire protocol
//
// Sender always opens a unidirectional stream and writes a SenderMessage.
// Receiver reads it; the `type` tag tells it whether the transfer was
// accepted or rejected (and why).  This removes any need to parse QUIC
// close codes on the receiver side.
// ---------------------------------------------------------------------------

#[derive(Serialize, Deserialize)]
#[serde(tag = "type")]
enum SenderMessage {
    Accepted {
        filename: String,
        content: String,
        sender_id: String,
        sender_name: String,
    },
    Rejected {
        /// "denied" | "blocked" | "rate_limited" | "busy" | "timeout"
        reason: String,
    },
}

// ---------------------------------------------------------------------------
// Events pushed to the frontend
// ---------------------------------------------------------------------------

#[derive(Serialize, Clone)]
pub struct ShareStatusEvent {
    pub status: String,
    pub message: Option<String>,
    pub peer_id: Option<String>,
}

/// Emitted when a peer is awaiting accept/deny from the user.
#[derive(Serialize, Clone)]
pub struct ConnectionRequestEvent {
    pub peer_id: String,
    pub peer_id_short: String,
    pub pet_name: String,
}

/// Emitted when a peer is automatically blocked.
#[derive(Serialize, Clone)]
pub struct AutoBlockedEvent {
    pub peer_id: String,
    pub peer_name: String,
}

// ---------------------------------------------------------------------------
// Tauri commands — identity
// ---------------------------------------------------------------------------

#[derive(Serialize)]
pub struct NodeIdentity {
    pub endpoint_id: String,
    pub endpoint_id_short: String,
    pub pet_name: String,
    pub display_name: Option<String>,
}

#[tauri::command]
pub async fn get_node_identity(
    state: tauri::State<'_, ShareState>,
) -> Result<NodeIdentity, String> {
    let ep = get_or_init_endpoint(&state).await?;
    let id = ep.id();
    let id_str = id.to_string();
    let short = id_str.chars().take(8).collect::<String>();
    let pet = pet_name_for(&id);
    let config = load_config(&state.data_dir);
    Ok(NodeIdentity {
        endpoint_id: id_str,
        endpoint_id_short: short,
        pet_name: pet,
        display_name: config.display_name,
    })
}

#[tauri::command]
pub async fn set_display_name(
    state: tauri::State<'_, ShareState>,
    name: String,
) -> Result<(), String> {
    let trimmed = name.trim().to_string();
    let mut config = load_config(&state.data_dir);
    config.display_name = if trimmed.is_empty() {
        None
    } else {
        Some(trimmed)
    };
    save_config(&state.data_dir, &config)
}

// ---------------------------------------------------------------------------
// Tauri commands — block list management
// ---------------------------------------------------------------------------

#[tauri::command]
pub async fn get_block_list(
    state: tauri::State<'_, ShareState>,
) -> Result<Vec<BlockedPeer>, String> {
    let list = state.block_list.lock().await;
    let mut peers: Vec<BlockedPeer> = list.values().cloned().collect();
    peers.sort_by(|a, b| b.blocked_at.cmp(&a.blocked_at));
    Ok(peers)
}

#[tauri::command]
pub async fn block_peer(
    app: AppHandle,
    state: tauri::State<'_, ShareState>,
    peer_id: String,
    peer_name: Option<String>,
) -> Result<(), String> {
    let name = peer_name.unwrap_or_else(|| {
        peer_id
            .parse::<EndpointId>()
            .map(|id| pet_name_for(&id))
            .unwrap_or_else(|_| peer_id.chars().take(8).collect())
    });
    let entry = BlockedPeer {
        peer_id: peer_id.clone(),
        peer_name: name,
        blocked_at: unix_now(),
    };
    {
        let mut list = state.block_list.lock().await;
        list.insert(peer_id.clone(), entry);
        save_block_list(&state.data_dir, &list)?;
    }
    // If this peer currently has a pending decision, resolve it as Block.
    let mut pd = state.pending_decision.lock().await;
    if let Some(p) = pd.take() {
        if p.peer_id == peer_id {
            let _ = p.tx.send(Decision::Block);
        } else {
            *pd = Some(p);
        }
    }
    let _ = app.emit("block-list-changed", ());
    Ok(())
}

#[tauri::command]
pub async fn unblock_peer(
    app: AppHandle,
    state: tauri::State<'_, ShareState>,
    peer_id: String,
) -> Result<(), String> {
    let mut list = state.block_list.lock().await;
    list.remove(&peer_id);
    save_block_list(&state.data_dir, &list)?;
    drop(list);
    let _ = app.emit("block-list-changed", ());
    Ok(())
}

// ---------------------------------------------------------------------------
// Tauri commands — connection accept / deny
// ---------------------------------------------------------------------------

#[tauri::command]
pub async fn accept_connection(
    state: tauri::State<'_, ShareState>,
    peer_id: String,
) -> Result<(), String> {
    let mut pd = state.pending_decision.lock().await;
    if let Some(p) = pd.take() {
        if p.peer_id == peer_id {
            let _ = p.tx.send(Decision::Accept);
            return Ok(());
        }
        *pd = Some(p);
    }
    Err("no pending connection for that peer".to_string())
}

#[tauri::command]
pub async fn deny_connection(
    state: tauri::State<'_, ShareState>,
    peer_id: String,
    and_block: bool,
) -> Result<(), String> {
    let mut pd = state.pending_decision.lock().await;
    if let Some(p) = pd.take() {
        if p.peer_id == peer_id {
            let decision = if and_block {
                Decision::Block
            } else {
                Decision::Deny
            };
            let _ = p.tx.send(decision);
            return Ok(());
        }
        *pd = Some(p);
    }
    Err("no pending connection for that peer".to_string())
}

// ---------------------------------------------------------------------------
// Tauri command — share document
// ---------------------------------------------------------------------------

#[tauri::command]
pub async fn share_document_start(
    app: AppHandle,
    state: tauri::State<'_, ShareState>,
    content: String,
    filename: String,
) -> Result<String, String> {
    let ep = get_or_init_endpoint(&state).await?;

    let id = ep.id();
    let config = load_config(&state.data_dir);
    let sender_name = config.display_name.unwrap_or_else(|| pet_name_for(&id));
    let our_id = id.to_string();

    // The seed content is what the CRDT session is initialised with on both
    // peers. Clone before moving into the SenderMessage.
    let seed_for_session: Arc<String> = Arc::new(content.clone());
    let message = SenderMessage::Accepted {
        filename,
        content,
        sender_id: our_id.clone(),
        sender_name,
    };
    let payload: Arc<Vec<u8>> = Arc::new(serde_json::to_vec(&message).map_err(|e| e.to_string())?);

    // Cancel any in-progress outbound task and clear stale pending decision.
    if let Some(t) = state.active_task.lock().await.take() {
        t.abort();
    }
    if let Some(p) = state.pending_decision.lock().await.take() {
        let _ = p.tx.send(Decision::Deny);
    }

    // Everything moved into the task is Send + 'static:
    //   AppHandle — Clone + Send + 'static
    //   Arc<Endpoint> — Send + 'static
    //   Arc<Vec<u8>> — Send + 'static
    let app_c = app.clone();
    let id_c = our_id.clone();

    let task = tokio::spawn(async move {
        let _ = app_c.emit(
            "share-status",
            ShareStatusEvent {
                status: "waiting".into(),
                message: None,
                peer_id: Some(id_c),
            },
        );

        // Retrieve the Endpoint from managed state — AppHandle carries it.
        let share_state: tauri::State<'_, ShareState> = app_c.state();
        let ep = match get_or_init_endpoint(&share_state).await {
            Ok(e) => e,
            Err(e) => {
                let _ = app_c.emit(
                    "share-status",
                    ShareStatusEvent {
                        status: "error".into(),
                        message: Some(e),
                        peer_id: None,
                    },
                );
                return;
            }
        };

        let result = tokio::time::timeout(
            SEND_TIMEOUT,
            accept_loop(&ep, &payload, seed_for_session.as_str(), &app_c),
        )
        .await;

        let event = match result {
            Ok(Ok(())) => ShareStatusEvent {
                status: "done".into(),
                message: Some("Document sent.".into()),
                peer_id: None,
            },
            Ok(Err(e)) => ShareStatusEvent {
                status: "error".into(),
                message: Some(e),
                peer_id: None,
            },
            Err(_) => ShareStatusEvent {
                status: "error".into(),
                message: Some("Timed out — no one connected within 5 minutes.".into()),
                peer_id: None,
            },
        };
        let _ = app_c.emit("share-status", event);
    });

    *state.active_task.lock().await = Some(task);
    Ok(our_id)
}

// ---------------------------------------------------------------------------
// accept_loop — runs in background; loops until the document is sent
// ---------------------------------------------------------------------------

/// On the receiver side: after parsing the Accepted doc, open a bi-di stream
/// and start the live CRDT session.
async fn start_receiver_session(
    app: &AppHandle,
    conn: iroh::endpoint::Connection,
    seed_content: String,
    peer_id: String,
    peer_name: String,
    our_id: EndpointId,
) -> Result<String, String> {
    // open_bi must write before the peer can accept_bi(). Send the initial
    // empty Op frame to satisfy that.
    let (mut send, recv) = conn
        .open_bi()
        .await
        .map_err(|e| format!("open session stream: {e}"))?;

    // Send a zero-length op as a "hello" so the sender's accept_bi resolves.
    // The sender will ignore Op frames that don't decode to anything useful.
    let hello = serde_json::to_vec(&SessionFrame::Op { delta: Vec::new() })
        .map_err(|e| format!("encode hello: {e}"))?;
    write_frame(&mut send, &hello)
        .await
        .map_err(|e| format!("write hello: {e}"))?;

    let session_id = format!("{}::{}", peer_id, our_id);
    let mut crdt = ListCRDT::new();
    let agent = crdt.get_or_create_agent_id(&agent_name_from_id(&our_id));
    if !seed_content.is_empty() {
        // Seed locally; we DON'T broadcast this — the sender already has
        // identical seed content. This is the MVP convergence assumption.
        crdt.insert(agent, 0, &seed_content);
    }

    let (out_tx, out_rx) = mpsc::unbounded_channel::<SessionFrame>();
    let session = Arc::new(Mutex::new(Session {
        crdt,
        agent_id: agent,
        last_content: seed_content,
        outbound: Some(out_tx),
        peer_id: peer_id.clone(),
        peer_name: peer_name.clone(),
    }));

    {
        let ss: tauri::State<'_, ShareState> = app.state();
        ss.sessions
            .lock()
            .await
            .insert(session_id.clone(), session.clone());
    }

    let _ = app.emit(
        "share-session-started",
        SessionStartedEvent {
            session_id: session_id.clone(),
            peer_id,
            peer_name,
            role: "receiver".into(),
        },
    );

    tokio::spawn(run_session_task(
        app.clone(),
        session_id.clone(),
        session,
        send,
        recv,
        out_rx,
    ));

    Ok(session_id)
}

/// On the sender side: after the Accepted handoff finishes, start a CRDT
/// session by accepting a bi-directional stream from the receiver.
async fn start_sender_session(
    app: &AppHandle,
    conn: iroh::endpoint::Connection,
    seed_content: String,
    peer_id: String,
    peer_name: String,
) -> Result<(), String> {
    let our_id = {
        let ss: tauri::State<'_, ShareState> = app.state();
        let ep = get_or_init_endpoint(&ss).await?;
        ep.id()
    };

    // Receiver opens the bi-di stream first (it knows when it has parsed
    // the doc); we accept it here. Allow up to RECV_TIMEOUT.
    let (send, recv) = match tokio::time::timeout(RECV_TIMEOUT, conn.accept_bi()).await {
        Ok(Ok(pair)) => pair,
        Ok(Err(e)) => return Err(format!("accept session stream: {e}")),
        Err(_) => return Err("session stream timeout".into()),
    };

    let session_id = format!("{}::{}", our_id, peer_id);
    let mut crdt = ListCRDT::new();
    let agent = crdt.get_or_create_agent_id(&agent_name_from_id(&our_id));
    if !seed_content.is_empty() {
        crdt.insert(agent, 0, &seed_content);
    }

    let (out_tx, out_rx) = mpsc::unbounded_channel::<SessionFrame>();
    let session = Arc::new(Mutex::new(Session {
        crdt,
        agent_id: agent,
        last_content: seed_content,
        outbound: Some(out_tx),
        peer_id: peer_id.clone(),
        peer_name: peer_name.clone(),
    }));

    {
        let ss: tauri::State<'_, ShareState> = app.state();
        ss.sessions
            .lock()
            .await
            .insert(session_id.clone(), session.clone());
    }

    let _ = app.emit(
        "share-session-started",
        SessionStartedEvent {
            session_id: session_id.clone(),
            peer_id,
            peer_name,
            role: "sender".into(),
        },
    );

    tokio::spawn(run_session_task(
        app.clone(),
        session_id,
        session,
        send,
        recv,
        out_rx,
    ));

    Ok(())
}

async fn accept_loop(
    ep: &Endpoint,
    payload: &[u8],
    seed: &str,
    app: &AppHandle,
) -> Result<(), String> {
    loop {
        let incoming = ep
            .accept()
            .await
            .ok_or_else(|| "endpoint closed".to_string())?;

        // Emit "connecting" so the toolbar can show activity.
        let _ = app.emit(
            "share-status",
            ShareStatusEvent {
                status: "connecting".into(),
                message: None,
                peer_id: None,
            },
        );

        // Complete the QUIC handshake — at this point we learn the peer's identity.
        let conn = match incoming.await {
            Ok(c) => c,
            Err(e) => {
                eprintln!("[sharing] handshake error: {e}");
                let _ = app.emit(
                    "share-status",
                    ShareStatusEvent {
                        status: "waiting".into(),
                        message: None,
                        peer_id: None,
                    },
                );
                continue;
            }
        };

        let peer_eid = conn.remote_id();
        let peer_id = peer_eid.to_string();
        let pet = pet_name_for(&peer_eid);
        let short = peer_id.chars().take(8).collect::<String>();

        // Retrieve managed state through the AppHandle (always available).
        let ss: tauri::State<'_, ShareState> = app.state();

        // ── Security gate 1: block list ──────────────────────────────────
        {
            let list = ss.block_list.lock().await;
            if list.contains_key(&peer_id) {
                drop(list);
                send_rejection(&conn, "blocked").await;
                let _ = app.emit(
                    "share-status",
                    ShareStatusEvent {
                        status: "waiting".into(),
                        message: None,
                        peer_id: None,
                    },
                );
                continue;
            }
        }

        // ── Security gate 2: rate limiter ────────────────────────────────
        let (rate_limited, auto_block) = {
            let mut rl = ss.rate_limiter.lock().await;
            rl.check_and_record(&peer_id)
        };

        if auto_block {
            let entry = BlockedPeer {
                peer_id: peer_id.clone(),
                peer_name: pet.clone(),
                blocked_at: unix_now(),
            };
            {
                let mut list = ss.block_list.lock().await;
                list.insert(peer_id.clone(), entry);
                let _ = save_block_list(&ss.data_dir, &list);
            }
            send_rejection(&conn, "blocked").await;
            let _ = app.emit(
                "share-auto-blocked",
                AutoBlockedEvent {
                    peer_id: peer_id.clone(),
                    peer_name: pet.clone(),
                },
            );
            let _ = app.emit("block-list-changed", ());
            let _ = app.emit(
                "share-status",
                ShareStatusEvent {
                    status: "waiting".into(),
                    message: None,
                    peer_id: None,
                },
            );
            continue;
        }

        if rate_limited {
            send_rejection(&conn, "rate_limited").await;
            let _ = app.emit(
                "share-status",
                ShareStatusEvent {
                    status: "waiting".into(),
                    message: Some("A connection was rate-limited.".into()),
                    peer_id: None,
                },
            );
            continue;
        }

        // ── Security gate 3: only one pending decision at a time ─────────
        {
            let pd = ss.pending_decision.lock().await;
            if pd.is_some() {
                drop(pd);
                send_rejection(&conn, "busy").await;
                continue;
            }
        }

        // ── Await user decision ──────────────────────────────────────────
        let (tx, rx) = oneshot::channel::<Decision>();
        {
            let mut pd = ss.pending_decision.lock().await;
            *pd = Some(PendingDecision {
                peer_id: peer_id.clone(),
                tx,
            });
        }

        let _ = app.emit(
            "share-connection-request",
            ConnectionRequestEvent {
                peer_id: peer_id.clone(),
                peer_id_short: short,
                pet_name: pet.clone(),
            },
        );

        let decision = match tokio::time::timeout(DECISION_TIMEOUT, rx).await {
            Ok(Ok(d)) => d,
            // Channel closed or timeout → auto-deny.
            _ => {
                ss.pending_decision.lock().await.take();
                Decision::Deny
            }
        };

        match decision {
            Decision::Accept => {
                let _ = app.emit(
                    "share-status",
                    ShareStatusEvent {
                        status: "transferring".into(),
                        message: None,
                        peer_id: None,
                    },
                );
                let mut send = conn
                    .open_uni()
                    .await
                    .map_err(|e| format!("open stream: {e}"))?;
                send.write_all(payload)
                    .await
                    .map_err(|e| format!("write: {e}"))?;
                send.finish().map_err(|e| format!("finish stream: {e}"))?;
                // Transition to live CRDT session over the same connection.
                if let Err(e) =
                    start_sender_session(app, conn, seed.to_string(), peer_id, pet).await
                {
                    eprintln!("[sharing] sender session failed: {e}");
                }
                return Ok(());
            }
            Decision::Deny => {
                send_rejection(&conn, "denied").await;
                let _ = app.emit(
                    "share-status",
                    ShareStatusEvent {
                        status: "waiting".into(),
                        message: None,
                        peer_id: None,
                    },
                );
                // Loop — wait for the next connection attempt.
            }
            Decision::Block => {
                let entry = BlockedPeer {
                    peer_id: peer_id.clone(),
                    peer_name: pet.clone(),
                    blocked_at: unix_now(),
                };
                {
                    let mut list = ss.block_list.lock().await;
                    list.insert(peer_id.clone(), entry);
                    let _ = save_block_list(&ss.data_dir, &list);
                }
                send_rejection(&conn, "blocked").await;
                let _ = app.emit("block-list-changed", ());
                let _ = app.emit(
                    "share-status",
                    ShareStatusEvent {
                        status: "waiting".into(),
                        message: None,
                        peer_id: None,
                    },
                );
                // Loop.
            }
        }
    }
}

/// Open a uni stream and write a Rejected message.  Best-effort.
async fn send_rejection(conn: &iroh::endpoint::Connection, reason: &str) {
    let msg = SenderMessage::Rejected {
        reason: reason.to_string(),
    };
    if let Ok(bytes) = serde_json::to_vec(&msg) {
        if let Ok(mut send) = conn.open_uni().await {
            let _ = send.write_all(&bytes).await;
            let _ = send.finish();
            // Give the stream a moment to flush before the connection drops.
            tokio::time::sleep(Duration::from_millis(150)).await;
        }
    }
}

// ---------------------------------------------------------------------------
// Tauri command — receive document
// ---------------------------------------------------------------------------

#[derive(Serialize)]
pub struct ReceivedDoc {
    pub filename: String,
    pub content: String,
    pub sender_id: String,
    pub sender_name: String,
    pub session_id: String,
}

#[tauri::command]
pub async fn receive_document(
    app: AppHandle,
    state: tauri::State<'_, ShareState>,
    ticket: String,
) -> Result<ReceivedDoc, String> {
    let ep = get_or_init_endpoint(&state).await?;

    let remote_id: EndpointId = ticket
        .trim()
        .parse()
        .map_err(|e| format!("invalid peer ID: {e}"))?;

    let addr = EndpointAddr::from(remote_id);

    // RECV_TIMEOUT covers both the QUIC connection and the sender's decision.
    let conn = tokio::time::timeout(RECV_TIMEOUT, ep.connect(addr, ALPN))
        .await
        .map_err(|_| "timed out — could not reach sender".to_string())?
        .map_err(|e| format!("connection failed: {e}"))?;

    // Sender always opens a uni stream with either the doc or a rejection.
    let mut recv = conn
        .accept_uni()
        .await
        .map_err(|e| format!("waiting for sender: {e}"))?;

    let data = recv
        .read_to_end(MAX_DOC_BYTES)
        .await
        .map_err(|e| format!("read: {e}"))?;

    let msg: SenderMessage =
        serde_json::from_slice(&data).map_err(|e| format!("parse response: {e}"))?;

    match msg {
        SenderMessage::Accepted {
            filename,
            content,
            sender_id,
            sender_name,
        } => {
            // Start the live CRDT session over the same connection. The
            // receiver is the side that opens the bi-di stream.
            let session_id = match start_receiver_session(
                &app,
                conn,
                content.clone(),
                sender_id.clone(),
                sender_name.clone(),
                ep.id(),
            )
            .await
            {
                Ok(id) => id,
                Err(e) => {
                    eprintln!("[sharing] receiver session failed: {e}");
                    String::new()
                }
            };
            Ok(ReceivedDoc {
                filename,
                content,
                sender_id,
                sender_name,
                session_id,
            })
        }
        SenderMessage::Rejected { reason } => {
            let human = match reason.as_str() {
                "denied" => "The sender declined your connection request.",
                "blocked" => "You have been blocked by this sender.",
                "rate_limited" => "Too many attempts — please wait before trying again.",
                "busy" => "The sender is handling another connection; try again shortly.",
                "timeout" => "The sender did not respond in time.",
                other => other,
            };
            Err(human.to_string())
        }
    }
}

// ---------------------------------------------------------------------------
// Tauri command — cancel share
// ---------------------------------------------------------------------------

#[tauri::command]
pub async fn cancel_share(
    app: AppHandle,
    state: tauri::State<'_, ShareState>,
) -> Result<(), String> {
    if let Some(task) = state.active_task.lock().await.take() {
        task.abort();
        let _ = app.emit(
            "share-status",
            ShareStatusEvent {
                status: "cancelled".into(),
                message: None,
                peer_id: None,
            },
        );
    }
    if let Some(p) = state.pending_decision.lock().await.take() {
        let _ = p.tx.send(Decision::Deny);
    }
    Ok(())
}

// ---------------------------------------------------------------------------
// mDNS / DNS-SD local-network peer discovery
//
// Two halves:
//   * Responder: announces this node so peers on the same LAN can find us.
//   * Browser:   subscribes to discovery events; resolved services populate
//                the shared `discovered` map keyed by NodeId.
//
// Both halves share a single `ServiceDaemon` and run lifetime-bound to the
// `MdnsHandle` stored on `ShareState`. Shutting the handle down closes the
// daemon and joins the browser thread.
// ---------------------------------------------------------------------------

#[derive(Serialize, Clone, Debug)]
pub struct DiscoveredPeer {
    pub node_id: String,
    pub display_name: String,
    pub addresses: Vec<String>,
    /// Unix-seconds timestamp of the last announce we observed.
    pub last_seen: u64,
}

struct MdnsHandle {
    daemon: Option<ServiceDaemon>,
    /// Fully qualified service name we registered (so we can unregister it).
    registered_fullname: Option<String>,
    /// Worker thread that drains the discovery receiver into `discovered`.
    browser_thread: Option<std::thread::JoinHandle<()>>,
    /// Sentinel: dropping/sending stops the browser thread.
    browser_stop: Option<std::sync::mpsc::Sender<()>>,
    /// Map keyed by NodeId.
    discovered: Arc<StdMutex<HashMap<String, DiscoveredPeer>>>,
}

impl MdnsHandle {
    fn new() -> Self {
        Self {
            daemon: None,
            registered_fullname: None,
            browser_thread: None,
            browser_stop: None,
            discovered: Arc::new(StdMutex::new(HashMap::new())),
        }
    }

    fn is_running(&self) -> bool {
        self.daemon.is_some()
    }
}

/// Build a DNS-SD-safe instance name from a NodeId. The full hex EndpointId
/// is 64 characters which is well within DNS label limits (63), so we take
/// the first 32 chars to leave room for the service suffix mdns-sd appends.
fn instance_name_for(node_id: &str) -> String {
    node_id.chars().take(32).collect()
}

/// Start the mDNS responder + browser. Idempotent: a second call while
/// running is a no-op.
fn start_mdns(
    handle: &mut MdnsHandle,
    node_id: String,
    display_name: String,
) -> Result<(), String> {
    if handle.is_running() {
        return Ok(());
    }

    let daemon = ServiceDaemon::new().map_err(|e| format!("mdns daemon: {e}"))?;
    // mdns-sd 0.13 auto-discovers local interface addresses by default; the
    // explicit toggle that older versions exposed has been removed. On
    // multi-homed boxes the daemon announces on every non-loopback iface.

    // TXT properties — the receiver consumes these on resolve.
    let mut props: HashMap<String, String> = HashMap::new();
    props.insert("node_id".into(), node_id.clone());
    props.insert("name".into(), display_name.clone());
    props.insert("v".into(), "1".into());

    let instance = instance_name_for(&node_id);
    // host_name must end with ".local." for mdns-sd. Using the node-id
    // derived label avoids leaking the system hostname.
    let host_name = format!("{}.local.", instance);

    let info = ServiceInfo::new(
        MDNS_SERVICE_TYPE,
        &instance,
        &host_name,
        "", // empty -> use addrs from enable_addr_auto
        MDNS_PORT,
        Some(props),
    )
    .map_err(|e| format!("mdns service info: {e}"))?;

    let fullname = info.get_fullname().to_string();

    daemon
        .register(info)
        .map_err(|e| format!("mdns register: {e}"))?;

    // Browse for other peers.
    let receiver = daemon
        .browse(MDNS_SERVICE_TYPE)
        .map_err(|e| format!("mdns browse: {e}"))?;

    let (stop_tx, stop_rx) = std::sync::mpsc::channel::<()>();
    let discovered = handle.discovered.clone();
    let self_node_id = node_id.clone();

    let browser_thread = std::thread::spawn(move || loop {
        // Bail out if shutdown requested.
        if stop_rx.try_recv().is_ok() {
            break;
        }
        // mdns-sd's receiver is async-style; we use recv_timeout so we can
        // periodically check the stop signal.
        match receiver.recv_timeout(Duration::from_millis(500)) {
            Ok(ServiceEvent::ServiceResolved(info)) => {
                let props = info.get_properties();
                let Some(remote_node_id) = props.get_property_val_str("node_id").map(str::to_string)
                else {
                    continue;
                };
                if remote_node_id == self_node_id {
                    continue; // ignore our own announce
                }
                let display = props
                    .get_property_val_str("name")
                    .unwrap_or("")
                    .to_string();
                let addresses: Vec<String> = info
                    .get_addresses()
                    .iter()
                    .map(|ip| ip.to_string())
                    .collect();
                let peer = DiscoveredPeer {
                    node_id: remote_node_id.clone(),
                    display_name: if display.is_empty() {
                        remote_node_id.chars().take(8).collect()
                    } else {
                        display
                    },
                    addresses,
                    last_seen: unix_now(),
                };
                if let Ok(mut map) = discovered.lock() {
                    map.insert(remote_node_id, peer);
                }
            }
            Ok(ServiceEvent::ServiceRemoved(_, fullname)) => {
                // fullname encodes the instance label, which is the first
                // 32 chars of the NodeId. Drop any entry whose node_id
                // starts with that prefix.
                let instance = fullname.split('.').next().unwrap_or("").to_string();
                if !instance.is_empty() {
                    if let Ok(mut map) = discovered.lock() {
                        map.retain(|k, _| !k.starts_with(&instance));
                    }
                }
            }
            Ok(_) => {
                // Other events (SearchStarted, ServiceFound, …) are not
                // actionable here.
            }
            Err(err) => {
                // flume::RecvTimeoutError — `Timeout` is the common path;
                // we treat any disconnect as terminal.
                let msg = err.to_string();
                if msg.to_ascii_lowercase().contains("disconnect") {
                    break;
                }
                continue;
            }
        }
    });

    handle.daemon = Some(daemon);
    handle.registered_fullname = Some(fullname);
    handle.browser_thread = Some(browser_thread);
    handle.browser_stop = Some(stop_tx);
    Ok(())
}

/// Stop the responder + browser. Best-effort; errors are logged.
fn stop_mdns(handle: &mut MdnsHandle) {
    if let Some(tx) = handle.browser_stop.take() {
        let _ = tx.send(());
    }
    if let Some(daemon) = handle.daemon.take() {
        if let Some(fullname) = handle.registered_fullname.take() {
            let _ = daemon.unregister(&fullname);
        }
        // shutdown returns a receiver that resolves once teardown completes;
        // we drop it — best-effort.
        let _ = daemon.shutdown();
    }
    if let Some(t) = handle.browser_thread.take() {
        // Detach; the stop signal already flipped the loop. Joining would
        // block the caller for up to 500ms which is fine on real shutdown
        // but bad inside an async command.
        std::mem::drop(t);
    }
    if let Ok(mut map) = handle.discovered.lock() {
        map.clear();
    }
}

/// Ensure mDNS is running, starting it if needed. Called lazily from
/// `list_local_peers` so the daemon spins up the first time the share panel
/// opens, not at app boot.
async fn ensure_mdns_started(state: &ShareState) -> Result<(), String> {
    // We need the endpoint to know our NodeId before we can announce.
    let ep = get_or_init_endpoint(state).await?;
    let node_id = ep.id().to_string();
    let config = load_config(&state.data_dir);
    let display_name = config
        .display_name
        .unwrap_or_else(|| pet_name_for(&ep.id()));

    let mut handle = state
        .mdns
        .lock()
        .map_err(|e| format!("mdns mutex poisoned: {e}"))?;
    start_mdns(&mut handle, node_id, display_name)
}

#[tauri::command]
pub async fn list_local_peers(
    state: tauri::State<'_, ShareState>,
) -> Result<Vec<DiscoveredPeer>, String> {
    ensure_mdns_started(&state).await?;
    let handle = state
        .mdns
        .lock()
        .map_err(|e| format!("mdns mutex poisoned: {e}"))?;
    let map = handle
        .discovered
        .lock()
        .map_err(|e| format!("discovered mutex poisoned: {e}"))?;
    // Expire entries we haven't seen in 90s — the responder typically
    // re-announces every 30-60s, so this gives plenty of headroom while
    // still pruning peers that have left the network.
    let now = unix_now();
    let mut peers: Vec<DiscoveredPeer> = map
        .values()
        .filter(|p| now.saturating_sub(p.last_seen) < 90)
        .cloned()
        .collect();
    peers.sort_by(|a, b| a.display_name.cmp(&b.display_name));
    Ok(peers)
}

/// Pause mDNS — both the responder and the browser. Called from the JS
/// settings flow when the user turns sharing off.
#[tauri::command]
pub async fn pause_local_discovery(
    state: tauri::State<'_, ShareState>,
) -> Result<(), String> {
    let mut handle = state
        .mdns
        .lock()
        .map_err(|e| format!("mdns mutex poisoned: {e}"))?;
    stop_mdns(&mut handle);
    Ok(())
}

/// Explicit resume command (settings toggle on). Currently equivalent to
/// `list_local_peers` modulo the return value — kept separate so the JS
/// side can express intent.
#[tauri::command]
pub async fn resume_local_discovery(
    state: tauri::State<'_, ShareState>,
) -> Result<(), String> {
    ensure_mdns_started(&state).await
}

// ---------------------------------------------------------------------------
// Tauri commands — live CRDT session
// ---------------------------------------------------------------------------

/// Frontend calls this whenever the active textarea content changes during
/// a live session. Rust diffs against the last-known content, applies the
/// diff to the CRDT, and broadcasts a delta-encoded op to the peer.
///
/// MVP TODO: a fast incremental diff (LCS / Myers) would produce smaller
/// CRDT histories on bursty edits. The naive prefix/suffix diff is enough
/// for convergence but loses fine-grained edit history on the wire.
#[tauri::command]
pub async fn push_local_change(
    state: tauri::State<'_, ShareState>,
    session_id: String,
    new_content: String,
) -> Result<(), String> {
    let session = {
        let sessions = state.sessions.lock().await;
        sessions
            .get(&session_id)
            .cloned()
            .ok_or_else(|| format!("no such session: {session_id}"))?
    };
    let frame_to_send = {
        let mut s = session.lock().await;
        let agent = s.agent_id;
        // Borrow-checker dance: split the mutable borrow on the struct.
        let Session {
            crdt,
            last_content,
            outbound,
            ..
        } = &mut *s;
        let Some(delta) = apply_local_and_encode(crdt, agent, last_content, &new_content) else {
            return Ok(());
        };
        if outbound.is_none() {
            return Err("session closed".into());
        }
        SessionFrame::Op { delta }
    };
    let tx_opt = {
        let s = session.lock().await;
        s.outbound.clone()
    };
    if let Some(tx) = tx_opt {
        tx.send(frame_to_send)
            .map_err(|_| "session channel closed".to_string())?;
    }
    Ok(())
}

#[tauri::command]
pub async fn end_session(
    state: tauri::State<'_, ShareState>,
    session_id: String,
) -> Result<(), String> {
    let session = {
        let sessions = state.sessions.lock().await;
        sessions.get(&session_id).cloned()
    };
    if let Some(session) = session {
        let tx_opt = {
            let s = session.lock().await;
            s.outbound.clone()
        };
        if let Some(tx) = tx_opt {
            let _ = tx.send(SessionFrame::Bye);
        }
    }
    Ok(())
}
