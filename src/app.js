// simple-mark — vanilla JS app. State lives in `state`; render functions
// touch only the DOM regions they own so the editor textarea keeps focus
// and selection between keystrokes.

const tauri = window.__TAURI__ || {};
const invoke = tauri.core ? tauri.core.invoke : null;

function openUrl(url) {
  if (tauri.opener?.openUrl) {
    tauri.opener.openUrl(url);
  } else {
    window.open(url, '_blank', 'noopener,noreferrer');
  }
}

// ---------- Constants ----------
const THEMES = [
  { id: "eggshell",      label: "Eggshell",      mood: "Default light" },
  { id: "eggshell-warm", label: "Warm",          mood: "Warmer paper" },
  { id: "paper",         label: "Paper",         mood: "Pure white" },
  { id: "sepia",         label: "Sepia",         mood: "Long-form reading" },
  { id: "mist",          label: "Mist",          mood: "Cool, muted" },
  { id: "nocturne",      label: "Nocturne",      mood: "Deep emerald" },
  { id: "charcoal",      label: "Charcoal",      mood: "Neutral dark" },
  { id: "ink",           label: "Ink",           mood: "True black" },
];

const FONT_CHOICES = {
  body: [
    { id: "system",  label: "System UI",  value: "system-ui, -apple-system, 'Segoe UI', sans-serif" },
    { id: "serif",   label: "Serif",      value: "'Iowan Old Style', 'Charter', Georgia, serif" },
    { id: "inter",   label: "Inter",      value: "'Inter', system-ui, sans-serif",
      gfontUrl: "https://fonts.googleapis.com/css2?family=Inter:ital,opsz,wght@0,14..32,100..900;1,14..32,100..900&display=swap" },
    { id: "poppins", label: "Poppins",    value: "'Poppins', system-ui, sans-serif",
      gfontUrl: "https://fonts.googleapis.com/css2?family=Poppins:ital,wght@0,400;0,500;0,600;0,700;1,400&display=swap" },
    { id: "mono",    label: "Mono",       value: "ui-monospace, 'SF Mono', Menlo, monospace" },
  ],
  heading: [
    { id: "system",  label: "System UI",  value: "system-ui, -apple-system, 'Segoe UI', sans-serif" },
    { id: "poppins", label: "Poppins",    value: "'Poppins', system-ui, sans-serif",
      gfontUrl: "https://fonts.googleapis.com/css2?family=Poppins:ital,wght@0,400;0,500;0,600;0,700;1,400&display=swap" },
    { id: "inter",   label: "Inter",      value: "'Inter', system-ui, sans-serif",
      gfontUrl: "https://fonts.googleapis.com/css2?family=Inter:ital,opsz,wght@0,14..32,100..900;1,14..32,100..900&display=swap" },
    { id: "serif",   label: "Serif",      value: "'Iowan Old Style', Georgia, serif" },
  ],
};

const ACCENTS = [
  { id: "emerald", swatch: ["#047857", "#065F46", "#34d399"] },
  { id: "amber",   swatch: ["#d4af37", "#b08818", "#e6c14b"] },
  { id: "indigo",  swatch: ["#4f46e5", "#4338ca", "#818cf8"] },
  { id: "crimson", swatch: ["#dc2626", "#b91c1c", "#f87171"] },
  { id: "slate",   swatch: ["#475569", "#334155", "#94a3b8"] },
];

let _sessionStart = null;
let _sessionLastEdit = null;
const SESSION_IDLE_MS = 5 * 60 * 1000;

let _lintIssues = [];
let _lintTimer = null;
let __lintPanelOpen = false;

let _lastSaveTime = null;       // timestamp of most recent successful save
const _outlineCollapsed = new Set(); // heading IDs that are collapsed in the outline

// Vim mode state
let _vim = {
  on: false,       // vim mode enabled
  mode: "insert",  // "normal" | "insert" | "visual"
  count: "",       // digit prefix accumulator
  pending: "",     // partial multi-key sequence (d, c, y, g, r)
  reg: { text: "", line: false }, // unnamed register
  lastCmd: null,   // for . repeat
  vStart: null,    // visual anchor pos
  vLine: false,    // visual line mode
};

const TWEAK_DEFAULTS = {
  theme: "eggshell",
  themeAuto: true,   // follow OS prefers-color-scheme until user explicitly picks a theme
  accent: "emerald",
  bodyFont: "system",
  headingFont: "system",
  contentWidth: 760,
  lineHeight: 1.65,
  bodySize: 16,
  density: "cozy",
  showChrome: true,
  showSidebar: false,
  showOutline: true,
  showGutter: false,
  // Customisation:
  customAccent: "",          // hex string, e.g. "#7c3aed". Empty = use preset.
  customTheme: {},           // overrides for theme CSS vars
  customFonts: [],           // [{ id, label, family, data (base64) }]
  savedThemes: [],           // [{ id, name, theme, accent, customAccent, customTheme }]
  // Behaviour:
  autoSave: true,            // save dirty files-with-path automatically
  autoSaveDelay: 1500,       // ms debounce after the last keystroke
  deepUndo: true,            // per-tab content-snapshot undo stack
  deepUndoCap: 200,          // max snapshots per tab (50–1000); ~1MB doc × cap = memory ceiling
  typewriter: false,         // keep the caret line centered in the editor
  focusMode: false,          // dim content outside the current line/paragraph
  autopair: true,            // auto-close bracket and delimiter pairs as you type
  smartPunctuation: false,   // convert straight quotes to curly, -- to em-dash, and ... to ellipsis
  spellcheck: false,         // browser spell-check underlines in the editor
  spellcheckWords: "",       // newline-separated custom dictionary words
  wordGoal: 0,               // target word count shown as progress in the status bar; 0 = disabled
  wordWrap: true,            // wrap long lines in the editor textarea
  vimMode: false,            // vim-style modal editing in the editor textarea
  scrollSync: true,          // split mode: source scroll → preview scroll
  sortableTables: true,      // click table headers in the preview to sort rows
  inlineMermaidPreview: true,// floating live preview panel for the mermaid block under the caret (edit mode)
  blockReorder: true,        // drag-handle reordering of top-level blocks in the preview
  splitRatio: 0.5,           // fraction of split view given to the source pane
  recents: [],               // [{ path, name, lastOpened }] persisted across sessions
  commands: [],              // user-defined custom commands
  snippets: [],              // [{ trigger, body }] — typing the trigger word then Space expands
  folderRoot: "",            // last-opened folder; reloads on next launch
  pinnedPaths: [],           // paths of pinned tabs, restored across sessions
  restoreSession: true,      // re-open last session's tabs on launch
  sidebarWidth: 260,         // px, draggable via resizer at sidebar's right edge
  outlineWidth: 240,         // px, draggable via resizer at outline's left edge
  splitRatio: 0.5,           // 0..1 left-pane fraction in split mode
  windowGeometry: null,      // { w, h, x, y } persisted across launches
  findCase: false,           // case-sensitive find (persists across sessions)
  findWhole: false,          // whole-word find
  __findRegex: false,        // mirror of state.findRegex for persistence
  findReplaceText: "",       // last replace string
  paletteRecentQuery: "",    // last command-palette query
  paletteRecent: [],         // recent command ids in MRU order
  writingStatsMode: false,   // exclude code / frontmatter / refs from stats
  editorSize: 0,             // 0 = follow bodySize; otherwise px override
  previewSize: 0,            // 0 = follow bodySize; otherwise px override
  codeSize: 0,               // 0 = follow CSS default; otherwise px
  editorLineHeight: 0,       // 0 = follow lineHeight; otherwise number
  codeLigatures: false,      // contextual ligatures in code/editor
  // Prose checker (non-AI). Master toggle plus per-rule toggles. Each rule
  // is independently switchable from Settings → Prose checker.
  proseEnabled: true,
  proseChecks: {
    spell:      true,         // nspell-based hunspell dictionary
    repeated:   true,         // "the the"
    article:    true,         // "a apple" / "an cat"
    banned:     true,         // banned-word list from terminology
    whitespace: true,         // double spaces, etc.
  },
  // Keyboard
  // Per-cmdId combo overrides. Keys are cmdId, values are combo strings in the
  // same "Mod+Shift+T" shape used by the SHORTCUTS table. An empty/missing
  // entry falls back to the default(s) baked into SHORTCUTS.
  shortcutOverrides: {},

  // Math
  equationNumbering: true,  // auto-number $$...$$ blocks and resolve \ref / \eqref

  // Citations — how `@key` references render in the preview. "none" leaves
  // the @key text alone. Both "numbered" and "author-year" also append a
  // formatted References section at the end of the preview.
  citationStyle: "numbered", // "numbered" | "author-year" | "none"

  // Review / CriticMarkup
  reviewerName:     "",     // injected into {>>@name: <<} comment tokens
  criticAutoMarkup: false,  // open markup-view by default when CM tokens detected
  showAnnotations:  false,  // annotations side panel

  // Export — extra CSS applied to HTML / print / PDF export only.
  // Independent of the editor theme. When `exportCssPath` is set it
  // takes precedence over `exportCss`. File contents are cached for
  // the session (no re-read on file-change).
  exportCss:     "",
  exportCssPath: "",

  // AI / LLM (opt-in at runtime; entry points and the side panel only
  // appear when llmEnabled is true). Configuration lives in a dedicated
  // panel separate from the main settings.
  llmEnabled:   false,
  // The currently-active provider + model. `providerId === "curated"` means
  // a built-in model (modelId is one of `MODELS_CURATED[*].id`). Otherwise
  // providerId is a uuid into `llmProviders` and modelId is the user's
  // chosen model within that provider.
  llmActive:    { providerId: "curated", modelId: "smollm2-1.7b" },
  // User-added providers. The built-in curated provider is implicit and
  // not stored here.
  llmProviders: [],
  // Skill overrides (built-in) and custom skills. See resolveSkills().
  llmSkills: [],

  // Auto-snapshots. Take a periodic snapshot when the file has been dirty
  // for >= autoSnapshotInterval minutes and typing has been idle for >= 10s.
  autoSnapshot: true,
  autoSnapshotInterval: 5,   // minutes; clamped 1..60
  autoSnapshotCap: 50,       // ring size per file; clamped 1..200
};

const TOOLTIPS = {
  theme:        "Switch between visual themes — affects backgrounds, text and accent colours.",
  accent:       "The colour used for the statusbar, links, active states, and headings.",
  customAccent: "Pick any custom accent colour. Strong/soft variants are derived automatically.",
  customTheme:  "Override individual theme colours. Reset with the trash icon.",
  bodyFont:     "Font used for body copy in the reader and editor.",
  headingFont:  "Font used for h1–h6 headings.",
  bodySize:     "Base body text size in pixels.",
  lineHeight:   "Line spacing — higher for easier reading, lower for density.",
  contentWidth: "Max width of the reader / editor column.",
  density:      "Reader & editor padding. Compact = tighter, Spacious = airy.",
  showSidebar:  "Show the file sidebar on the left (Ctrl+Shift+B).",
  showOutline:  "Show the heading outline on the right (Ctrl+\\).",
  showChrome:   "Show the toolbar and status bar. Disable for a distraction-free view.",
  showGutter:   "Show line numbers in the editor.",
  autoSave:     "Automatically save files with a path after you stop typing.",
  deepUndo:     "Per-tab content-snapshot undo. Survives mode/tab switches and covers programmatic edits (Bold, table ops, AI commands). Off = native textarea undo only.",
  deepUndoCap:  "How many snapshots to keep per tab. Higher = longer history but more memory (each snapshot stores the full document).",
  autoSnapshot:         "Quietly snapshot the buffer on a timer so you can roll back to any point in your session. Open the timeline from the palette (Snapshots: timeline).",
  autoSnapshotInterval: "How often (in minutes) an auto-snapshot may be taken. The timer only fires after you stop typing for ~10 seconds.",
  autoSnapshotCap:      "Maximum number of auto-snapshots kept per file. The oldest are discarded when the ring overflows.",
  typewriter:        "Keep the caret line centred vertically as you type.",
  focusMode:         "Dim everything outside the current paragraph to reduce distraction.",
  autopair:          "Auto-close bracket and delimiter pairs as you type",
  smartPunctuation:  "Convert straight quotes to curly, -- to em-dash, and ... to ellipsis",
  spellcheck:        "Show browser native spell-check underlines in the editor textarea. Independent of the prose checker's Spelling rule — each can be toggled separately.",
  wordGoal:          "Target word count. When set, the status bar shows a progress bar. 0 = off.",
  wordWrap:          "Wrap long lines in the editor. Disable for code-heavy files.",
  scrollSync:        "In split mode, scroll the preview when you scroll the source.",
  equationNumbering: "Auto-number display-math blocks ($$...$$) and resolve \\ref{label} / \\eqref{label}. Add \\nonumber or \\notag inside a block to skip its number.",
  citationStyle:     "How @key references render. Numbered shows [1], [2]…; Author-year shows (Smith 2024). Both also render a References section at the end of the preview. \"None\" leaves the raw @key text untouched.",
  sortableTables:    "Click a column header in the rendered preview to sort table rows. The source markdown is not modified.",
  inlineMermaidPreview: "When the caret is inside a ```mermaid fenced block (Edit mode), show a floating live preview panel beside the editor. Errors render inline.",
  blockReorder:      "Show drag handles on the left of each top-level block in the preview. Drag to rewrite the source order. Dragging a heading moves all of its descendant content with it.",
  reviewerName:      "Your name, shown in CriticMarkup comment tokens ({>>@name: …<<}).",
  criticAutoMarkup:  "When opening a file that contains CriticMarkup, default to markup view.",
  showAnnotations:   "Show the annotations panel listing all review comments and tracked changes (Ctrl+Shift+A).",
  exportCss:         "Custom CSS applied to HTML / print / PDF export only. Wrap rules in @media print { … } to scope them to print just like a normal stylesheet.",
  exportCssPath:     "Absolute path to a .css file. When set, its contents override the inline CSS above. Read once per session.",
};

// ---------- State ----------
let nextId = 1;
const state = {
  files: [],
  openTabs: [],
  activeId: null,
  mode: "view",
  findOpen: false,
  findText: "",
  findRegex: false,
  findCase: false,
  findWhole: false,
  settingsOpen: false,
  shareOpen: false,
  sharing: {
    enabled: false,
    identity: null,          // NodeIdentity from get_node_identity
    sendStatus: null,        // { status, message, ticket } — current outbound state
    isReceiving: false,      // receive in-flight
    receiveError: null,
    pendingRequest: null,    // ConnectionRequestEvent from share-connection-request
    blockList: [],           // BlockedPeer[] from get_block_list
    localPeers: [],          // DiscoveredPeer[] from list_local_peers (mDNS LAN discovery)
    _pendingTicket: "",
    _localPeersTimer: null,  // setInterval id while the share panel is open
    activeSession: null,     // Live CRDT session: { sessionId, peerId, peerName, fileId, role } or null
    applyingRemote: false,   // suppresses the input handler's local-push while a remote edit is being applied
  },
  settings: loadSettings(),
  activeHeading: null,
  navHistory: [],   // { path, mode, scroll } back-stack for jumps (batch 6 wiring)
  navFuture: [],
  closedTabStack: [],   // recently-closed file paths for "Reopen closed tab" (batch 4)
  criticMode: "markup", // "markup" | "clean" — CriticMarkup rendering mode
  pandocVersion: null,  // first line of `pandoc --version` or null when missing
};

function loadSettings() {
  try {
    const raw = localStorage.getItem("jmg.settings");
    if (raw) {
      const parsed = JSON.parse(raw);
      // Deep-merge object-valued keys so per-rule toggles survive a settings
      // schema addition without resetting to undefined.
      return {
        ...TWEAK_DEFAULTS,
        ...parsed,
        proseChecks: { ...TWEAK_DEFAULTS.proseChecks, ...(parsed.proseChecks || {}) },
      };
    }
  } catch (_) {}
  // First-time launch: start as minimal as possible so the welcome doc has
  // the spotlight. Sidebar and outline stay closed until explicitly opened.
  const prefersDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
  return { ...TWEAK_DEFAULTS, showSidebar: false, showOutline: false, theme: prefersDark ? "nocturne" : "eggshell" };
}
function saveSettings() {
  try { localStorage.setItem("jmg.settings", JSON.stringify(state.settings)); } catch (_) {}
}

// ---------- Per-path tab state (cursor, selection, scroll, view mode) ----------
// Lives in its own key so it can be pruned independently of settings.
let __tabState = (function () {
  try { return JSON.parse(localStorage.getItem("jmg.tabstate") || "{}") || {}; }
  catch (_) { return {}; }
})();
let __tabStateTimer = null;
function saveTabStateThrottled() {
  if (__tabStateTimer) clearTimeout(__tabStateTimer);
  __tabStateTimer = setTimeout(() => {
    try { localStorage.setItem("jmg.tabstate", JSON.stringify(__tabState)); } catch (_) {}
  }, 350);
}
function tabKey(f) { return f && f.path ? "p:" + f.path : null; }
function readTabState(f) {
  const k = tabKey(f);
  return k ? (__tabState[k] || null) : null;
}
function writeTabState(f, patch) {
  const k = tabKey(f);
  if (!k) return;
  __tabState[k] = { ...(__tabState[k] || {}), ...patch, ts: Date.now() };
  saveTabStateThrottled();
}

// ---------- Session blob (open paths, active path, find state, etc.) ----------
let __sessionSaveTimer = null;
function saveSessionThrottled() {
  if (__sessionSaveTimer) clearTimeout(__sessionSaveTimer);
  __sessionSaveTimer = setTimeout(saveSessionNow, 400);
}
function saveSessionNow() {
  try {
    const a = activeFile();
    const openPaths = state.openTabs
      .map(id => state.files.find(f => f.id === id))
      .filter(f => f && f.path)
      .map(f => f.path);
    const sess = {
      openPaths,
      activePath: a && a.path ? a.path : null,
      mode: state.mode,
      findOpen: state.findOpen,
      findText: state.findText,
      paletteRecent: state.settings.paletteRecent || [],
      paletteRecentQuery: state.settings.paletteRecentQuery || "",
    };
    localStorage.setItem("jmg.session", JSON.stringify(sess));
  } catch (_) {}
}
function loadSession() {
  try { return JSON.parse(localStorage.getItem("jmg.session") || "null"); }
  catch (_) { return null; }
}

// Hydrate persistent find toggles from settings (saved across sessions).
state.findRegex = !!state.settings.__findRegex;
state.findCase = !!state.settings.findCase;
state.findWhole = !!state.settings.findWhole;

function newFile({ name, path = null, content = "" }) {
  const id = "f" + (nextId++);
  const f = { id, name, path, content, dirty: false, pinned: false, history: [], historyIndex: -1 };
  // Bootstrap snapshot bypasses the deepUndo toggle so we always have a
  // baseline if the user later turns deep-undo on.
  pushHistory(f, { force: true, bootstrap: true });
  return f;
}

async function openWelcome() {
  // Don't clobber restored drafts or files that were re-opened from a prior
  // session; only show the welcome doc on a truly empty boot.
  if (state.files.length) {
    state.activeId = state.openTabs[0] || state.files[0].id;
    return;
  }
  const content = await loadWelcomeContent();
  const f = newFile({ name: "Welcome.md", path: null, content });
  f.ephemeral = true; // not a real draft — don't persist between sessions
  state.files.push(f);
  state.openTabs.push(f.id);
  state.activeId = f.id;
}

// Palette-triggered: always shows the welcome doc with whatever content
// the current binary ships. If a welcome tab is already around, refresh
// its body so you don't see a stale copy from a previous build.
async function showWelcome() {
  const content = await loadWelcomeContent({ force: true });
  const existing = state.files.find(f => f.name === "Welcome.md" && !f.path);
  if (existing) {
    existing.content = content;
    existing.dirty = false;
    existing.history = [];
    existing.historyIndex = -1;
    pushHistory(existing, { force: true, bootstrap: true });
    if (!state.openTabs.includes(existing.id)) state.openTabs.push(existing.id);
    state.activeId = existing.id;
    renderAll();
    return;
  }
  const f = newFile({ name: "Welcome.md", path: null, content });
  f.ephemeral = true;
  state.files.push(f);
  state.openTabs.push(f.id);
  state.activeId = f.id;
  renderAll();
}

function activeFile() {
  return state.files.find(f => f.id === state.activeId) || null;
}

// ---------- Markdown rendering ----------
// KaTeX is deterministic: identical source always produces identical HTML.
// Cache render results so equations that haven't changed are not re-rendered
// on every debounce cycle. Cap at 1 000 entries to prevent unbounded growth
// in documents with thousands of unique expressions.
const _katexCache = new Map();
function _katexRender(src, displayMode) {
  const key = (displayMode ? "B\x00" : "I\x00") + src;
  if (_katexCache.has(key)) return _katexCache.get(key);
  const html = katex.renderToString(src, { throwOnError: false, displayMode });
  if (_katexCache.size >= 1000) _katexCache.clear();
  _katexCache.set(key, html);
  return html;
}

// Equation numbering + cross-refs.
// State spans block math (renders the number) and inline math (substitutes
// \ref / \eqref). Marked extension renderers are plain functions with no
// per-render closure, so the scan results live at module scope and are
// refreshed by renderMarkdown() before each marked.parse().
const _eqState = {
  // label name -> assigned number (only blocks that get numbered enter here)
  labels: new Map(),
  // FIFO of numbers in source order, consumed by the block renderer
  numbers: [],
  blockIdx: 0,
  // labels referenced via \ref / \eqref but never defined; surfaced by lint
  unknownRefs: new Set(),
  enabled: true,
};

const _BLOCK_MATH_RE = /\$\$\n?([\s\S]+?)\n?\$\$(?:\n+|$)/g;
const _LABEL_RE = /\\label\{([^}]+)\}/;
const _NONUMBER_RE = /\\(?:nonumber|notag)\b/;
const _REF_RE = /\\(eqref|ref)\{([^}]+)\}/g;

// Pre-scan source for $$ ... $$ blocks. Blocks without \nonumber / \notag
// receive sequential numbers starting at 1; any \label{name} inside such a
// block maps to that number for later \ref / \eqref substitution.
function scanEquationLabels(src) {
  const labels = new Map();
  const numbers = [];
  let n = 0;
  _BLOCK_MATH_RE.lastIndex = 0;
  let m;
  while ((m = _BLOCK_MATH_RE.exec(src)) !== null) {
    const body = m[1];
    if (_NONUMBER_RE.test(body)) {
      numbers.push(null);
      continue;
    }
    n += 1;
    numbers.push(n);
    const lm = body.match(_LABEL_RE);
    if (lm) labels.set(lm[1], n);
  }
  return { labels, numbers };
}

function _resolveMathRefs(src) {
  if (!_eqState.enabled) return src;
  return src.replace(_REF_RE, (_, kind, name) => {
    const num = _eqState.labels.get(name);
    if (num == null) { _eqState.unknownRefs.add(name); return "?"; }
    return kind === "eqref" ? `(${num})` : String(num);
  });
}

const CALLOUT_RE = /\[!(NOTE|TIP|WARNING|CAUTION|IMPORTANT)\]/i;
const CALLOUT_HUES = { NOTE: 210, TIP: 145, WARNING: 40, CAUTION: 25, IMPORTANT: 345 };
const CALLOUT_ICONS = { NOTE: "ℹ️", TIP: "💡", WARNING: "⚠️", CAUTION: "🔥", IMPORTANT: "❗" };

marked.use({
  gfm: true,
  breaks: false,
  // We deliberately do NOT escape inline HTML so the user can author
  // markdown that includes html/css. Files come from the user's disk.
  renderer: {
    heading({ text, depth, raw }) {
      // Use the same slug() function as extractHeadings so outline IDs match.
      const rawText = raw.replace(/^#{1,6}\s+/, "").trim();
      const id = slug(rawText);
      const anchor = `<a class="heading-anchor" data-heading-link="${id}" href="#${id}" title="Copy link to heading" aria-label="Copy link to heading">#</a>`;
      return `<h${depth} id="${id}">${text}${anchor}</h${depth}>\n`;
    },
    code({ text, lang }) {
      const language = (lang || "").trim();

      // Mermaid: hand the source off to mermaid.run() later — see scheduleMermaid().
      if (language === "mermaid") {
        return `<pre class="mermaid">${escapeHtmlBasic(text)}</pre>\n`;
      }

      let body = "";
      if (window.hljs && language && hljs.getLanguage(language)) {
        try { body = hljs.highlight(text, { language, ignoreIllegals: true }).value; }
        catch (_) { body = escapeHtmlBasic(text); }
      } else if (window.hljs && text.trim()) {
        try { body = hljs.highlightAuto(text).value; }
        catch (_) { body = escapeHtmlBasic(text); }
      } else {
        body = escapeHtmlBasic(text);
      }
      const cls = `hljs${language ? " language-" + language : ""}`;
      const label = language ? `<span class="lang-label">${escapeHtmlBasic(language)}</span>` : "";
      // Encode the raw source so the copy button can hand back the original.
      const raw = encodeURIComponent(text);
      const copyBtn = `<button class="code-copy" data-copy="${raw}" title="Copy code" aria-label="Copy code">${"⧉"}</button>`;
      return `<pre>${label}${copyBtn}<code class="${cls}">${body}</code></pre>\n`;
    },
    blockquote({ text }) {
      const m = text.match(new RegExp("^<p>" + CALLOUT_RE.source, "i"));
      if (!m) return `<blockquote>${text}</blockquote>\n`;
      const type = m[1].toUpperCase();
      const body = text.replace(/^<p>\[!(?:NOTE|TIP|WARNING|CAUTION|IMPORTANT)\](<br\s*\/?>)?/i, "<p>").replace(/^<p><\/p>/, "");
      return `<div class="callout callout-${type.toLowerCase()}" style="--callout-hue:${CALLOUT_HUES[type]}"><div class="callout-header">${CALLOUT_ICONS[type]} ${type}</div><div class="callout-body">${body}</div></div>\n`;
    },
    // Image sizing: ![alt](url "=300x") sets max-width to 300px.
    image({ href, title, text }) {
      const sizeM = (title || "").match(/^=(\d+)x?$/);
      const style = sizeM ? ` style="max-width:${sizeM[1]}px"` : "";
      const titleAttr = title && !sizeM ? ` title="${escapeHtmlBasic(title)}"` : "";
      return `<img src="${href}" alt="${escapeHtmlBasic(text)}"${titleAttr}${style}>`;
    },
  },
  extensions: [
    // Inline math: $x^2$ — requires non-whitespace at both boundaries so
    // dollar signs in prose ("It costs $5 to $10") don't false-match.
    {
      name: "inlineMath",
      level: "inline",
      start(src) { return src.indexOf("$"); },
      tokenizer(src) {
        const m = src.match(/^\$(\S(?:[^$\n]*?\S)?)\$(?!\d)/);
        if (m) return { type: "inlineMath", raw: m[0], text: m[1] };
      },
      renderer(t) {
        const src = _resolveMathRefs(t.text);
        if (window.katex) {
          try { return _katexRender(src, false); }
          catch (_) {}
        }
        return `<span class="math-inline">${escapeHtmlBasic(src)}</span>`;
      },
    },
    // Block math: $$ ... $$ on its own lines.
    {
      name: "blockMath",
      level: "block",
      start(src) { return src.indexOf("$$"); },
      tokenizer(src) {
        const m = src.match(/^\$\$\n?([\s\S]+?)\n?\$\$(?:\n+|$)/);
        if (m) return { type: "blockMath", raw: m[0], text: m[1] };
      },
      renderer(t) {
        // Strip \label / \nonumber / \notag — KaTeX doesn't understand them
        // and the number is rendered by us in the wrapper anyway.
        const cleaned = t.text
          .replace(_LABEL_RE, "")
          .replace(_NONUMBER_RE, "")
          .trim();
        const num = _eqState.enabled ? (_eqState.numbers[_eqState.blockIdx] ?? null) : null;
        _eqState.blockIdx += 1;
        const inner = (window.katex)
          ? (() => { try { return _katexRender(cleaned, true); } catch (_) { return escapeHtmlBasic(cleaned); } })()
          : escapeHtmlBasic(cleaned);
        if (num == null) {
          return `<div class="math-block"><div class="math-body">${inner}</div></div>`;
        }
        return `<div class="math-block has-number"><div class="math-body">${inner}</div><div class="math-num" aria-label="Equation ${num}">(${num})</div></div>`;
      },
    },
    // Wikilinks: [[Note Name]] or [[Note Name|Display Label]]
    {
      name: "wikilink",
      level: "inline",
      start(src) { return src.indexOf("[["); },
      tokenizer(src) {
        const m = src.match(/^\[\[([^\]\n|]+?)(?:\|([^\]\n]+?))?\]\]/);
        if (m) return { type: "wikilink", raw: m[0], target: m[1].trim(), label: (m[2] || m[1]).trim() };
      },
      renderer(t) {
        return `<a class="wikilink" data-target="${escapeHtmlBasic(t.target)}">${escapeHtmlBasic(t.label)}</a>`;
      },
    },
    // ==highlight== → <mark>
    {
      name: "highlight",
      level: "inline",
      start(src) { return src.indexOf("=="); },
      tokenizer(src) {
        const m = src.match(/^==([^=\n]+)==/);
        if (m) return { type: "highlight", raw: m[0], text: m[1] };
      },
      renderer(t) { return `<mark>${t.text}</mark>`; },
    },
    // ^superscript^
    {
      name: "superscript",
      level: "inline",
      start(src) { return src.indexOf("^"); },
      tokenizer(src) {
        const m = src.match(/^\^([^\^\n]+)\^/);
        if (m) return { type: "superscript", raw: m[0], text: m[1] };
      },
      renderer(t) { return `<sup>${t.text}</sup>`; },
    },
    // ~subscript~ (single tilde; ~~ is still strikethrough)
    {
      name: "subscript",
      level: "inline",
      start(src) { return src.indexOf("~"); },
      tokenizer(src) {
        const m = src.match(/^~(?!~)([^~\n]+)~(?!~)/);
        if (m) return { type: "subscript", raw: m[0], text: m[1] };
      },
      renderer(t) { return `<sub>${t.text}</sub>`; },
    },
  ],
});

function escapeHtmlBasic(s) {
  return String(s).replace(/[&<>]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]);
}

// ---------- Mermaid (deferred render) ----------
// Mermaid is ~3 MB. We skip it from the initial HTML and load it on demand
// the first time a mermaid fenced block appears in the document.
let __mermaidLoading = false;
function initMermaid() {
  if (!window.mermaid) return;
  const dark = ["nocturne", "charcoal", "ink"].includes(state.settings.theme);
  try {
    mermaid.initialize({
      startOnLoad: false,
      securityLevel: "loose",
      theme: dark ? "dark" : "default",
      fontFamily: getComputedStyle(document.documentElement)
        .getPropertyValue("--font-sans")
        .trim() || "Inter, sans-serif",
    });
  } catch (_) {}
}
function ensureMermaid(cb) {
  if (window.mermaid) { cb(); return; }
  if (__mermaidLoading) return; // load already in flight; runMermaid will fire on load
  __mermaidLoading = true;
  const s = document.createElement("script");
  s.src = "mermaid.min.js";
  s.onload = () => { __mermaidLoading = false; initMermaid(); cb(); };
  s.onerror = () => { __mermaidLoading = false; };
  document.head.appendChild(s);
}
let __mermaidTimer = null;
function scheduleMermaid() {
  // Only schedule if there are unprocessed mermaid blocks in the preview.
  const preview = document.getElementById("preview-inner");
  if (!preview || !preview.querySelector("pre.mermaid:not([data-processed]):not([data-mermaid-failed])")) return;
  clearTimeout(__mermaidTimer);
  __mermaidTimer = setTimeout(() => ensureMermaid(runMermaid), 250);
}

// Reconcile a container's children against a new HTML string without
// replacing the entire DOM. Compares top-level nodes by outerHTML and only
// replaces the ones that have actually changed. This avoids discarding
// KaTeX/Mermaid subtrees that are identical between renders.
function _applyPreviewDiff(container, html) {
  const tmp = document.createElement("div");
  tmp.innerHTML = html;
  const newKids = Array.from(tmp.children);
  const nNew = newKids.length;
  let i = 0;
  for (; i < nNew; i++) {
    const n = newKids[i];
    const o = container.children[i];
    if (!o) {
      container.appendChild(n);
    } else if (o.outerHTML !== n.outerHTML) {
      container.replaceChild(n, o);
    }
  }
  // Remove any surplus old nodes
  while (container.children.length > nNew) container.removeChild(container.lastChild);
}

// ---------- Block reorder (drag-to-move top-level preview blocks) ----------
// Parses the markdown buffer into top-level block ranges, annotates the rendered
// preview children with data-start-line / data-end-line, and wires HTML5 DnD so
// the user can drag whole blocks (a heading and its descendants for headings)
// to new positions. Source is rewritten on drop and the file marked dirty.

function _isBlankLine(s) { return /^\s*$/.test(s); }

// Count the source-line count consumed by frontmatter, so block parsing
// can start at the right offset.
function _frontmatterLineCount(src) {
  const fm = parseFrontmatter(src || "");
  if (!fm.matched || !fm.consumed) return 0;
  return src.slice(0, fm.consumed).split("\n").length - 1;
}

// Identify the top-level block starting at `lines[i]`. Returns
// { kind, end } where `end` is inclusive. Returns null if line is a
// skip line (blank or footnote-def — neither produces a rendered block).
function _classifyBlockAt(lines, i) {
  const ln = lines[i];
  if (_isBlankLine(ln)) return null;

  // Footnote definition (rendered separately at end, source line skipped)
  if (/^\[\^[^\]]+\]:\s/.test(ln)) {
    let end = i;
    for (let j = i + 1; j < lines.length; j++) {
      if (_isBlankLine(lines[j])) break;
      if (/^\[\^[^\]]+\]:\s/.test(lines[j])) break;
      if (/^#{1,6}\s/.test(lines[j])) break;
      end = j;
    }
    return { kind: "footnote-def", end, skip: true };
  }

  // ATX heading
  const hM = ln.match(/^(#{1,6})\s+\S/);
  if (hM) {
    const level = hM[1].length;
    let end = lines.length - 1;
    for (let j = i + 1; j < lines.length; j++) {
      const hM2 = lines[j].match(/^(#{1,6})\s+\S/);
      if (hM2 && hM2[1].length <= level) { end = j - 1; break; }
    }
    return { kind: "heading", end, level };
  }

  // Fenced code (``` or ~~~)
  const fM = ln.match(/^(`{3,}|~{3,})/);
  if (fM) {
    const fChar = fM[1][0];
    const fLen = fM[1].length;
    const closeRe = new RegExp(`^${fChar === "`" ? "`" : "~"}{${fLen},}\\s*$`);
    let end = lines.length - 1;
    for (let j = i + 1; j < lines.length; j++) {
      if (closeRe.test(lines[j])) { end = j; break; }
    }
    return { kind: "code", end };
  }

  // Display math: $$ alone on a line
  if (/^\$\$\s*$/.test(ln)) {
    let end = lines.length - 1;
    for (let j = i + 1; j < lines.length; j++) {
      if (/^\$\$\s*$/.test(lines[j])) { end = j; break; }
    }
    return { kind: "math", end };
  }
  // $$ inline-open + close on same chunk handled by paragraph fall-through.

  // Horizontal rule
  if (/^([-*_])\s*\1\s*\1[\s\1]*$/.test(ln)) return { kind: "hr", end: i };

  // Blockquote
  if (/^>/.test(ln)) {
    let end = i;
    for (let j = i + 1; j < lines.length; j++) {
      if (_isBlankLine(lines[j])) break;
      if (!/^>/.test(lines[j]) && !/^\s{2,}\S/.test(lines[j])) break;
      end = j;
    }
    return { kind: "blockquote", end };
  }

  // Table: requires a separator line of |---|---| at i+1
  if (/\|/.test(ln) && i + 1 < lines.length && /^\s*\|?\s*:?-{2,}/.test(lines[i + 1]) && /\|/.test(lines[i + 1])) {
    let end = i + 1;
    for (let j = i + 2; j < lines.length; j++) {
      if (_isBlankLine(lines[j])) break;
      if (!/\|/.test(lines[j])) break;
      end = j;
    }
    return { kind: "table", end };
  }

  // List (unordered/ordered). A list ends at a blank line that isn't followed
  // by an indented continuation or another list item.
  if (/^(\s{0,3})([-*+]|\d+[.)])\s+/.test(ln)) {
    let end = i;
    let lastNonBlank = i;
    for (let j = i + 1; j < lines.length; j++) {
      const l = lines[j];
      if (_isBlankLine(l)) {
        // Peek ahead — list continues if next non-blank is indented or another list item.
        let k = j + 1;
        while (k < lines.length && _isBlankLine(lines[k])) k++;
        if (k >= lines.length) break;
        const next = lines[k];
        if (/^(\s{2,})/.test(next) || /^(\s{0,3})([-*+]|\d+[.)])\s+/.test(next)) {
          end = j;
          continue;
        }
        break;
      }
      // Heading or fence at column 0 ends the list.
      if (/^#{1,6}\s/.test(l) || /^(`{3,}|~{3,})/.test(l)) break;
      lastNonBlank = j;
      end = j;
    }
    return { kind: "list", end: lastNonBlank };
  }

  // Raw HTML block
  if (/^<\/?[a-zA-Z][a-zA-Z0-9-]*/.test(ln) || /^<!--/.test(ln)) {
    let end = i;
    try { end = _scanLensBlockHtmlEnd(lines, i); } catch (_) { end = i; }
    return { kind: "html", end };
  }

  // Paragraph: until blank line or block-starter.
  let end = i;
  for (let j = i + 1; j < lines.length; j++) {
    const l = lines[j];
    if (_isBlankLine(l)) break;
    if (/^#{1,6}\s/.test(l)) break;
    if (/^(`{3,}|~{3,})/.test(l)) break;
    if (/^>/.test(l)) break;
    if (/^\$\$\s*$/.test(l)) break;
    if (/^\[\^[^\]]+\]:\s/.test(l)) break;
    end = j;
  }
  return { kind: "paragraph", end };
}

// Walk the source and return top-level block descriptors (rendered ones only,
// in order). Each entry: { startLine, endLine, kind }. Lines are 0-indexed
// into the original source string (frontmatter included).
function parseTopLevelBlocks(src) {
  const out = [];
  if (!src) return out;
  const lines = src.split("\n");
  const fmLines = _frontmatterLineCount(src);
  let i = fmLines;
  while (i < lines.length) {
    if (_isBlankLine(lines[i])) { i++; continue; }
    const info = _classifyBlockAt(lines, i);
    if (!info) { i++; continue; }
    if (!info.skip) {
      out.push({ startLine: i, endLine: info.end, kind: info.kind });
    }
    i = info.end + 1;
  }
  return out;
}

// Annotate first-level children of the preview container with
// data-start-line / data-end-line corresponding to source ranges.
// Children that are not rendered markdown blocks (frontmatter card,
// footnotes section, bib references) are skipped and left unannotated.
function annotateBlockSourceLines(container, src) {
  if (!container || !src) return;
  const blocks = parseTopLevelBlocks(src);
  let bi = 0;
  const skipSelectors = new Set([
    "frontmatter-card",
    "footnotes",
    "bib-refs",
  ]);
  for (const child of Array.from(container.children)) {
    // Skip non-block wrappers injected by renderMarkdown.
    const cls = child.classList;
    let skip = false;
    for (const c of skipSelectors) { if (cls.contains(c)) { skip = true; break; } }
    if (skip) continue;
    if (child.tagName === "SECTION" && child.classList.contains("footnotes")) continue;
    const b = blocks[bi++];
    if (!b) break;
    child.dataset.startLine = String(b.startLine);
    child.dataset.endLine = String(b.endLine);
    child.dataset.blockKind = b.kind;
    child.classList.add("md-block");
  }
}

// Inject drag handles + drop zones into an already-annotated preview.
function injectBlockReorderUi(container) {
  if (!container) return;
  if (state.settings.blockReorder === false) return;
  // Remove any prior UI (the preview-diff may have left stale handles).
  container.querySelectorAll(":scope > .block-drop-zone, :scope > .block-drag-handle").forEach(n => n.remove());
  container.querySelectorAll(":scope > .md-block > .block-drag-handle").forEach(n => n.remove());

  const annotated = Array.from(container.children).filter(c => c.classList.contains("md-block"));
  if (!annotated.length) return;

  // Drop zone before the first block.
  const firstDz = _makeDropZone(0);
  container.insertBefore(firstDz, annotated[0]);

  for (let i = 0; i < annotated.length; i++) {
    const el = annotated[i];
    // Drag handle inside the block (positioned via CSS).
    const handle = document.createElement("button");
    handle.type = "button";
    handle.className = "block-drag-handle";
    handle.setAttribute("draggable", "true");
    handle.setAttribute("aria-label", "Drag to reorder block");
    handle.title = "Drag to reorder";
    handle.textContent = "⋮⋮";
    el.appendChild(handle);
    el.classList.add("md-block-host");

    // Drop zone after each block.
    const dz = _makeDropZone(i + 1);
    if (el.nextSibling) container.insertBefore(dz, el.nextSibling);
    else container.appendChild(dz);
  }
}

function _makeDropZone(index) {
  const dz = document.createElement("div");
  dz.className = "block-drop-zone";
  dz.dataset.dropIndex = String(index);
  return dz;
}

// ---- Drag state (lives on the active container) ----
let _blockDrag = null; // { src, container, blocks }

function _getOrderedBlocks(container) {
  return Array.from(container.children).filter(c => c.classList.contains("md-block"));
}

function _handleBlockDragStart(e) {
  const handle = e.target.closest(".block-drag-handle");
  if (!handle) return;
  const block = handle.closest(".md-block");
  if (!block) return;
  const container = block.parentElement;
  const ordered = _getOrderedBlocks(container);
  const idx = ordered.indexOf(block);
  if (idx < 0) return;
  _blockDrag = { container, fromIndex: idx, block };
  block.classList.add("block-dragging");
  try {
    e.dataTransfer.effectAllowed = "move";
    // Set drag image to the whole block so the user sees what's moving.
    e.dataTransfer.setData("text/x-simple-mark-block", String(idx));
    e.dataTransfer.setDragImage(block, 16, 16);
  } catch (_) {}
}

function _handleBlockDragEnd() {
  if (_blockDrag && _blockDrag.block) _blockDrag.block.classList.remove("block-dragging");
  document.querySelectorAll(".block-drop-zone.dropping").forEach(n => n.classList.remove("dropping"));
  _blockDrag = null;
}

function _handleBlockDragOver(e) {
  if (!_blockDrag) return;
  const dz = e.target.closest(".block-drop-zone");
  if (!dz || dz.parentElement !== _blockDrag.container) return;
  e.preventDefault();
  try { e.dataTransfer.dropEffect = "move"; } catch (_) {}
  if (!dz.classList.contains("dropping")) {
    document.querySelectorAll(".block-drop-zone.dropping").forEach(n => n.classList.remove("dropping"));
    dz.classList.add("dropping");
  }
}

function _handleBlockDragLeave(e) {
  const dz = e.target.closest(".block-drop-zone");
  if (dz) dz.classList.remove("dropping");
}

function _handleBlockDrop(e) {
  if (!_blockDrag) return;
  const dz = e.target.closest(".block-drop-zone");
  if (!dz || dz.parentElement !== _blockDrag.container) return;
  e.preventDefault();
  const toIndex = parseInt(dz.dataset.dropIndex, 10);
  const fromIndex = _blockDrag.fromIndex;
  _handleBlockDragEnd();
  if (!Number.isFinite(toIndex)) return;
  if (toIndex === fromIndex || toIndex === fromIndex + 1) return; // no-op
  applyBlockReorder(fromIndex, toIndex);
}

// Rewrite the active file's content so the block at `fromIndex` is moved to
// the position represented by `toIndex` (a drop-zone index in the rendered
// ordering). Marks dirty, autosaves, re-renders.
function applyBlockReorder(fromIndex, toIndex) {
  const a = activeFile();
  if (!a) return;
  const blocks = parseTopLevelBlocks(a.content);
  if (fromIndex < 0 || fromIndex >= blocks.length) return;
  if (toIndex < 0 || toIndex > blocks.length) return;
  const lines = a.content.split("\n");
  const src = blocks[fromIndex];
  // Extract the lifted slice (inclusive). Include the trailing blank line
  // immediately after the block if there is one, so paragraph spacing is
  // preserved on the move.
  let cutEnd = src.endLine + 1;
  if (cutEnd < lines.length && _isBlankLine(lines[cutEnd])) cutEnd++;
  const lifted = lines.slice(src.startLine, cutEnd);

  // Compute the line position for the drop. toIndex N means "before block N"
  // (or after the last block when N === blocks.length).
  let insertLine;
  if (toIndex >= blocks.length) {
    insertLine = lines.length;
  } else {
    insertLine = blocks[toIndex].startLine;
  }

  // Splice out the lifted range first, adjust the insert index if we removed
  // lines before it.
  const before = lines.slice(0, src.startLine);
  const after = lines.slice(cutEnd);
  let remaining = before.concat(after);
  if (insertLine > src.startLine) insertLine -= (cutEnd - src.startLine);

  // Ensure a blank separator before the insertion point so blocks don't fuse.
  if (insertLine > 0 && remaining[insertLine - 1] != null && !_isBlankLine(remaining[insertLine - 1])
      && (!lifted.length || !_isBlankLine(lifted[0]))) {
    remaining.splice(insertLine, 0, "");
    insertLine++;
  }
  // Ensure a blank separator after the lifted block when the following line is
  // not blank and the lifted block doesn't already end with a blank line.
  const liftedEndsBlank = lifted.length > 0 && _isBlankLine(lifted[lifted.length - 1]);
  const followIsBlank = insertLine < remaining.length && _isBlankLine(remaining[insertLine]);
  if (lifted.length > 0 && !liftedEndsBlank && insertLine < remaining.length && !followIsBlank) {
    lifted.push("");
  }

  const finalLines = remaining.slice(0, insertLine).concat(lifted, remaining.slice(insertLine));
  const next = finalLines.join("\n");
  if (next === a.content) return;

  a.content = next;
  a.dirty = true;

  // Keep the editor textarea (split/edit modes) in sync.
  const ta = document.getElementById("editor-area");
  if (ta) ta.value = a.content;

  schedulePreviewRender();
  scheduleAutoSave();
  renderTitle();
  renderTabs();
  renderStatus();
}

// Walk every visible preview container and (re)annotate + (re)inject UI.
function refreshBlockReorderUi() {
  const a = activeFile();
  if (!a) return;
  const containers = [
    document.getElementById("preview-inner"),
    document.querySelector(".single:not(.review-mode) .reader-inner"),
    document.querySelector(".single.review-mode .reader-inner"),
  ].filter(Boolean);
  for (const c of containers) {
    // Strip any leftover drop zones / handles before re-annotating, so the
    // block walker sees a clean child list.
    c.querySelectorAll(":scope > .block-drop-zone").forEach(n => n.remove());
    c.querySelectorAll(":scope > .md-block > .block-drag-handle").forEach(n => n.remove());
    for (const ch of Array.from(c.children)) {
      ch.classList.remove("md-block", "md-block-host", "block-dragging");
      delete ch.dataset.startLine;
      delete ch.dataset.endLine;
      delete ch.dataset.blockKind;
    }
    if (state.settings.blockReorder === false) continue;
    annotateBlockSourceLines(c, a.content);
    injectBlockReorderUi(c);
  }
}

// Sortable tables — click a <th> in the preview to sort rows by that column.
// Source markdown is never mutated; this is a view-only transform on the
// rendered DOM. Cycle: asc → desc → unsorted (original DOM order).
function _sortableNumericValue(s) {
  // Strip currency, percent, commas, surrounding whitespace; if what's left
  // parses cleanly as a float, return it; otherwise NaN.
  const t = String(s == null ? "" : s).trim().replace(/[$£€¥,%]/g, "").replace(/\s+/g, "");
  if (t === "") return NaN;
  const n = parseFloat(t);
  return Number.isFinite(n) && /^-?\d*\.?\d+(?:[eE][+-]?\d+)?$/.test(t) ? n : NaN;
}
function _sortTableByColumn(table, th) {
  const colHeaders = Array.from(th.parentElement.children);
  const colIndex = colHeaders.indexOf(th);
  if (colIndex < 0) return;
  // Cycle state lives on the table itself.
  const cur = table.getAttribute("data-sort-col");
  const curDir = table.getAttribute("data-sort-dir") || "";
  let dir;
  if (String(colIndex) !== cur)      dir = "asc";
  else if (curDir === "asc")          dir = "desc";
  else if (curDir === "desc")         dir = "none";
  else                                dir = "asc";

  // Operate per <tbody> so multi-body tables stay grouped.
  const bodies = table.tBodies && table.tBodies.length
    ? Array.from(table.tBodies)
    : [table];
  for (const tb of bodies) {
    const rows = Array.from(tb.rows).filter(r => r.parentElement.tagName !== "THEAD");
    if (!rows.length) continue;
    // Snapshot the original order once so we can restore on the "none" step.
    if (!tb.__origOrder) tb.__origOrder = rows.slice();
    if (dir === "none") {
      for (const r of tb.__origOrder) tb.appendChild(r);
      continue;
    }
    const cells = rows.map(r => {
      const c = r.children[colIndex];
      return (c ? c.textContent : "").trim();
    });
    const numeric = cells.every(v => v === "" || !Number.isNaN(_sortableNumericValue(v)))
                 && cells.some(v => v !== "" && !Number.isNaN(_sortableNumericValue(v)));
    const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });
    const idx = rows.map((r, i) => i);
    idx.sort((ai, bi) => {
      const av = cells[ai], bv = cells[bi];
      const aE = av === "", bE = bv === "";
      if (aE && bE) return 0;
      if (aE) return 1;   // empties to the end regardless of dir
      if (bE) return -1;
      let cmp;
      if (numeric) {
        cmp = _sortableNumericValue(av) - _sortableNumericValue(bv);
      } else {
        cmp = collator.compare(av, bv);
      }
      return dir === "asc" ? cmp : -cmp;
    });
    for (const i of idx) tb.appendChild(rows[i]);
  }

  // Update indicator state.
  table.setAttribute("data-sort-col", dir === "none" ? "" : String(colIndex));
  table.setAttribute("data-sort-dir", dir === "none" ? "" : dir);
  for (const h of colHeaders) {
    h.removeAttribute("data-sort-active");
    h.setAttribute("aria-sort", "none");
  }
  if (dir !== "none") {
    th.setAttribute("data-sort-active", dir);
    th.setAttribute("aria-sort", dir === "asc" ? "ascending" : "descending");
  }
}
function enhanceTables(container) {
  if (!container) return;
  const enabled = state.settings.sortableTables !== false;
  const tables = container.querySelectorAll("table");
  for (const table of tables) {
    if (!enabled) {
      if (table.dataset.sortable === "1") {
        table.removeAttribute("data-sortable");
        table.removeAttribute("data-sort-col");
        table.removeAttribute("data-sort-dir");
        table.querySelectorAll("th[data-sort-bound]").forEach(h => {
          h.removeAttribute("data-sort-bound");
          h.removeAttribute("data-sort-active");
          h.removeAttribute("aria-sort");
          h.removeAttribute("tabindex");
          h.removeAttribute("role");
        });
      }
      continue;
    }
    table.dataset.sortable = "1";
    const heads = table.querySelectorAll("thead th, tr:first-child th");
    for (const th of heads) {
      if (th.dataset.sortBound === "1") continue;
      th.dataset.sortBound = "1";
      th.setAttribute("tabindex", "0");
      th.setAttribute("role", "button");
      th.setAttribute("aria-sort", "none");
      th.addEventListener("click", (e) => {
        e.preventDefault();
        _sortTableByColumn(table, th);
      });
      th.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          _sortTableByColumn(table, th);
        }
      });
    }
  }
}

let __renderTimer = null;
// Scale the debounce delay with document size so the parser is never
// triggered faster than it can complete. Thresholds are conservative:
//   < 500 lines  → 150 ms (feels instant)
//   500–2000     → 300 ms (noticeable but acceptable)
//   > 2000 lines → 500 ms (large academic doc; user expects a pause)
function _previewDelay(content) {
  const lines = (content.match(/\n/g) || []).length;
  if (lines > 2000) return 500;
  if (lines > 500)  return 300;
  return 150;
}
function schedulePreviewRender() {
  clearTimeout(__renderTimer);
  const a = activeFile();
  const delay = a ? _previewDelay(a.content) : 150;
  __renderTimer = setTimeout(() => {
    const af = activeFile();
    if (!af) return;
    const preview = document.getElementById("preview-inner");
    if (preview) {
      // Strip block-reorder UI before diffing so its DOM noise doesn't
      // confuse the child-by-child comparison.
      preview.querySelectorAll(":scope > .block-drop-zone").forEach(n => n.remove());
      preview.querySelectorAll(":scope > .md-block > .block-drag-handle").forEach(n => n.remove());
      _applyPreviewDiff(preview, renderMarkdown(af.content, af.path).html);
      enhanceTables(preview);
      scheduleMermaid();
      refreshBlockReorderUi();
    }
    renderOutline();
    renderAnnotations();
  }, delay);
}

let __hlRaf = null;
function scheduleHighlight() {
  if (__hlRaf) return;
  __hlRaf = requestAnimationFrame(() => {
    __hlRaf = null;
    updateHighlight();
  });
}
async function runMermaid() {
  if (!window.mermaid) return;
  const nodes = document.querySelectorAll("pre.mermaid:not([data-processed]):not([data-mermaid-failed])");
  if (!nodes.length) return;
  // Render each node individually so a single bad diagram doesn't fail the
  // whole batch and leave the rest unrendered.
  for (const node of nodes) {
    const source = node.textContent || "";
    try {
      await mermaid.run({ nodes: [node] });
    } catch (err) {
      const msg = String((err && err.message) || err);
      node.removeAttribute("data-processed");
      node.setAttribute("data-mermaid-failed", "1");
      node.classList.add("mermaid-failed");
      // Replace the node's content with a readable error + the source so the
      // user can still see what they wrote and fix it.
      node.innerHTML = `
        <div class="mermaid-error">
          <div class="mermaid-error-title">Mermaid failed to render</div>
          <pre class="mermaid-error-msg">${escapeHtmlBasic(msg)}</pre>
          <details><summary>Show source</summary><pre class="mermaid-error-src">${escapeHtmlBasic(source)}</pre></details>
        </div>`;
    }
  }
}

// ---------- Inline mermaid live preview ----------
// Caret-aware floating panel: when the user is editing inside a fenced
// mermaid block, surface a live render next to the editor. Re-renders are
// debounced and use mermaid.render directly (no document re-render) so
// fast typing never starves the main render pipeline.
let __mermaidLivePanel = null;
let __mermaidLiveTimer = null;
let __mermaidLiveSeq = 0;          // monotonic; lets us drop stale async results
let __mermaidLiveDismissed = false; // user-closed; stays hidden until caret leaves the block
let __mermaidLiveLastSource = "";
let __mermaidLiveLastBlockKey = null;

// Scan `src` once with a small state machine and return the fenced block
// containing `caret` if it's tagged `mermaid`. Returns { source } or null.
function mermaidBlockAtCaret(src, caret) {
  if (!src) return null;
  const fenceRe = /^(\s*)(`{3,}|~{3,})([^\n]*)$/gm;
  let m;
  let open = null; // { fence, langOk, contentStart, headerEnd }
  while ((m = fenceRe.exec(src)) !== null) {
    const lineStart = m.index;
    const headerEnd = m.index + m[0].length;
    if (!open) {
      const tag = (m[3] || "").trim().toLowerCase();
      const langOk = tag === "mermaid" || tag.startsWith("mermaid ") || tag.startsWith("mermaid\t");
      // Track opening even if non-mermaid so we correctly skip nested fences.
      open = { fenceLen: m[2].length, fenceChar: m[2][0], langOk, contentStart: headerEnd + 1, openerStart: lineStart };
    } else {
      // Closing fence: same char, length >= opener, no language tag, no extra text on the line.
      if (m[2][0] === open.fenceChar && m[2].length >= open.fenceLen && !(m[3] || "").trim()) {
        if (open.langOk && caret > open.openerStart && caret <= lineStart) {
          return {
            source: src.slice(open.contentStart, lineStart).replace(/\s+$/, ""),
            key: open.openerStart + ":" + lineStart,
          };
        }
        open = null;
      }
    }
  }
  // Unterminated trailing fence — treat the rest of the buffer as the block.
  if (open && open.langOk && caret > open.openerStart) {
    return {
      source: src.slice(open.contentStart).replace(/\s+$/, ""),
      key: open.openerStart + ":eof",
    };
  }
  return null;
}

function ensureMermaidLivePanel() {
  if (__mermaidLivePanel) return __mermaidLivePanel;
  const el = document.createElement("div");
  el.className = "mermaid-live-panel";
  el.setAttribute("role", "complementary");
  el.setAttribute("aria-label", "Mermaid live preview");
  el.innerHTML = `
    <div class="mermaid-live-head">
      <span class="mermaid-live-title">Mermaid preview</span>
      <button type="button" class="mermaid-live-close" aria-label="Close mermaid preview" title="Close">&times;</button>
    </div>
    <div class="mermaid-live-body"><div class="mermaid-live-hint">Loading…</div></div>`;
  // Don't steal focus from the textarea.
  el.addEventListener("mousedown", (e) => { e.preventDefault(); });
  el.querySelector(".mermaid-live-close").addEventListener("click", () => {
    __mermaidLiveDismissed = true;
    hideMermaidLivePanel();
  });
  document.body.appendChild(el);
  __mermaidLivePanel = el;
  return el;
}

function hideMermaidLivePanel() {
  if (__mermaidLivePanel) __mermaidLivePanel.style.display = "none";
  __mermaidLiveLastBlockKey = null;
  __mermaidLiveLastSource = "";
}

function showMermaidLivePanel() {
  const el = ensureMermaidLivePanel();
  el.style.display = "flex";
}

async function renderMermaidLive(source) {
  const seq = ++__mermaidLiveSeq;
  const body = __mermaidLivePanel && __mermaidLivePanel.querySelector(".mermaid-live-body");
  if (!body) return;
  if (!source.trim()) {
    body.innerHTML = `<div class="mermaid-live-hint">Type your diagram…</div>`;
    return;
  }
  if (!window.mermaid) {
    ensureMermaid(() => { if (seq === __mermaidLiveSeq) renderMermaidLive(source); });
    body.innerHTML = `<div class="mermaid-live-hint">Loading mermaid…</div>`;
    return;
  }
  try {
    const id = "mermaid-live-" + seq;
    const { svg } = await window.mermaid.render(id, source);
    if (seq !== __mermaidLiveSeq) return;
    body.innerHTML = svg;
  } catch (err) {
    if (seq !== __mermaidLiveSeq) return;
    const msg = String((err && err.message) || err);
    body.innerHTML = `
      <div class="mermaid-error mermaid-live-err">
        <div class="mermaid-error-title">Mermaid failed to render</div>
        <pre class="mermaid-error-msg">${escapeHtmlBasic(msg)}</pre>
      </div>`;
  }
}

// Called from input/selectionchange/keyup/click on the editor. Cheap up-front
// gate; expensive work (parse + render) is debounced.
function scheduleMermaidLiveProbe() {
  if (state.settings.inlineMermaidPreview === false) { hideMermaidLivePanel(); return; }
  if (state.mode !== "edit") { hideMermaidLivePanel(); return; }
  const ta = document.getElementById("editor-area");
  if (!ta) { hideMermaidLivePanel(); return; }
  const block = mermaidBlockAtCaret(ta.value, ta.selectionStart);
  if (!block) {
    __mermaidLiveDismissed = false; // user moved out — re-arm
    hideMermaidLivePanel();
    return;
  }
  if (__mermaidLiveDismissed && block.key === __mermaidLiveLastBlockKey) return;
  if (block.key !== __mermaidLiveLastBlockKey) {
    __mermaidLiveDismissed = false;
    __mermaidLiveLastBlockKey = block.key;
  }
  if (block.source === __mermaidLiveLastSource && __mermaidLivePanel && __mermaidLivePanel.style.display !== "none") {
    return; // no work needed
  }
  __mermaidLiveLastSource = block.source;
  showMermaidLivePanel();
  clearTimeout(__mermaidLiveTimer);
  __mermaidLiveTimer = setTimeout(() => renderMermaidLive(block.source), 250);
}

// ---------- Citations (inline replacement + References section) ----------
// Pull the first author's family name out of a BibTeX `author` field.
// Handles "Last, First" and "First Last". Joiners with " and ".
function _bibAuthors(field) {
  if (!field) return [];
  return field.split(/\s+and\s+/i).map(s => s.trim()).filter(Boolean);
}
function _bibFamilyName(one) {
  if (!one) return "";
  const t = one.trim();
  if (t.includes(",")) return t.slice(0, t.indexOf(",")).trim();
  const parts = t.split(/\s+/);
  return parts[parts.length - 1] || t;
}
function _bibFullName(one) {
  // "Last, First" -> "First Last"; otherwise leave alone.
  const t = one.trim();
  const c = t.indexOf(",");
  if (c < 0) return t;
  const last = t.slice(0, c).trim();
  const first = t.slice(c + 1).trim();
  return first ? `${first} ${last}` : last;
}
function _bibAuthorYearTag(entry) {
  const authors = _bibAuthors(entry.author);
  const year = entry.year || "n.d.";
  if (authors.length === 0) return `(${entry.key} ${year})`;
  if (authors.length === 1) return `(${_bibFamilyName(authors[0])} ${year})`;
  if (authors.length === 2)
    return `(${_bibFamilyName(authors[0])} & ${_bibFamilyName(authors[1])} ${year})`;
  return `(${_bibFamilyName(authors[0])} et al. ${year})`;
}
function _bibFormattedRef(entry) {
  // Minimal renderer: Author(s) (Year). *Title*. Type-specific suffix.
  const authors = _bibAuthors(entry.author).map(_bibFullName);
  let authorStr;
  if (authors.length === 0) authorStr = "";
  else if (authors.length <= 2) authorStr = authors.join(" & ");
  else authorStr = `${authors.slice(0, -1).join(", ")}, & ${authors[authors.length - 1]}`;
  const year = entry.year ? `(${entry.year})` : "(n.d.)";
  const title = entry.title ? `<em>${escapeHtmlBasic(entry.title)}</em>` : "";
  const parts = [];
  if (authorStr) parts.push(escapeHtmlBasic(authorStr));
  parts.push(year + ".");
  if (title) parts.push(title + ".");
  const kind = (entry.kind || entry.type || "").toLowerCase();
  let suffix = "";
  if (kind === "article" && entry.journal) {
    suffix = escapeHtmlBasic(entry.journal);
    if (entry.volume) {
      suffix += ` ${escapeHtmlBasic(entry.volume)}`;
      if (entry.number) suffix += `(${escapeHtmlBasic(entry.number)})`;
    }
    if (entry.pages) suffix += `, ${escapeHtmlBasic(entry.pages)}`;
    suffix += ".";
  } else if (kind === "book" && entry.publisher) {
    suffix = `${escapeHtmlBasic(entry.publisher)}.`;
  } else if ((kind === "inproceedings" || kind === "incollection") && entry.booktitle) {
    suffix = `In ${escapeHtmlBasic(entry.booktitle)}`;
    if (entry.pages) suffix += `, ${escapeHtmlBasic(entry.pages)}`;
    if (entry.publisher) suffix += `. ${escapeHtmlBasic(entry.publisher)}`;
    suffix += ".";
  } else if (entry.publisher) {
    suffix = `${escapeHtmlBasic(entry.publisher)}.`;
  }
  return [parts.join(" "), suffix].filter(Boolean).join(" ");
}

// Walk the rendered HTML, replace `@key` matches inside text nodes (skipping
// <code>, <pre>, <a>, headings, math). Returns { html, cited } where `cited`
// is the ordered list of unique keys in first-appearance order, plus the
// resolved entry (or null when unknown).
function _renderCitationsInHtml(html, style) {
  if (style === "none" || !html || __bibIndex.length === 0) {
    return { html, cited: [] };
  }
  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, "text/html");
  const root = doc.body.firstChild;
  if (!root) return { html, cited: [] };

  const cited = [];               // ordered unique keys (only resolved ones get numbered)
  const orderIndex = new Map();   // key -> 1-based number for "numbered"
  const SKIP_TAGS = new Set(["CODE", "PRE", "SCRIPT", "STYLE", "A"]);

  const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      let p = node.parentNode;
      while (p && p !== root) {
        if (p.nodeType === 1 && SKIP_TAGS.has(p.tagName)) return NodeFilter.FILTER_REJECT;
        p = p.parentNode;
      }
      return NodeFilter.FILTER_ACCEPT;
    },
  });

  const re = /(^|[^A-Za-z0-9_/])@([A-Za-z][A-Za-z0-9_:\-]*)/g;
  const targets = [];
  let n;
  while ((n = walker.nextNode())) targets.push(n);

  for (const textNode of targets) {
    const text = textNode.nodeValue;
    if (!text.includes("@")) continue;
    re.lastIndex = 0;
    let last = 0;
    let m;
    const frag = doc.createDocumentFragment();
    let touched = false;
    while ((m = re.exec(text))) {
      const before = m[1];
      const key = m[2];
      const entry = __bibByKey.get(key);
      if (!entry) continue; // leave unknown @keys as-is
      touched = true;
      const startIdx = m.index + before.length;
      if (startIdx > last) frag.appendChild(doc.createTextNode(text.slice(last, startIdx)));
      let num = orderIndex.get(key);
      if (num == null) {
        num = cited.length + 1;
        orderIndex.set(key, num);
        cited.push({ key, entry });
      }
      const span = doc.createElement("a");
      span.className = "bib-cite";
      span.setAttribute("href", `#bib-${key}`);
      span.setAttribute("data-bib-key", key);
      const title = _bibFormattedRef(entry).replace(/<[^>]+>/g, "");
      if (title) span.setAttribute("title", title);
      span.textContent = style === "author-year"
        ? _bibAuthorYearTag(entry)
        : `[${num}]`;
      frag.appendChild(span);
      last = m.index + m[0].length;
    }
    if (!touched) continue;
    if (last < text.length) frag.appendChild(doc.createTextNode(text.slice(last)));
    textNode.parentNode.replaceChild(frag, textNode);
  }

  if (cited.length === 0) {
    return { html: root.innerHTML, cited };
  }

  // Build the References section, sorted per style.
  let ordered = cited.slice();
  if (style === "author-year") {
    ordered.sort((a, b) => {
      const fa = _bibFamilyName(_bibAuthors(a.entry.author)[0] || a.entry.key).toLowerCase();
      const fb = _bibFamilyName(_bibAuthors(b.entry.author)[0] || b.entry.key).toLowerCase();
      if (fa !== fb) return fa < fb ? -1 : 1;
      const ya = a.entry.year || "";
      const yb = b.entry.year || "";
      return ya < yb ? -1 : ya > yb ? 1 : 0;
    });
  }
  const isNumbered = style !== "author-year";
  const listTag = isNumbered ? "ol" : "ul";
  const items = ordered.map(({ key, entry }) => {
    const body = _bibFormattedRef(entry);
    return `<li id="bib-${escapeHtmlBasic(key)}" data-bib-key="${escapeHtmlBasic(key)}">${body}</li>`;
  }).join("");
  const section = `<section class="bib-refs" aria-label="References"><h2>References</h2><${listTag}>${items}</${listTag}></section>`;
  return { html: root.innerHTML + section, cited };
}

function renderMarkdown(src, filePath = null) {
  src = src || "";

  let fmCard = "";
  const fm = parseFrontmatter(src);
  if (fm.matched) {
    src = src.slice(fm.consumed);
    if (fm.fields.length) {
      const title = fm.byKey.title;
      const titleHtml = title != null ? `<div class="fm-title">${escapeHtmlBasic(title)}</div>` : "";
      const otherEntries = fm.fields.filter(([k]) => k !== "title");
      const renderVal = (v) => Array.isArray(v)
        ? v.map(x => `<span class="fm-tag">${escapeHtmlBasic(String(x))}</span>`).join(" ")
        : escapeHtmlBasic(String(v));
      const dlHtml = otherEntries.length
        ? `<dl class="fm-fields">${otherEntries.map(([k, v]) => `<dt>${escapeHtmlBasic(k)}</dt><dd>${renderVal(v)}</dd>`).join("")}</dl>`
        : "";
      fmCard = `<div class="frontmatter-card">${titleHtml}${dlHtml}</div>`;
    }
  }

  const defs = new Map();
  const order = [];
  src = src.replace(/^\[\^([^\]]+)\]:[ \t]+([\s\S]*?)(?=\n(?!\s)|\n\[\^|\n---|\n#{1,6}\s|$)/gm, (_, id, text) => {
    if (!defs.has(id)) defs.set(id, text.replace(/\n[ \t]{2,}/g, " ").trim());
    return "";
  });

  let refIndex = 0;
  const indexMap = new Map();
  src = src.replace(/\[\^([^\]]+)\]/g, (_, id) => {
    if (!indexMap.has(id)) {
      indexMap.set(id, ++refIndex);
      order.push(id);
    }
    const n = indexMap.get(id);
    return `<sup class="fn-ref"><a href="#fn-${id}" id="fnref-${id}">[${n}]</a></sup>`;
  });

  src = processCriticMarkup(src, state.criticMode);

  _eqState.enabled = state.settings.equationNumbering !== false;
  _eqState.unknownRefs = new Set();
  _eqState.blockIdx = 0;
  if (_eqState.enabled) {
    const scan = scanEquationLabels(src);
    _eqState.labels = scan.labels;
    _eqState.numbers = scan.numbers;
  } else {
    _eqState.labels = new Map();
    _eqState.numbers = [];
  }

  let html = marked.parse(src);

  // Make task-list checkboxes interactive: remove disabled, add index for click handling.
  let _taskIdx = 0;
  html = html.replace(/<input disabled="" type="checkbox"/g,
    () => `<input data-task-idx="${_taskIdx++}" type="checkbox"`);

  if (order.length) {
    const lis = order.map(id => {
      const text = defs.has(id) ? marked.parseInline(defs.get(id)) : "";
      return `<li id="fn-${id}">${text}<a href="#fnref-${id}" class="fn-back" aria-label="Back">↩</a></li>`;
    }).join("");
    html += `<section class="footnotes" aria-label="Footnotes"><hr class="footnote-sep"><ol>${lis}</ol></section>`;
  }

  // Inline citation replacement + References section.
  const citeStyle = state.settings.citationStyle || "numbered";
  if (citeStyle !== "none") {
    html = _renderCitationsInHtml(html, citeStyle).html;
  }

  html = sanitizePreviewHtml(html);

  const headings = extractHeadings(src || "");
  return { html: fmCard + html, headings };
}

// ---------- Lens: parse markdown into prose / raw-HTML segments ----------
// Lens mode renders raw HTML blocks inline (as they'll look once rendered)
// while leaving plain markdown source untouched. The parser splits source
// into ordered segments tagged as either 'prose' (markdown source) or
// 'html' (block-level raw HTML passthrough).
const _LENS_VOID_HTML = new Set([
  "area","base","br","col","embed","hr","img","input","link","meta",
  "param","source","track","wbr"
]);

function parseLensSegments(src) {
  const lines = (src || "").split("\n");
  const segs = [];
  let i = 0;
  let proseStart = 0;

  function pushProse(end) {
    if (proseStart < end)
      segs.push({ type: "prose", startLine: proseStart, endLine: end - 1,
                  text: lines.slice(proseStart, end).join("\n") });
  }

  while (i < lines.length) {
    const ln = lines[i];

    // Fenced code block: ``` or ~~~
    const fenceM = ln.match(/^(`{3,}|~{3,})/);
    if (fenceM) {
      pushProse(i);
      const fChar = fenceM[1][0] === "`" ? "`" : "~";
      const fLen = fenceM[1].length;
      const closRe = new RegExp(`^${fChar === "`" ? "`" : "~"}{${fLen},}\\s*$`);
      let end = lines.length - 1;
      for (let j = i + 1; j < lines.length; j++) {
        if (closRe.test(lines[j])) { end = j; break; }
      }
      segs.push({ type: "code", startLine: i, endLine: end,
                  text: lines.slice(i, end + 1).join("\n") });
      i = end + 1;
      proseStart = i;
      continue;
    }

    // Block math: $$ alone on a line
    if (/^\$\$\s*$/.test(ln)) {
      pushProse(i);
      let end = lines.length - 1;
      for (let j = i + 1; j < lines.length; j++) {
        if (/^\$\$\s*$/.test(lines[j])) { end = j; break; }
      }
      segs.push({ type: "math", startLine: i, endLine: end,
                  text: lines.slice(i, end + 1).join("\n") });
      i = end + 1;
      proseStart = i;
      continue;
    }

    // Raw HTML block
    if (/^<\/?[a-zA-Z][a-zA-Z0-9-]*/.test(ln) || /^<!--/.test(ln)) {
      pushProse(i);
      const end = _scanLensBlockHtmlEnd(lines, i);
      segs.push({ type: "html", startLine: i, endLine: end,
                  text: lines.slice(i, end + 1).join("\n") });
      i = end + 1;
      proseStart = i;
      continue;
    }

    i++;
  }
  pushProse(lines.length);
  return segs;
}

function _scanLensBlockHtmlEnd(lines, start) {
  let depth = 0;
  let inComment = /^<!--/.test(lines[start]);
  const tagRe = /<!--|-->|<\/?([a-zA-Z][a-zA-Z0-9-]*)([^>]*?)(\/?)>/g;
  for (let i = start; i < lines.length; i++) {
    // Strip inline code spans so tags inside backticks don't skew the depth counter.
    const ln = lines[i].replace(/`[^`]*`/g, m => " ".repeat(m.length));
    tagRe.lastIndex = 0;
    let m;
    while ((m = tagRe.exec(ln))) {
      if (m[0] === "<!--") { inComment = true; continue; }
      if (m[0] === "-->") { inComment = false; continue; }
      if (inComment) continue;
      const tag = (m[1] || "").toLowerCase();
      const isClose = m[0].startsWith("</");
      const selfClose = m[3] === "/";
      if (_LENS_VOID_HTML.has(tag) || selfClose) continue;
      if (isClose) depth = Math.max(0, depth - 1);
      else depth++;
    }
    if (!inComment && depth === 0) return i;
  }
  return lines.length - 1;
}

// Build the Lens-mode DOM. Each html segment carries its original source as
// JSON in data-source so we can round-trip cleanly when serializing back.
function renderLensDom(content) {
  const segs = parseLensSegments(content || "");
  const parts = segs.map(seg => {
    const srcAttr = escapeHtml(JSON.stringify(seg.text));
    const range = `data-start="${seg.startLine}" data-end="${seg.endLine}"`;
    if (seg.type === "prose") {
      return `<pre class="lens-seg lens-prose" data-kind="prose" ${range} data-source="${srcAttr}" contenteditable="true" spellcheck="true">${escapeHtmlBasic(seg.text)}</pre>`;
    }
    // code, math, and html segments: render the content, peel to show source
    const rendered = sanitizePreviewHtml(marked.parse(seg.text));
    const extraClass = seg.type !== "html" ? ` lens-${seg.type}` : "";
    return `<div class="lens-seg lens-html${extraClass}" data-kind="html" data-ltype="${seg.type}" ${range} data-source="${srcAttr}" contenteditable="false"><span class="lens-glyph" aria-hidden="true">&#9676;</span><div class="lens-html-render md">${rendered}</div></div>`;
  });
  return `<div class="lens" id="lens-area" role="textbox" aria-multiline="true" aria-label="Document editor">${parts.join("")}</div>`;
}

// Extract the language tag from a fenced code block's first line.
function _fenceLang(src) {
  const m = src.match(/^(?:`{3,}|~{3,})(\S*)/);
  return m ? m[1].toLowerCase() : "";
}

// Apply hljs highlighting to a peeled source pre. Safe to call with no hljs.
function _highlightPeelPre(pre, ltype, src) {
  if (!window.hljs || !pre) return;
  if (ltype === "math") return; // LaTeX rarely bundled; leave plain
  const lang = ltype === "code" ? _fenceLang(src) : "html";
  if (!lang) return; // no language hint; leave plain
  try {
    const result = hljs.getLanguage(lang)
      ? hljs.highlight(src, { language: lang, ignoreIllegals: true })
      : hljs.highlightAuto(src, ["html", "xml", "css"]);
    pre.innerHTML = result.value;
    pre.classList.add("hljs");
  } catch { /* leave plain on error */ }
}

// Read the Lens DOM back into a single markdown string. Prose segments
// contribute their current edited text; HTML segments contribute either
// the live peeled source (if currently editing as raw HTML) or the
// preserved data-source from when the segment was rendered.
function serializeLensDom() {
  const lens = document.getElementById("lens-area");
  if (!lens) return null;
  const parts = [];
  for (const seg of lens.children) {
    const kind = seg.dataset.kind;
    if (kind === "prose") {
      parts.push(seg.innerText.replace(/\r\n/g, "\n").replace(/\n$/, ""));
    } else if (kind === "html") {
      const peel = seg.querySelector(".lens-peel-source");
      if (peel) {
        parts.push(peel.innerText.replace(/\r\n/g, "\n").replace(/\n$/, ""));
      } else {
        try { parts.push(JSON.parse(seg.dataset.source)); }
        catch { parts.push(""); }
      }
    }
  }
  return parts.join("\n");
}

// ---------- Lens: peel-back (rendered ⇄ source) ----------
// HTML segments are rendered at rest. Three forces shift to source:
//   1. proximity — click into the rendered region (caret enters)
//   2. alt-click — peek without moving caret
//   3. pin       — Cmd-. while inside a peeled segment locks it open
// Leaving a transient (non-pinned) peeled segment re-renders it.

function _lensGlyph(state) {
  // ◌ rendered · ◐ transient peel · ● pinned peel · ⚠ broken
  return state === "pin" ? "&#9679;"
       : state === "broken" ? "&#9888;"
       : state ? "&#9680;"
       : "&#9676;";
}

function peelSegment(seg, opts = {}) {
  if (!seg || seg.dataset.kind !== "html") return;
  if (seg.dataset.peeled === "pin") return;
  const pinned = opts.pin === true;
  const moveCaret = opts.moveCaret !== false;
  let src;
  try { src = JSON.parse(seg.dataset.source); } catch { src = ""; }
  seg.contentEditable = "true";
  seg.dataset.peeled = pinned ? "pin" : "1";
  seg.innerHTML = `<span class="lens-glyph" aria-hidden="true">${_lensGlyph(pinned ? "pin" : "1")}</span><pre class="lens-peel-source" spellcheck="false">${escapeHtmlBasic(src)}</pre>`;
  // Apply syntax highlighting to the source view.
  const pre = seg.querySelector(".lens-peel-source");
  _highlightPeelPre(pre, seg.dataset.ltype || "html", src);
  // On first keystroke, strip hljs markup so raw text editing works cleanly.
  if (pre) {
    pre.addEventListener("keydown", () => {
      if (pre.classList.contains("hljs")) {
        const text = pre.innerText;
        pre.innerHTML = escapeHtmlBasic(text);
        pre.classList.remove("hljs");
      }
    }, { once: true });
  }
  if (moveCaret) {
    if (pre) {
      const r = document.createRange();
      r.selectNodeContents(pre);
      r.collapse(true);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(r);
    }
  }
}

function refoldSegment(seg, opts = {}) {
  if (!seg || seg.dataset.kind !== "html") return;
  if (!seg.dataset.peeled) return;
  const force = opts.force === true;
  if (seg.dataset.peeled === "pin" && !force) return;
  const pre = seg.querySelector(".lens-peel-source");
  const currentSrc = pre ? pre.innerText.replace(/\r\n/g, "\n").replace(/\n$/, "") : null;
  if (currentSrc != null) seg.dataset.source = JSON.stringify(currentSrc);
  const src = currentSrc != null ? currentSrc : (() => {
    try { return JSON.parse(seg.dataset.source); } catch { return ""; }
  })();
  let rendered;
  try { rendered = sanitizePreviewHtml(marked.parse(src)); }
  catch {
    seg.dataset.peeled = "broken";
    const g = seg.querySelector(".lens-glyph");
    if (g) g.innerHTML = _lensGlyph("broken");
    return;
  }
  seg.contentEditable = "false";
  delete seg.dataset.peeled;
  seg.innerHTML = `<span class="lens-glyph" aria-hidden="true">${_lensGlyph(null)}</span><div class="lens-html-render md">${rendered}</div>`;
  scheduleMermaid();
}

// Block raw <script> tags and clip <style> so a stray `body{display:none}`
// in user markdown can't blank the editor chrome. We allow the rest of HTML
// passthrough — this isn't a security boundary (it's the user's own doc),
// just guardrails against accidental damage.
function sanitizePreviewHtml(html) {
  // Drop <script>…</script> wholesale, including malformed unclosed ones.
  html = html.replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, "");
  html = html.replace(/<script\b[^>]*>[\s\S]*$/i, "");
  // Wrap any <style> blocks in a non-rendering placeholder + visible note.
  html = html.replace(/<style\b[^>]*>([\s\S]*?)<\/style\s*>/gi, (_, css) => {
    return `<details class="md-style-block"><summary>&lt;style&gt; block (scoped out)</summary><pre>${escapeHtmlBasic(css)}</pre></details>`;
  });
  return html;
}

function slug(text) {
  return text.toLowerCase().replace(/[^a-z0-9\s-]/g, "").trim().replace(/\s+/g, "-");
}

// Strip inline markdown and HTML from a heading string for plain-text display.
function stripHeadingText(text) {
  return text
    .replace(/<[^>]+>/g, "")                       // HTML tags
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")      // images ![alt](url)
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")       // links [text](url)
    .replace(/\[([^\]]*)\]\[[^\]]*\]/g, "$1")      // ref links [text][ref]
    .replace(/\*\*([^*]+)\*\*/g, "$1")             // bold **text**
    .replace(/__([^_]+)__/g, "$1")                 // bold __text__
    .replace(/\*([^*]+)\*/g, "$1")                 // italic *text*
    .replace(/_([^_]+)_/g, "$1")                   // italic _text_
    .replace(/~~([^~]+)~~/g, "$1")                 // strikethrough ~~text~~
    .replace(/`([^`]+)`/g, "$1")                   // inline code `code`
    .trim();
}

// ---------- Frontmatter ----------
// Hand-rolled tolerant parser. NOT a full YAML spec implementation — covers
// the keys 95% of markdown documents actually use: scalars, inline lists
// (`tags: [a, b]`), block lists (subsequent lines prefixed with `- `), and
// quoted strings. Surfaces structural issues for the linter.
const FM_KNOWN_KEYS = [
  "title", "subtitle", "description", "summary", "abstract",
  "tags", "categories", "keywords",
  "author", "authors",
  "date", "created", "updated", "published",
  "draft", "private", "status",
  "slug", "permalink", "url", "aliases",
  "layout", "template", "type",
  "image", "cover", "thumbnail",
  "lang", "language", "license",
  "weight", "order",
];

function parseFrontmatter(src) {
  const out = { matched: false, consumed: 0, fields: [], byKey: {}, issues: [], lineOffset: 0 };
  if (!src.startsWith("---")) return out;
  // First three chars must end with a newline immediately.
  const headerEnd = src.indexOf("\n");
  if (headerEnd === -1 || src.slice(0, headerEnd).trim() !== "---") return out;
  // Find closing fence at line start; tolerate trailing spaces/CR (Windows editors).
  const after = src.slice(headerEnd + 1);
  const closeMatch = after.match(/(^|\n)---[ \t]*(\r?\n|$)/);
  if (!closeMatch) {
    out.matched = true;
    out.issues.push({ line: 0, severity: "error", msg: "Frontmatter is missing its closing ---" });
    out.consumed = src.length;
    return out;
  }
  const closeStart = headerEnd + 1 + closeMatch.index + (closeMatch[1] ? 1 : 0);
  const closeEnd = closeStart + 3 + (closeMatch[2] ? closeMatch[2].length : 0);
  const body = src.slice(headerEnd + 1, closeStart - (closeMatch[1] ? 1 : 0));
  out.matched = true;
  out.consumed = closeEnd;

  const lines = body.split("\n");
  let i = 0;
  const seen = new Set();
  while (i < lines.length) {
    const raw = lines[i];
    const line = raw.replace(/\r$/, "");
    if (!line.trim() || line.trim().startsWith("#")) { i++; continue; }
    const indent = line.match(/^\s*/)[0].length;
    if (indent > 0) { i++; continue; }
    const colon = line.indexOf(":");
    if (colon < 1) {
      out.issues.push({ line: i + 1, severity: "warning", msg: `Frontmatter line ${i + 1} has no key: \`${line.trim()}\`` });
      i++;
      continue;
    }
    const key = line.slice(0, colon).trim();
    let rest = line.slice(colon + 1).trim();
    if (!/^[A-Za-z_][A-Za-z0-9_\-]*$/.test(key)) {
      out.issues.push({ line: i + 1, severity: "warning", msg: `Suspicious frontmatter key \`${key}\`` });
    }
    if (seen.has(key)) {
      out.issues.push({ line: i + 1, severity: "warning", msg: `Duplicate frontmatter key \`${key}\`` });
    }
    seen.add(key);

    let value;
    // Inline list: [a, b, c]
    if (rest.startsWith("[") && rest.endsWith("]")) {
      const inner = rest.slice(1, -1).trim();
      value = inner ? inner.split(",").map(s => stripQuotes(s.trim())) : [];
    } else if (rest === "" && lines[i + 1] && /^\s*-\s+/.test(lines[i + 1])) {
      // Block list
      value = [];
      i++;
      while (i < lines.length && /^\s*-\s+/.test(lines[i])) {
        value.push(stripQuotes(lines[i].replace(/^\s*-\s+/, "").trim()));
        i++;
      }
      out.fields.push([key, value]);
      out.byKey[key] = value;
      continue;
    } else {
      value = stripQuotes(rest);
    }
    // Validate well-known keys.
    if (key === "date" || key === "published" || key === "updated" || key === "created") {
      const d = String(value);
      if (d && !/^\d{4}-\d{2}-\d{2}(T.*)?$/.test(d) && !/^\d{4}\/\d{2}\/\d{2}/.test(d) && isNaN(Date.parse(d))) {
        out.issues.push({ line: i + 1, severity: "warning", msg: `\`${key}\` value \`${d}\` is not an ISO date` });
      }
    }
    if (key === "draft" || key === "private") {
      const v = String(value).toLowerCase();
      if (!["true", "false", "yes", "no", "1", "0", ""].includes(v)) {
        out.issues.push({ line: i + 1, severity: "info", msg: `\`${key}\` should be true / false` });
      }
    }
    out.fields.push([key, value]);
    out.byKey[key] = value;
    i++;
  }
  return out;
}

function stripQuotes(s) {
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
    return s.slice(1, -1);
  }
  return s;
}

// Return the frontmatter context for a caret position, or null if the caret
// is outside the leading --- block.
function fmContextAt(value, caret) {
  if (!value.startsWith("---")) return null;
  const headerEnd = value.indexOf("\n");
  if (headerEnd === -1 || caret <= headerEnd) return null;
  const closeAt = value.indexOf("\n---", headerEnd);
  if (closeAt === -1 || caret > closeAt) {
    // Either no closing fence yet OR caret is past it → not in frontmatter.
    if (closeAt !== -1 && caret > closeAt) return null;
  }
  // Inside the block. Identify current line + leading whitespace.
  const lineStart = value.lastIndexOf("\n", caret - 1) + 1;
  const line = value.slice(lineStart, caret);
  return { lineStart, line };
}

// ---------- Citation autocomplete (@key) ----------
// Shares the same popover UI as frontmatter autocomplete to keep things simple.
function citationContextAt(value, caret) {
  // Look backwards from caret for `@key-fragment`. Bail if separated by space
  // or if we're inside a fenced code block.
  let i = caret - 1;
  while (i >= 0 && /[A-Za-z0-9_:\-]/.test(value[i])) i--;
  if (i < 0 || value[i] !== "@") return null;
  // The previous char before `@` should be punctuation / whitespace / open paren
  // / open bracket; otherwise this is probably an email or git mention.
  const prev = i > 0 ? value[i - 1] : "";
  if (prev && /[A-Za-z0-9_]/.test(prev)) return null;
  // Are we inside a fenced code block?
  let inFence = false;
  for (const ln of value.slice(0, i).split("\n")) {
    if (/^```/.test(ln)) inFence = !inFence;
  }
  if (inFence) return null;
  return { atIndex: i, partial: value.slice(i + 1, caret) };
}

// ---------- Frontmatter autocomplete ----------
let __fmAcEl = null;
let __fmAcItems = [];
let __fmAcIdx = 0;

function fmAcHide() {
  if (__fmAcEl) { __fmAcEl.remove(); __fmAcEl = null; }
  __fmAcItems = [];
}

function fmAcEnsure() {
  if (__fmAcEl && document.body.contains(__fmAcEl)) return __fmAcEl;
  const el = document.createElement("div");
  el.className = "fm-autocomplete";
  document.body.append(el);
  __fmAcEl = el;
  return el;
}

// Mode: "fm" for frontmatter keys, "cite" for citation keys. Tracks what the
// current popover is showing so accept() can route correctly.
let __acMode = null;

function fmAcRefresh() {
  const ta = document.getElementById("editor-area");
  if (!ta) { fmAcHide(); return; }
  // 1. Frontmatter context wins when applicable.
  const fmCtx = fmContextAt(ta.value, ta.selectionStart);
  if (fmCtx && !/[:\-]/.test(fmCtx.line) && !/^\s/.test(fmCtx.line)) {
    const partial = fmCtx.line.trim();
    if (partial.length) {
      const matches = FM_KNOWN_KEYS.filter(k => k.startsWith(partial.toLowerCase()) && k !== partial.toLowerCase()).slice(0, 6);
      if (matches.length) {
        __acMode = "fm";
        showAcPopover(ta, matches.map(m => ({ label: m, value: m })), fmCtx);
        return;
      }
    }
  }
  // 2. Citation context (@key) when we have a bib index.
  if (__bibIndex.length) {
    const citeCtx = citationContextAt(ta.value, ta.selectionStart);
    if (citeCtx) {
      const q = citeCtx.partial.toLowerCase();
      const matches = __bibIndex
        .filter(e => e.key.toLowerCase().startsWith(q) || e.label.toLowerCase().includes(q))
        .slice(0, 8);
      if (matches.length) {
        __acMode = "cite";
        showAcPopover(ta, matches.map(e => ({
          label: `@${e.key}`, sub: e.label + (e.year ? ` · ${e.year}` : ""), value: e.key, ctx: citeCtx,
        })), citeCtx);
        return;
      }
    }
  }
  fmAcHide();
}

function showAcPopover(ta, items, ctx) {
  __fmAcItems = items;
  __fmAcIdx = Math.min(__fmAcIdx, items.length - 1);
  const el = fmAcEnsure();
  el.innerHTML = items.map((m, i) => `
    <div class="fm-ac-row${i === __fmAcIdx ? " active" : ""}" data-fm-ac="${i}">
      <span class="fm-ac-label">${escapeHtml(m.label)}</span>
      ${m.sub ? `<span class="fm-ac-sub">${escapeHtml(m.sub)}</span>` : ""}
      <span class="fm-ac-hint">${i === __fmAcIdx ? "⏎" : ""}</span>
    </div>`).join("");
  // Position near the caret line.
  const rect = ta.getBoundingClientRect();
  const lh = parseFloat(getComputedStyle(ta).lineHeight) || 20;
  const lineIdx = ta.value.slice(0, ta.selectionStart).split("\n").length - 1;
  const top = rect.top + (lineIdx + 1) * lh - ta.scrollTop + 2;
  const partialLen = ctx.line ? ctx.line.length : (ctx.partial ? ctx.partial.length + 1 : 0);
  const left = rect.left + 24 + (partialLen * 7.5);
  el.style.top = Math.min(window.innerHeight - 200, Math.max(40, top)) + "px";
  el.style.left = Math.min(window.innerWidth - 320, Math.max(8, left)) + "px";
}

function fmAcAccept() {
  const ta = document.getElementById("editor-area");
  if (!ta || !__fmAcItems.length) return false;
  const item = __fmAcItems[__fmAcIdx];
  if (__acMode === "fm") {
    const ctx = fmContextAt(ta.value, ta.selectionStart);
    if (!ctx) { fmAcHide(); return false; }
    const lineEnd = ctx.lineStart + ctx.line.length;
    ta.setSelectionRange(ctx.lineStart, lineEnd);
    document.execCommand("insertText", false, item.value + ": ");
  } else if (__acMode === "cite") {
    const ctx = citationContextAt(ta.value, ta.selectionStart);
    if (!ctx) { fmAcHide(); return false; }
    ta.setSelectionRange(ctx.atIndex, ta.selectionStart);
    document.execCommand("insertText", false, "@" + item.value);
  }
  flushEdit(ta);
  fmAcHide();
  return true;
}

function extractHeadings(src) {
  const out = [];
  let inFence = false;
  let lineNo = 0;
  for (const ln of src.split("\n")) {
    if (/^(?:`{3,}|~{3,})/.test(ln)) { inFence = !inFence; lineNo++; continue; }
    if (inFence) { lineNo++; continue; }
    const m = ln.match(/^(#{1,6})\s+(.*)$/);
    if (m) out.push({ level: m[1].length, text: m[2].trim(), id: slug(m[2]), line: lineNo });
    lineNo++;
  }
  return out;
}

// ---------- DOM build ----------
const root = document.getElementById("root");
root.innerHTML = `
<div class="app" id="app">
  <div class="titlebar" id="titlebar">
    <div class="tb-title" id="tb-title">
      <span class="tb-app-name">simple-mark</span>
    </div>
    <div class="tb-wincontrols" role="group" aria-label="Window controls">
      <button class="wc-btn wc-min"   id="btn-win-min"   title="Minimize" aria-label="Minimize">${icon("win-min",   13)}</button>
      <button class="wc-btn wc-max"   id="btn-win-max"   title="Maximize" aria-label="Maximize">${icon("win-max",   13)}</button>
      <button class="wc-btn wc-close" id="btn-win-close" title="Close"    aria-label="Close"   >${icon("x",         13)}</button>
    </div>
  </div>
  <div class="toolbar" id="toolbar" role="toolbar" aria-label="Main toolbar">
    <div class="tb-left">
      <button class="icon-btn" id="btn-sidebar" title="Toggle sidebar (Ctrl+Shift+B)" aria-label="Toggle sidebar" aria-pressed="false">${icon("sidebar")}</button>
      <div class="tabs" id="tabs"></div>
      <button class="icon-btn" id="btn-newtab" title="New file" aria-label="New file">${icon("plus")}</button>
    </div>
    <div class="mode-toggle" role="group" aria-label="Editor mode">
      <button class="mode-seg" data-mode="view"  aria-pressed="false">${icon("eye")} View</button>
      <button class="mode-seg" data-mode="split" aria-pressed="false">${icon("columns")} Split</button>
      <button class="mode-seg" data-mode="edit"  aria-pressed="false">${icon("edit")} Edit</button>
      <button class="mode-seg" data-mode="lens"  aria-pressed="false" title="Lens (Ctrl+4) — preview rendered HTML and math blocks inline while keeping markdown prose directly editable"><span class="mode-glyph">&#9676;</span> Lens</button>
      <button class="mode-seg mode-seg-review" data-mode="review" aria-pressed="false" title="Review (Ctrl+5) — markup preview with annotations">${icon("file-diff", 13)} Review</button>
    </div>
    <div class="tb-right-toolbar" role="group" aria-label="File and panel controls">
      <button class="icon-btn" id="btn-open" title="Open file (Ctrl+O)" aria-label="Open file">${icon("folder-open")}</button>
      <button class="icon-btn" id="btn-save" title="Save (Ctrl+S)" aria-label="Save">${icon("save")}</button>
      <button class="icon-btn" id="btn-find" title="Find (Ctrl+F)" aria-label="Find" aria-pressed="false">${icon("search")}</button>
      <button class="icon-btn" id="btn-outline" title="Outline (Ctrl+\\)" aria-label="Toggle outline" aria-pressed="false">${icon("list")}</button>
      <button class="icon-btn" id="btn-cm-toggle" title="Toggle markup / clean view (Ctrl+Shift+M)" aria-label="Toggle CriticMarkup view" hidden>${icon("file-diff")}</button>
      <button class="icon-btn" id="btn-annotations" title="Annotations panel (Ctrl+Shift+A)" aria-label="Annotations panel" hidden>${icon("bookmark")}</button>
      <button class="icon-btn" id="btn-llm-settings" title="AI settings" aria-label="AI settings" hidden>${icon("sparkles")}</button>
      <button class="icon-btn" id="btn-share" title="Share document" aria-label="Share document" style="display:none">${icon("share")}</button>
      <button class="icon-btn" id="btn-settings" title="Settings (Ctrl+,)" aria-label="Settings">${icon("settings")}</button>
    </div>
  </div>

  <div class="body">
    <aside class="sidebar" id="sidebar"></aside>
    <div class="main" id="main">
      <div id="formatbar" class="formatbar" role="toolbar" aria-label="Formatting toolbar — Alt+F to focus, Escape to return to editor" hidden>
        <button class="fmt-btn" data-fmt="bold"   title="Bold (Ctrl+B)"><b>B</b></button>
        <button class="fmt-btn" data-fmt="italic" title="Italic (Ctrl+I)"><i>I</i></button>
        <button class="fmt-btn" data-fmt="strike" title="Strikethrough"><s>S</s></button>
        <button class="fmt-btn fmt-mono" data-fmt="code" title="Inline code">&#96;</button>
        <span class="fmt-sep"></span>
        <button class="fmt-btn fmt-mono" data-fmt="h1" title="Heading 1">H1</button>
        <button class="fmt-btn fmt-mono" data-fmt="h2" title="Heading 2">H2</button>
        <button class="fmt-btn fmt-mono" data-fmt="h3" title="Heading 3">H3</button>
        <span class="fmt-sep"></span>
        <button class="fmt-btn" data-fmt="ul"        title="Bullet list">${icon("list-ul", 13)}</button>
        <button class="fmt-btn" data-fmt="ol"        title="Numbered list">${icon("list-ol", 13)}</button>
        <button class="fmt-btn" data-fmt="quote"     title="Blockquote">${icon("quote", 13)}</button>
        <button class="fmt-btn fmt-mono" data-fmt="codeblock" title="Code block">&#96;&#96;&#96;</button>
        <span class="fmt-sep"></span>
        <button class="fmt-btn" data-fmt="link"  title="Link">${icon("link", 13)}</button>
        <button class="fmt-btn" data-fmt="table" title="Insert table">${icon("table", 13)}</button>
        <button class="fmt-btn fmt-mono" data-fmt="hr" title="Horizontal rule">—</button>
        <span class="fmt-sep fmt-table-sep" hidden></span>
        <span class="fmt-table-ctx" hidden>
          <button class="fmt-btn fmt-mono" data-fmt="tbl-ins-row" title="Insert row below">+R</button>
          <button class="fmt-btn fmt-mono" data-fmt="tbl-del-row" title="Delete row">-R</button>
          <span class="fmt-sep"></span>
          <button class="fmt-btn fmt-mono" data-fmt="tbl-ins-col" title="Insert column right">+C</button>
          <button class="fmt-btn fmt-mono" data-fmt="tbl-del-col" title="Delete column">-C</button>
          <span class="fmt-sep"></span>
          <button class="fmt-btn fmt-mono" data-fmt="tbl-align-l" title="Align column left">&#8592;</button>
          <button class="fmt-btn fmt-mono" data-fmt="tbl-align-c" title="Align column centre">&#8596;</button>
          <button class="fmt-btn fmt-mono" data-fmt="tbl-align-r" title="Align column right">&#8594;</button>
        </span>
      </div>
      <div class="findbar" id="findbar" style="display:none">
        <div class="findbar-row">
          ${icon("search", 13)}
          <div class="findbar-input-wrap" id="find-input-wrap">
            <textarea id="find-input" placeholder="Find in document…" rows="1" autocomplete="off" spellcheck="false"></textarea>
          </div>
          <span class="count" id="find-count" aria-live="polite" aria-atomic="true">—</span>
          <button class="icon-btn" id="btn-find-case"  title="Match case"                         aria-label="Match case"               aria-pressed="false">Aa</button>
          <button class="icon-btn" id="btn-find-whole" title="Whole word"                         aria-label="Whole word"               aria-pressed="false">ab|</button>
          <button class="icon-btn" id="btn-find-regex" title="Use regular expression (Alt+R)"     aria-label="Use regular expression"   aria-pressed="false">${icon("regex", 13)}</button>
          <button class="icon-btn" id="btn-find-prev" title="Previous match (Shift+Enter)">${icon("chevron-up", 13)}</button>
          <button class="icon-btn" id="btn-find-next" title="Next match (Enter)">${icon("chevron-down", 13)}</button>
          <button class="icon-btn" id="btn-find-close" title="Close (Esc)">${icon("x", 13)}</button>
        </div>
        <div class="findbar-row replace-row">
          ${icon("edit", 13)}
          <div class="findbar-input-wrap" id="replace-input-wrap">
            <textarea id="replace-input" placeholder="Replace with… (Enter for newline)" rows="1" autocomplete="off" spellcheck="false"></textarea>
          </div>
          <button class="ghost-btn" id="btn-replace" title="Replace current match (Ctrl+Enter)">Replace</button>
          <button class="ghost-btn" id="btn-replace-all" title="Replace all matches (Ctrl+Shift+Enter)">All</button>
        </div>
        <div class="findbar-row regex-hint-row">
          <span class="regex-hint"><code>\n</code> newline &nbsp;·&nbsp; <code>\s</code> whitespace &nbsp;·&nbsp; <code>(.+?)</code> capture &nbsp;·&nbsp; <code>$1</code> back-ref in replace</span>
        </div>
      </div>
      <div id="content"></div>
    </div>
    <aside class="outline" id="outline"></aside>
    <aside class="annotations-panel" id="annotations"></aside>
  </div>

  <div class="statusbar" id="statusbar"></div>
  <div class="stats-popup" id="stats-popup" hidden></div>

  <div class="settings-overlay" id="settings-overlay"></div>
  <div class="palette-overlay" id="palette-overlay">
    <div class="palette" role="dialog" aria-label="Command palette">
      <div class="palette-input-wrap">
        ${icon("command", 14)}
        <input id="palette-input" placeholder="Type a command…" autocomplete="off" spellcheck="false"/>
        <span class="palette-hint">Ctrl+Shift+P</span>
      </div>
      <div class="palette-list" id="palette-list"></div>
      <div class="palette-foot">
        <span><kbd>↑↓</kbd> navigate</span>
        <span><kbd>Enter</kbd> run</span>
        <span><kbd>Esc</kbd> close</span>
      </div>
    </div>
  </div>
  <div class="switcher-overlay" id="switcher-overlay">
    <div class="switcher" role="dialog" aria-label="Quick file switcher">
      <div class="switcher-input-wrap">
        <input id="switcher-input" placeholder="Jump to file…" autocomplete="off" spellcheck="false"/>
      </div>
      <div class="switcher-list" id="switcher-list"></div>
    </div>
  </div>
  <div class="gsearch-overlay" id="gsearch-overlay">
    <div class="gsearch" role="dialog" aria-label="Folder search">
      <div class="gsearch-input-wrap">
        ${icon("search", 14)}
        <input id="gsearch-input" placeholder="Search in folder…" autocomplete="off" spellcheck="false"/>
        <label class="gsearch-case" title="Case sensitive">
          <input type="checkbox" id="gsearch-case"/> Aa
        </label>
        <button class="icon-btn" id="btn-gsearch-close" title="Close">${icon("x", 13)}</button>
      </div>
      <div class="gsearch-results" id="gsearch-results"></div>
    </div>
  </div>
  <aside class="settings-panel" id="settings-panel" role="dialog" aria-modal="true" aria-label="Settings" aria-hidden="true">
    <div class="settings-head">
      <h3>Settings</h3>
      <button class="icon-btn" id="btn-settings-close" aria-label="Close settings">${icon("x")}</button>
    </div>
    <div class="settings-body" id="settings-body"></div>
  </aside>

  <div class="llm-overlay" id="llm-overlay"></div>
  <aside class="llm-settings-panel" id="llm-settings-panel" aria-label="AI settings">
    <div class="llm-settings-head">
      <span class="llm-settings-icon">${icon("sparkles", 14)}</span>
      <h3>AI</h3>
      <button class="icon-btn" id="btn-llm-settings-close" title="Close">${icon("x")}</button>
    </div>
    <div class="llm-settings-body" id="llm-settings-body"></div>
  </aside>

  <div class="share-overlay" id="share-overlay"></div>
  <aside class="share-panel" id="share-panel" role="dialog" aria-modal="true" aria-label="Share document" aria-hidden="true">
    <div class="share-head">
      <h3>${icon("share", 15)} Share</h3>
      <button class="icon-btn" id="btn-share-close" aria-label="Close share panel">${icon("x")}</button>
    </div>
    <div class="share-body" id="share-body"></div>
  </aside>

  <div class="confirm-overlay" id="confirm-overlay">
    <div class="confirm-box">
      <div class="confirm-msg" id="confirm-msg"></div>
      <div class="confirm-actions" id="confirm-actions"></div>
    </div>
  </div>

  <aside class="llm-panel" id="llm-panel" aria-label="AI assist panel" hidden>
    <div class="llm-panel-head">
      <span class="llm-action-title" id="llm-action-title">AI</span>
      <span class="llm-device-chip" id="llm-panel-device"></span>
      <button class="llm-close" id="llm-close" title="Close">×</button>
    </div>
    <div class="llm-panel-meta">
      <span id="llm-tokens">— in · — out</span>
      <span id="llm-tps">— tok/s</span>
    </div>
    <div class="llm-loading-state" id="llm-loading-state" hidden>
      <span class="llm-loading-pulse"></span>
      <span class="llm-loading-msg" id="llm-loading-msg">Loading model…</span>
    </div>
    <details class="llm-reasoning" id="llm-reasoning" hidden>
      <summary>Reasoning</summary>
      <pre class="llm-reasoning-body" id="llm-reasoning-body"></pre>
    </details>
    <pre class="llm-output" id="llm-output"></pre>
    <div class="llm-panel-foot">
      <div class="llm-action-row">
        <button class="llm-action primary" id="llm-accept" disabled>Accept</button>
        <button class="llm-action" id="llm-reject">Reject</button>
      </div>
      <input class="llm-refine" id="llm-refine" placeholder="Refine (coming soon)" disabled />
    </div>
  </aside>
  <!-- Visually-hidden live region for screen-reader status announcements (WCAG 4.1.3) -->
  <div id="sr-status" class="visually-hidden" aria-live="polite" aria-atomic="true"></div>
</div>
`;

// Element refs
const $ = (id) => document.getElementById(id);
const els = {
  app:        $("app"),
  titlebar:   $("titlebar"),
  tbTitle:    $("tb-title"),
  toolbar:    $("toolbar"),
  tabs:       $("tabs"),
  sidebar:    $("sidebar"),
  main:       $("main"),
  content:    $("content"),
  outline:      $("outline"),
  annotations:  $("annotations"),
  statusbar:  $("statusbar"),
  statsPopup:    $("stats-popup"),
  formatbar:     $("formatbar"),
  findbar:       $("findbar"),
  findInput:     $("find-input"),
  findCount:     $("find-count"),
  replaceInput:  $("replace-input"),
  settingsPanel:    $("settings-panel"),
  settingsOverlay:  $("settings-overlay"),
  llmPanel:         $("llm-settings-panel"),
  llmOverlay:       $("llm-overlay"),
  llmBody:          $("llm-settings-body"),
  settingsBody:     $("settings-body"),
  switcher:         $("switcher-overlay"),
  switcherInput:    $("switcher-input"),
  switcherList:     $("switcher-list"),
  gsearch:          $("gsearch-overlay"),
  gsearchInput:     $("gsearch-input"),
  gsearchResults:   $("gsearch-results"),
  paletteInput:     $("palette-input"),
  paletteList:      $("palette-list"),
  sharePanel:       $("share-panel"),
  shareOverlay:     $("share-overlay"),
  shareBody:        $("share-body"),
};

// ---------- Window controls + geometry persistence ----------
(function setupWindowControls() {
  const winApi = window.__TAURI__ && window.__TAURI__.window;
  if (!winApi) return;
  const win = (winApi.getCurrentWindow || winApi.getCurrent).call(winApi);

  $("btn-win-close").addEventListener("click", async () => {
    const unsaved = state.files.filter(f => f.dirty && !f.path && !f.ephemeral);
    if (unsaved.length) {
      const names = unsaved.map(f => escapeHtml(f.name)).join(", ");
      const choice = await showDialog(
        `<strong>${unsaved.length} unsaved draft${unsaved.length !== 1 ? "s" : ""}</strong> (${names}) will be recovered on next launch from local storage. Close anyway?`,
        ["Close", "Cancel"]
      );
      if (choice !== 0) return;
    }
    win.close();
  });
  $("btn-win-min").addEventListener("click",   () => win.minimize());
  $("btn-win-max").addEventListener("click",   () => win.toggleMaximize());

  // Drag the window when mousedown hits the titlebar background (not controls).
  $("titlebar").addEventListener("mousedown", (e) => {
    if (e.button !== 0) return;
    if (e.target.closest(".tb-wincontrols")) return;
    win.startDragging();
  });
  // Double-click on the titlebar background toggles maximise (mirrors the
  // native chrome behavior the decoration-less window otherwise lacks).
  $("titlebar").addEventListener("dblclick", (e) => {
    if (e.target.closest(".tb-wincontrols")) return;
    try { win.toggleMaximize(); } catch (_) {}
  });
  // Right-click anywhere on the titlebar opens a small chrome menu so users
  // can reach minimise/maximise/close without aiming at the tiny corner
  // buttons (and so /move/snap-like actions are discoverable).
  $("titlebar").addEventListener("contextmenu", (e) => {
    if (e.target.closest(".tb-wincontrols")) return;
    e.preventDefault();
    buildCtxMenu(e.clientX, e.clientY, [
      { label: "Minimize",         run: () => { try { win.minimize(); } catch (_) {} } },
      { label: "Maximize / Restore", run: () => { try { win.toggleMaximize(); } catch (_) {} } },
      { separator: true },
      { label: "Close window",     run: () => { try { win.close(); } catch (_) {} } },
    ]);
  });

  // Restore last-known size/position; LogicalSize/LogicalPosition come from the
  // same window namespace under tauri 2 with `withGlobalTauri: true`.
  (async () => {
    const g = state.settings.windowGeometry;
    if (!g) return;
    try {
      if (winApi.LogicalSize && g.w > 200 && g.h > 200) {
        await win.setSize(new winApi.LogicalSize(g.w, g.h));
      }
      if (winApi.LogicalPosition && g.x != null && g.y != null) {
        await win.setPosition(new winApi.LogicalPosition(g.x, g.y));
      }
    } catch (_) { /* webview without these primitives — skip silently */ }
  })();

  // Persist size+position (debounced) so the window opens where it was.
  let geomTimer = null;
  const sampleGeometry = async () => {
    try {
      const sz = await win.outerSize();
      const ps = await win.outerPosition();
      const sf = (await win.scaleFactor && win.scaleFactor()) || 1;
      const factor = typeof sf === "number" ? sf : 1;
      state.settings.windowGeometry = {
        w: Math.round((sz.width  || 0) / factor),
        h: Math.round((sz.height || 0) / factor),
        x: Math.round((ps.x      || 0) / factor),
        y: Math.round((ps.y      || 0) / factor),
      };
      saveSettings();
    } catch (_) {}
  };
  const queueSample = () => {
    clearTimeout(geomTimer);
    geomTimer = setTimeout(sampleGeometry, 400);
  };
  if (typeof win.onResized === "function") win.onResized(queueSample);
  if (typeof win.onMoved   === "function") win.onMoved(queueSample);
})();

// ---------- Apply settings (CSS custom props + data-attrs) ----------
let _customThemeKeys = new Set();
function applySettings() {
  const r = document.documentElement;
  const t = state.settings;

  const allBodyFonts = [...FONT_CHOICES.body, ...t.customFonts.map(f => ({ id: f.id, label: f.label, value: `'${f.family}', system-ui, sans-serif` }))];
  const allHeadFonts = [...FONT_CHOICES.heading, ...t.customFonts.map(f => ({ id: f.id, label: f.label, value: `'${f.family}', system-ui, sans-serif` }))];
  const bf = allBodyFonts.find(f => f.id === t.bodyFont) || FONT_CHOICES.body[0];
  const hf = allHeadFonts.find(f => f.id === t.headingFont) || FONT_CHOICES.heading[0];
  loadGFont(bf.gfontUrl);
  loadGFont(hf.gfontUrl);
  r.style.setProperty("--md-body-font", bf.value);
  r.style.setProperty("--md-heading-font", hf.value);
  r.style.setProperty("--md-max-width", t.contentWidth + "px");
  r.style.setProperty("--md-line-height", String(t.lineHeight));
  r.style.setProperty("--md-body-size", t.bodySize + "px");

  // Persisted pane widths: sidebar / outline / annotations / split ratio.
  const sw = Math.max(180, Math.min(560, t.sidebarWidth | 0 || 260));
  const ow = Math.max(160, Math.min(560, t.outlineWidth | 0 || 240));
  const anw = Math.max(160, Math.min(420, t.annotationsWidth | 0 || 220));
  r.style.setProperty("--sidebar-width", sw + "px");
  r.style.setProperty("--outline-width", ow + "px");
  r.style.setProperty("--annotations-width", anw + "px");
  const sr = Math.max(0.15, Math.min(0.85, +t.splitRatio || 0.5));
  r.style.setProperty("--split-left",  sr.toFixed(4));
  r.style.setProperty("--split-right", (1 - sr).toFixed(4));

  // Per-context typography overrides. Zero / blank values inherit from the
  // global body size + line height (the existing knobs).
  if (t.editorSize > 0)    r.style.setProperty("--editor-size",   t.editorSize + "px");
  else                      r.style.removeProperty("--editor-size");
  if (t.previewSize > 0)   r.style.setProperty("--preview-size",  t.previewSize + "px");
  else                      r.style.removeProperty("--preview-size");
  if (t.codeSize > 0)      r.style.setProperty("--code-size",     t.codeSize + "px");
  else                      r.style.removeProperty("--code-size");
  if (+t.editorLineHeight > 0) r.style.setProperty("--editor-line-height", String(+t.editorLineHeight));
  else                          r.style.removeProperty("--editor-line-height");
  r.style.setProperty("--code-ligatures", t.codeLigatures ? "contextual" : "normal");
  els.app.dataset.theme = t.theme;
  els.app.dataset.accent = t.accent;
  r.dataset.theme = t.theme;
  r.dataset.accent = t.accent;

  // Custom accent: derive strong (darker) + soft (alpha) variants.
  if (t.customAccent && /^#[0-9a-fA-F]{6}$/.test(t.customAccent)) {
    const c = t.customAccent;
    const { r: rc, g: gc, b: bc } = hexToRgb(c);
    const strong = rgbToHex(Math.round(rc * 0.78), Math.round(gc * 0.78), Math.round(bc * 0.78));
    const soft = `rgba(${rc}, ${gc}, ${bc}, 0.12)`;
    const sel = `rgba(${rc}, ${gc}, ${bc}, 0.22)`;
    r.style.setProperty("--t-accent", c);
    r.style.setProperty("--t-accent-strong", strong);
    r.style.setProperty("--t-accent-soft", soft);
    r.style.setProperty("--t-link", strong);
    r.style.setProperty("--t-blockquote-rule", c);
    r.style.setProperty("--t-statusbar-bg", strong);
    r.style.setProperty("--t-selection", sel);
  } else {
    // Clear any previously-set custom overrides so the data-accent rule wins.
    ["--t-accent", "--t-accent-strong", "--t-accent-soft", "--t-link", "--t-blockquote-rule", "--t-statusbar-bg", "--t-selection"]
      .forEach(p => r.style.removeProperty(p));
  }

  // Custom theme overrides: applied as inline CSS vars on documentElement.
  // Keep a record of which keys we set so we can clear them between renders.
  const next = new Set();
  for (const [k, v] of Object.entries(t.customTheme || {})) {
    if (v) { r.style.setProperty(k, v); next.add(k); }
  }
  for (const k of _customThemeKeys) if (!next.has(k)) r.style.removeProperty(k);
  _customThemeKeys = next;

  els.titlebar.classList.toggle("chrome-hidden", !t.showChrome);
  els.toolbar.classList.toggle("chrome-hidden", !t.showChrome);
  els.formatbar.classList.toggle("chrome-hidden", !t.showChrome);
  els.statusbar.classList.toggle("chrome-hidden", !t.showChrome);
  els.sidebar.classList.toggle("collapsed", !t.showSidebar);
  els.outline.classList.toggle(
    "collapsed",
    !t.showOutline || !activeFile()
  );
  const _hasAnn = activeFile() && hasCriticMarkup(activeFile().content);
  els.annotations.classList.toggle("collapsed", !t.showAnnotations || !_hasAnn);
  els.app.classList.toggle("focus-mode", !!(t.focusMode && state.mode !== "view"));

  if (t.vimMode !== _vim.on) vimActivate(t.vimMode);

  const ta = document.getElementById("editor-area");
  if (ta) {
    ta.spellcheck = t.spellcheck;
    ta.style.whiteSpace = t.wordWrap !== false ? "pre-wrap" : "pre";
  }
  if (invoke) {
    invoke("set_spell_checking", { enabled: !!t.spellcheck }).catch(() => {});
    const words = (t.spellcheckWords || "").split("\n").map(w => w.trim()).filter(Boolean);
    invoke("update_spell_dict", { words }).catch(() => {});
  }
}

function hexToRgb(hex) {
  const m = hex.replace("#", "");
  return {
    r: parseInt(m.slice(0, 2), 16),
    g: parseInt(m.slice(2, 4), 16),
    b: parseInt(m.slice(4, 6), 16),
  };
}
function rgbToHex(r, g, b) {
  const h = (n) => Math.max(0, Math.min(255, n)).toString(16).padStart(2, "0");
  return `#${h(r)}${h(g)}${h(b)}`;
}

// ---------- Web fonts (Google Fonts, loaded on demand) ----------
const _gfontLoaded = new Set();
function loadGFont(url) {
  if (!url || _gfontLoaded.has(url)) return;
  if (_gfontLoaded.size === 0) {
    const pc1 = document.createElement("link");
    pc1.rel = "preconnect"; pc1.href = "https://fonts.googleapis.com";
    document.head.appendChild(pc1);
    const pc2 = document.createElement("link");
    pc2.rel = "preconnect"; pc2.href = "https://fonts.gstatic.com"; pc2.crossOrigin = "anonymous";
    document.head.appendChild(pc2);
  }
  const link = document.createElement("link");
  link.rel = "stylesheet"; link.href = url;
  document.head.appendChild(link);
  _gfontLoaded.add(url);
}

// ---------- Custom fonts ----------
async function loadCustomFonts() {
  for (const f of state.settings.customFonts) {
    try {
      const bytes = base64ToBytes(f.data);
      const face = new FontFace(f.family, bytes);
      await face.load();
      document.fonts.add(face);
    } catch (err) {
      console.warn("Failed to load custom font", f.label, err);
    }
  }
}

function base64ToBytes(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out.buffer;
}

function bytesToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let bin = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

async function addCustomFont(file) {
  const buf = await file.arrayBuffer();
  // Reject obviously-too-large files (localStorage is ~5–10MB total).
  if (buf.byteLength > 2 * 1024 * 1024) {
    showWlToast(`Font is ${(buf.byteLength/1024/1024).toFixed(1)} MB — too large to embed. Use a smaller .woff2.`);
    return null;
  }
  const family = file.name.replace(/\.(ttf|otf|woff2?|TTF|OTF|WOFF2?)$/i, "").trim() || "Custom Font";
  const id = "custom-" + family.toLowerCase().replace(/[^a-z0-9]+/g, "-") + "-" + Date.now().toString(36);
  const label = `${family} (custom)`;
  const data = bytesToBase64(buf);
  const entry = { id, family, label, data };
  try {
    const face = new FontFace(family, buf);
    await face.load();
    document.fonts.add(face);
  } catch (err) {
    showWlToast("Could not load font: " + err);
    return null;
  }
  state.settings.customFonts.push(entry);
  saveSettings();
  return entry;
}

function removeCustomFont(id) {
  state.settings.customFonts = state.settings.customFonts.filter(f => f.id !== id);
  if (state.settings.bodyFont === id) state.settings.bodyFont = "system";
  if (state.settings.headingFont === id) state.settings.headingFont = "system";
  saveSettings();
  applySettings();
  renderSettings();
}

function setTweak(key, value) {
  state.settings[key] = value;
  if (key === "theme") state.settings.themeAuto = false;
  saveSettings();
  applySettings();
  if (key === "density" || key === "showGutter") { saveScrollPos(); renderContent(); restoreScrollPos(); }
  if (key === "theme") { initMermaid(); rerunMermaidOnExisting(); }
  // Browser spell-check feeds into the prose-rule gate; re-check so any
  // stale spell underlines drop when both sources end up off.
  if (key === "spellcheck" && typeof runProseCheck === "function") runProseCheck();
  if (key === "sortableTables") {
    document.querySelectorAll(".reader-inner").forEach(enhanceTables);
  }
  if (key === "inlineMermaidPreview") {
    if (!value) hideMermaidLivePanel();
    else scheduleMermaidLiveProbe();
  }
  if (key === "blockReorder") refreshBlockReorderUi();
  if (key === "citationStyle") {
    const a = activeFile();
    if (a) {
      const targets = [
        document.getElementById("preview-inner"),
        document.querySelector(".single .reader-inner"),
      ].filter(Boolean);
      for (const tgt of targets) {
        tgt.innerHTML = renderMarkdown(a.content, a.path).html;
        enhanceTables(tgt);
      }
    }
  }
  renderTabs();
  renderSettings();
  renderSidebar();
  renderStatus();
}

// When the theme flips, existing mermaid SVGs need a re-render to pick up
// the new colours. Mark them as un-processed and run again.
function rerunMermaidOnExisting() {
  document.querySelectorAll("pre.mermaid").forEach(el => {
    if (el.dataset.processed) {
      // Mermaid stores the source somewhere else after rendering. We can't
      // recover it here cheaply; the simplest correct move is a full preview
      // re-render which we already do on edit. Just clear the flag so the
      // next renderContent re-renders cleanly.
      el.removeAttribute("data-processed");
    }
  });
  // Re-render the active file's preview so the source is re-emitted fresh.
  const a = activeFile();
  if (!a) return;
  const targets = [
    document.getElementById("preview-inner"),
    document.querySelector(".single .reader-inner"),
  ].filter(Boolean);
  for (const t of targets) {
    t.innerHTML = renderMarkdown(a.content, a.path).html;
    enhanceTables(t);
  }
  scheduleMermaid();
}

// ---------- Recent files ----------
// ---------- Citation index (collected from .bib files in the open folder) ----------
let __bibIndex = [];            // [{ key, type, file, label, year }]
let __bibByKey = new Map();      // key → entry
async function refreshBibIndex() {
  if (!invoke || !state.folder) {
    __bibIndex = []; __bibByKey = new Map();
    return;
  }
  try {
    const entries = await invoke("collect_bib_keys", { root: state.folder.path });
    __bibIndex = entries || [];
    __bibByKey = new Map(__bibIndex.map(e => [e.key, e]));
    renderStatus();
  } catch (err) { console.warn("bib index failed", err); }
}

// Paths known to no longer exist on disk; populated once on boot.
const __missingRecents = new Set();

async function probeRecents() {
  if (!invoke) return;
  const paths = (state.settings.recents || []).map(r => r.path);
  if (!paths.length) return;
  try {
    const flags = await invoke("paths_exist", { paths });
    __missingRecents.clear();
    for (let i = 0; i < paths.length; i++) {
      if (flags[i] === false) __missingRecents.add(paths[i]);
    }
    renderSidebar();
    // If the empty state is currently showing recents, refresh that too.
    if (!activeFile()) renderContent();
  } catch (_) {}
}

function pushRecent(path, name) {
  if (!path) return;
  const list = state.settings.recents.filter(r => r.path !== path);
  list.unshift({ path, name, lastOpened: Date.now() });
  state.settings.recents = list.slice(0, 12);
  saveSettings();
  __missingRecents.delete(path);
}

function clearRecents() {
  state.settings.recents = [];
  saveSettings();
  __missingRecents.clear();
  renderSidebar();
  if (!activeFile()) renderContent();
}

function pruneMissingRecents() {
  if (!__missingRecents.size) return 0;
  const before = state.settings.recents.length;
  state.settings.recents = state.settings.recents.filter(r => !__missingRecents.has(r.path));
  __missingRecents.clear();
  saveSettings();
  renderSidebar();
  if (!activeFile()) renderContent();
  return before - state.settings.recents.length;
}

async function openRecent(path) {
  if (!invoke) return;
  try {
    const file = await invoke("open_file_at", { path });
    adoptOpenedFile(file);
  } catch (err) {
    const msg = String(err);
    if (msg.startsWith("LARGE_FILE:")) {
      const size = Number(msg.split(":")[1] || 0);
      const mb = (size / (1024 * 1024)).toFixed(1);
      if (!confirm(`"${path}" is ${mb} MB.\n\nOpening files this large may be slow. Open anyway?`)) return;
      try {
        const file = await invoke("open_file_at", { path, allowLarge: true });
        adoptOpenedFile(file);
        return;
      } catch (err2) {
        showWlToast(`Could not open ${path.split(/[\\/]/).pop()}: ${err2}`);
        return;
      }
    }
    // File was moved/deleted — prune it.
    state.settings.recents = state.settings.recents.filter(r => r.path !== path);
    saveSettings();
    renderSidebar();
    showWlToast(`Could not open ${path.split(/[\\/]/).pop()}: ${err}`);
  }
}

function adoptOpenedFile(file) {
  const existing = state.files.find(f => f.path === file.path);
  if (existing) {
    existing.content = file.content;
    existing.dirty = false;
    existing.eol = file.eol || existing.eol || "lf";
    existing.bom = !!file.bom;
    existing.size = file.size;
    if (file.path && (state.settings.pinnedPaths || []).includes(file.path)) existing.pinned = true;
    if (!state.openTabs.includes(existing.id)) state.openTabs.push(existing.id);
    state.activeId = existing.id;
  } else {
    const f = newFile({ name: file.name, path: file.path, content: file.content });
    f.eol = file.eol || "lf";
    f.bom = !!file.bom;
    f.size = file.size;
    if (file.path && (state.settings.pinnedPaths || []).includes(file.path)) f.pinned = true;
    state.files.push(f);
    state.openTabs.push(f.id);
    state.activeId = f.id;
  }
  pushRecent(file.path, file.name);
  watchActive();
  renderAll();
  saveSessionThrottled();
}

// ---------- Folder mode ----------
state.folder = null; // { name, path, tree, expanded: Set<string> }

async function openFolderDialog() {
  if (!invoke) return;
  try {
    const path = await invoke("pick_folder");
    if (!path) return;
    await loadFolder(path);
  } catch (err) {
    alert("Could not open folder: " + err);
  }
}

async function loadFolder(path) {
  try {
    const tree = await invoke("list_dir", { path });
    state.folder = {
      name: tree.name,
      path: tree.path,
      tree,
      expanded: new Set([tree.path]),
    };
    state.settings.folderRoot = path;
    saveSettings();
    if (!state.settings.showSidebar) setTweak("showSidebar", true);
    renderSidebar();
    refreshBibIndex();
  } catch (err) {
    state.settings.folderRoot = "";
    saveSettings();
    throw err;
  }
}

function toggleFolderNode(path) {
  if (!state.folder) return;
  if (state.folder.expanded.has(path)) state.folder.expanded.delete(path);
  else state.folder.expanded.add(path);
  renderSidebar();
}

async function refreshFolder() {
  if (!state.folder) return;
  try {
    const tree = await invoke("list_dir", { path: state.folder.path });
    state.folder.tree = tree;
    renderSidebar();
    refreshBibIndex();
  } catch (err) { console.warn("folder refresh failed", err); }
}

function closeFolder() {
  state.folder = null;
  state.settings.folderRoot = "";
  saveSettings();
  renderSidebar();
}

function renderFolderTree(node, depth) {
  if (node.is_dir) {
    const open = state.folder.expanded.has(node.path);
    return `
      <div class="sb-row folder" data-toggle-folder="${escapeHtml(node.path)}" style="padding-left:${8 + depth * 14}px">
        <span class="sb-chev ${open ? "open" : ""}">${icon("chevron-right", 10)}</span>
        <span class="sb-icon">${icon(open ? "folder-open" : "folder", 13)}</span>
        <span class="sb-name">${escapeHtml(node.name)}</span>
      </div>
      ${open ? node.children.map(c => renderFolderTree(c, depth + 1)).join("") : ""}
    `;
  }
  const opened = state.files.find(f => f.path === node.path);
  const active = opened && opened.id === state.activeId;
  const dirty = opened && opened.dirty;
  const isImg = /\.(png|jpe?g|gif|svg|webp|avif|bmp)$/i.test(node.name);
  const dragAttrs = isImg
    ? ` draggable="true" data-drag-path="${escapeHtml(node.path)}" data-drag-name="${escapeHtml(node.name)}"`
    : "";
  return `
    <div class="sb-row file${active ? " active" : ""}" data-open-path="${escapeHtml(node.path)}" title="${escapeHtml(node.path)}" style="padding-left:${8 + depth * 14 + 18}px"${dragAttrs}>
      <span class="sb-icon">${icon(isImg ? "image" : "file-text", 13)}</span>
      <span class="sb-name">${escapeHtml(node.name)}</span>
      ${dirty ? `<span class="sb-meta sb-dirty" title="Unsaved">•</span>` : ""}
    </div>
  `;
}

// ---------- File watcher integration ----------
let __watching = null;
async function watchActive() {
  if (!invoke) return;
  const a = activeFile();
  const path = a && a.path;
  if (path === __watching) return;
  try {
    if (path) {
      await invoke("watch_file", { path });
      __watching = path;
    } else if (__watching) {
      await invoke("unwatch_file");
      __watching = null;
    }
  } catch (err) {
    console.warn("watch failed", err);
  }
}

// Suppress the external-change handler for one tick when we're the ones
// who just wrote the file (watcher fires for our own writes too).
let __externalChangeMuteUntil = 0;
function muteExternalChange(ms = 600) {
  __externalChangeMuteUntil = Date.now() + ms;
}

async function reloadFromDisk(f) {
  await new Promise(r => setTimeout(r, 100));
  try {
    const fresh = await invoke("open_file_at", { path: f.path });
    f.content = fresh.content;
    f.dirty = false;
    saveDraftsThrottled();
    if (f.id === state.activeId) {
      saveScrollPos();
      renderContent();
      restoreScrollPos();
      renderOutline();
      renderStatus();
      renderTitle();
      renderTabs();
    }
  } catch (err) {
    console.warn("reload failed", err);
  }
}

async function onExternalChange(path) {
  if (Date.now() < __externalChangeMuteUntil) return;
  const f = state.files.find(x => x.path === path);
  if (!f) return;

  // No local changes — reload silently (no dialog spam during external edits).
  if (!f.dirty) { await reloadFromDisk(f); return; }

  // Avoid stacking dialogs: if one is already up for this path, do nothing.
  if (document.querySelector(`.ext-change-overlay[data-path="${cssEscape(f.path)}"]`)) return;

  showExternalChangeDialog(f);
}

async function showExternalChangeDialog(f) {
  // Read the on-disk version up-front so the diff view doesn't lag the click.
  let diskContent = "";
  try {
    const fresh = await invoke("open_file_at", { path: f.path });
    diskContent = fresh.content;
  } catch (err) {
    console.warn("could not read external version", err);
    return;
  }

  // If the disk content is identical to the buffer (e.g. an external tool
  // touched the mtime without changing bytes), do nothing.
  if (diskContent === f.content) return;

  document.querySelector(".ext-change-overlay")?.remove();
  const overlay = document.createElement("div");
  overlay.className = "ext-change-overlay";
  overlay.dataset.path = f.path;
  const diff = summariseDiff(f.content, diskContent);

  overlay.innerHTML = `
    <div class="ext-change-box" role="alertdialog" aria-label="File changed on disk">
      <div class="ext-change-head">
        <h3>${escapeHtml(f.name)} changed on disk</h3>
        <div class="ext-change-sub">You also have unsaved changes here — pick which version to keep.</div>
      </div>
      <div class="ext-change-stats">
        <span class="ec-stat ec-add">+${diff.added}</span>
        <span class="ec-stat ec-del">−${diff.removed}</span>
        <span class="ec-stat ec-meta">Editor: ${f.content.length.toLocaleString()} chars · Disk: ${diskContent.length.toLocaleString()} chars</span>
      </div>
      <div class="ext-change-actions">
        <button class="btn" data-act="reload">Reload from disk</button>
        <button class="btn" data-act="keep">Keep editor version</button>
        <button class="btn ghost" data-act="diff">Compare changes</button>
        <button class="btn ghost" data-act="save-copy">Save editor version as copy…</button>
      </div>
      <div class="ext-change-diff" data-role="diff" hidden></div>
    </div>`;
  document.body.append(overlay);

  const close = () => overlay.remove();
  overlay.addEventListener("click", async (e) => {
    const a = e.target.closest("[data-act]");
    if (!a) return;
    switch (a.dataset.act) {
      case "reload":   close(); await reloadFromDisk(f); break;
      case "keep":     close(); f.dirty = true; saveActive(); break;
      case "diff":     toggleInlineDiff(overlay, f.content, diskContent); break;
      case "save-copy":
        close();
        if (!invoke) break;
        try {
          const newPath = await invoke("pick_save_path", { defaultName: f.name.replace(/(\.\w+)?$/, "-copy$1") });
          if (newPath) {
            muteExternalChange();
            await invoke("save_file", { path: newPath, content: f.content });
            // Switch this tab over to the new path and reload original from disk.
            const newName = newPath.split(/[\\/]/).pop();
            f.path = newPath; f.name = newName; f.dirty = false;
            pushRecent(newPath, newName);
            renderTabs(); renderStatus(); renderTitle(); renderSidebar();
          }
        } catch (err) { alert("Save As copy failed: " + err); }
        break;
    }
  });
  // Esc keeps editor version (the safer default — never throws away work).
  const onKey = (ev) => { if (ev.key === "Escape") { close(); f.dirty = true; document.removeEventListener("keydown", onKey); } };
  document.addEventListener("keydown", onKey);
}

function toggleInlineDiff(overlay, mine, theirs) {
  const slot = overlay.querySelector('[data-role="diff"]');
  if (!slot) return;
  if (!slot.hidden) { slot.hidden = true; slot.innerHTML = ""; return; }
  slot.innerHTML = renderInlineDiff(mine, theirs);
  slot.hidden = false;
}

// Cheap line-by-line diff via longest common subsequence. Good enough for
// flagging which lines changed — not Myers-grade, but the doc is tiny.
function diffLines(a, b) {
  const A = a.split("\n");
  const B = b.split("\n");
  const m = A.length, n = B.length;
  const dp = Array.from({ length: m + 1 }, () => new Int32Array(n + 1));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      dp[i][j] = A[i] === B[j] ? dp[i + 1][j + 1] + 1
        : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  const out = [];
  let i = 0, j = 0;
  while (i < m && j < n) {
    if (A[i] === B[j]) { out.push({ op: " ", line: A[i] }); i++; j++; }
    else if (dp[i + 1][j] >= dp[i][j + 1]) { out.push({ op: "-", line: A[i] }); i++; }
    else { out.push({ op: "+", line: B[j] }); j++; }
  }
  while (i < m) { out.push({ op: "-", line: A[i++] }); }
  while (j < n) { out.push({ op: "+", line: B[j++] }); }
  return out;
}

function summariseDiff(a, b) {
  const ops = diffLines(a, b);
  let added = 0, removed = 0;
  for (const o of ops) { if (o.op === "+") added++; else if (o.op === "-") removed++; }
  return { added, removed };
}

function renderInlineDiff(mine, theirs) {
  const ops = diffLines(mine, theirs);
  return ops.map(o => {
    const cls = o.op === "+" ? "diff-add" : o.op === "-" ? "diff-del" : "diff-ctx";
    return `<div class="${cls}"><span class="diff-op">${o.op}</span>${escapeHtml(o.line) || "&nbsp;"}</div>`;
  }).join("");
}

// ---------- Auto-save + drafts ----------
let __saveTimer = null;
let __draftTimer = null;
function scheduleAutoSave() {
  if (__saveTimer) clearTimeout(__saveTimer);
  if (!state.settings.autoSave) return;
  const delay = state.settings.autoSaveDelay | 0 || 1500;
  __saveTimer = setTimeout(() => {
    const a = activeFile();
    if (a && a.path && a.dirty) saveActive({ silent: true });
  }, delay);
}

function saveDraftsThrottled() {
  if (__draftTimer) clearTimeout(__draftTimer);
  __draftTimer = setTimeout(saveDraftsNow, 400);
}
function saveDraftsNow() {
  try {
    // Persist only unsaved-without-path drafts (path-files are auto-saved).
    const drafts = state.files
      .filter(f => !f.path && !f.ephemeral && f.content.trim() !== "")
      .map(f => ({ id: f.id, name: f.name, content: f.content }));
    localStorage.setItem("jmg.drafts", JSON.stringify(drafts));
  } catch (err) { console.warn("draft save failed", err); }
}
function restoreDrafts() {
  try {
    const raw = localStorage.getItem("jmg.drafts");
    if (!raw) return;
    const drafts = JSON.parse(raw);
    for (const d of drafts) {
      const f = newFile({ name: d.name, content: d.content });
      f.dirty = true;
      state.files.push(f);
      state.openTabs.push(f.id);
    }
  } catch (_) {}
}

// ---------- Scroll sync (split mode, anchor-based) ----------
// Proportional sync is jarring for markdown because preview blocks have very
// different heights than their source. Instead, find the nearest heading or
// block above the leader's viewport and align the corresponding element on
// the other side.
let __scrollSyncCleanup = null;
function attachScrollSync() {
  if (__scrollSyncCleanup) { __scrollSyncCleanup(); __scrollSyncCleanup = null; }
  if (!state.settings.scrollSync || state.mode !== "split") return;
  const editorPane = document.querySelector(".split .pane:first-child .editor");
  const readerPane = document.querySelector(".split .pane:last-child .reader");
  const ta = document.getElementById("editor-area");
  if (!editorPane || !readerPane || !ta) return;

  let leader = null;
  let leaderTimer = null;
  const setLeader = (side, hold = 220) => {
    leader = side;
    clearTimeout(leaderTimer);
    leaderTimer = setTimeout(() => { leader = null; }, hold);
  };
  // Wheel + touch events explicitly extend the pause window — covers
  // momentum scrolling on trackpads that fires scroll events long after the
  // user has lifted their fingers.
  const onWheelE = () => setLeader("editor", 700);
  const onWheelR = () => setLeader("reader", 700);
  editorPane.addEventListener("wheel", onWheelE, { passive: true });
  readerPane.addEventListener("wheel", onWheelR, { passive: true });
  editorPane.addEventListener("touchstart", onWheelE, { passive: true });
  readerPane.addEventListener("touchstart", onWheelR, { passive: true });

  const headingsInSource = () => {
    const lines = ta.value.split("\n");
    const out = [];
    let inFence = false;
    for (let i = 0; i < lines.length; i++) {
      if (/^```/.test(lines[i])) { inFence = !inFence; continue; }
      if (inFence) continue;
      const m = lines[i].match(/^(#{1,6})\s+(.*)$/);
      if (m) out.push({ line: i, id: slug(m[2]) });
    }
    return out;
  };

  // Map editor's top viewport line → heading id, then scroll preview to it.
  const syncEditorToReader = () => {
    if (leader === "reader") return;
    setLeader("editor");
    const heads = headingsInSource();
    if (!heads.length) {
      // Fall back to proportional when there are no headings.
      const r = editorPane.scrollTop / Math.max(1, editorPane.scrollHeight - editorPane.clientHeight);
      readerPane.scrollTop = r * Math.max(0, readerPane.scrollHeight - readerPane.clientHeight);
      return;
    }
    // Estimate the source-line at the top of the editor viewport.
    const lineHeight = ta.scrollHeight / Math.max(1, ta.value.split("\n").length);
    const topLine = Math.floor(ta.scrollTop / Math.max(1, lineHeight));
    // Nearest heading at or above topLine.
    let target = heads[0];
    for (const h of heads) {
      if (h.line <= topLine) target = h;
      else break;
    }
    const el = readerPane.querySelector(`#${cssEscape(target.id)}`);
    if (el) {
      const targetTop = el.offsetTop - readerPane.offsetTop - 8;
      readerPane.scrollTop = Math.max(0, targetTop);
    }
  };

  // Inverse: find the heading nearest the top of the preview, then scroll the
  // editor to that heading's line.
  const syncReaderToEditor = () => {
    if (leader === "editor") return;
    setLeader("reader");
    const heads = headingsInSource();
    if (!heads.length) {
      const r = readerPane.scrollTop / Math.max(1, readerPane.scrollHeight - readerPane.clientHeight);
      editorPane.scrollTop = r * Math.max(0, editorPane.scrollHeight - editorPane.clientHeight);
      return;
    }
    // Each heading element's offsetTop; pick the highest one still above viewport.
    let best = heads[0];
    let bestTop = -Infinity;
    for (const h of heads) {
      const el = readerPane.querySelector(`#${cssEscape(h.id)}`);
      if (!el) continue;
      const top = el.offsetTop - readerPane.offsetTop;
      if (top <= readerPane.scrollTop + 20 && top > bestTop) { best = h; bestTop = top; }
    }
    const lineHeight = ta.scrollHeight / Math.max(1, ta.value.split("\n").length);
    ta.scrollTop = Math.max(0, best.line * lineHeight - 8);
  };

  editorPane.addEventListener("scroll", syncEditorToReader, { passive: true });
  readerPane.addEventListener("scroll", syncReaderToEditor, { passive: true });
  __scrollSyncCleanup = () => {
    editorPane.removeEventListener("scroll", syncEditorToReader);
    readerPane.removeEventListener("scroll", syncReaderToEditor);
    editorPane.removeEventListener("wheel", onWheelE);
    readerPane.removeEventListener("wheel", onWheelR);
    editorPane.removeEventListener("touchstart", onWheelE);
    readerPane.removeEventListener("touchstart", onWheelR);
    clearTimeout(leaderTimer);
  };
}

// ---------- Scroll position persistence across mode/file switches ----------
function saveScrollPos() {
  const a = activeFile();
  if (!a) return;
  const reader = document.querySelector(".reader");
  const editor = document.querySelector(".editor");
  const ta = document.getElementById("editor-area");
  if (reader) a._readerScroll = reader.scrollTop;
  if (editor) a._editorScroll = editor.scrollTop;
  if (ta) {
    a._caret = ta.selectionStart;
    a._selEnd = ta.selectionEnd;
  }
  if (a.path) {
    writeTabState(a, {
      readerScroll: a._readerScroll || 0,
      editorScroll: a._editorScroll || 0,
      caret: a._caret != null ? a._caret : null,
      selEnd: a._selEnd != null ? a._selEnd : null,
      mode: state.mode,
    });
  }
  saveSessionThrottled();
}

function restoreScrollPos() {
  const a = activeFile();
  if (!a) return;
  // Pull persisted values back into in-memory cache on first activation.
  if (a.path && a._readerScroll == null && a._editorScroll == null) {
    const st = readTabState(a);
    if (st) {
      a._readerScroll = st.readerScroll;
      a._editorScroll = st.editorScroll;
      if (a._caret == null && st.caret != null) a._caret = st.caret;
      if (a._selEnd == null && st.selEnd != null) a._selEnd = st.selEnd;
    }
  }
  requestAnimationFrame(() => {
    const reader = document.querySelector(".reader");
    const editor = document.querySelector(".editor");
    const ta = document.getElementById("editor-area");
    if (reader && a._readerScroll != null) reader.scrollTop = a._readerScroll;
    if (ta && a._caret != null) {
      try {
        ta.setSelectionRange(a._caret, a._selEnd != null ? a._selEnd : a._caret);
      } catch (_) {}
    }
    // Set editor scroll last — setSelectionRange scrolls the editor to the caret,
    // so we override that after the fact to restore the saved position.
    if (editor && a._editorScroll != null) editor.scrollTop = a._editorScroll;
  });
}

// ---------- Typewriter mode ----------
function applyTypewriter() {
  if (!state.settings.typewriter) return;
  const ta = document.getElementById("editor-area");
  if (!ta) return;
  const editor = ta.closest(".editor");
  if (!editor) return;
  const lineHeight =
    parseFloat(getComputedStyle(ta).lineHeight) || state.settings.bodySize * state.settings.lineHeight;
  // line index of the caret
  const upTo = ta.value.slice(0, ta.selectionStart);
  const line = (upTo.match(/\n/g) || []).length;
  // ta is the scroll content within .editor; .editor-inner pads it horizontally,
  // so caret y inside `.editor` ≈ paddingTop + ta.offsetTop + line*lineHeight.
  const caretY = ta.offsetTop + line * lineHeight;
  const desired = caretY - editor.clientHeight / 2 + lineHeight / 2;
  editor.scrollTo({ top: Math.max(0, desired), behavior: "smooth" });
}

// ---------- Focus mode ----------
function applyFocusMode() {
  if (!state.settings.focusMode) return;
  const ta = document.getElementById("editor-area");
  if (!ta) return;
  const lh = parseFloat(getComputedStyle(ta).lineHeight) || state.settings.bodySize * state.settings.lineHeight;
  const line = (ta.value.slice(0, ta.selectionStart).match(/\n/g) || []).length;
  const editor = ta.closest(".editor");
  if (!editor) return;
  const caretY = ta.offsetTop + line * lh - editor.scrollTop;
  els.app.style.setProperty("--focus-caret-y", caretY + "px");
}

// ---------- Settings export / import ----------
// Returns table context info when cursor is inside a markdown table, else null.
function _getTableContext(ta) {
  const val = ta.value;
  const pos = ta.selectionStart;
  const lineStart = val.lastIndexOf("\n", pos - 1) + 1;
  const lineEndIdx = val.indexOf("\n", pos);
  const lineEndPos = lineEndIdx === -1 ? val.length : lineEndIdx;
  const line = val.slice(lineStart, lineEndPos);
  if (!/^\s*\|/.test(line)) return null;

  let blockStart = lineStart;
  while (blockStart > 0) {
    const prev = val.lastIndexOf("\n", blockStart - 2) + 1;
    if (/^\s*\|/.test(val.slice(prev, blockStart - 1))) blockStart = prev;
    else break;
  }
  let blockEnd = lineEndPos;
  while (blockEnd < val.length) {
    const next = val.indexOf("\n", blockEnd + 1);
    const nextLine = val.slice(blockEnd + 1, next === -1 ? undefined : next);
    if (/^\s*\|/.test(nextLine)) blockEnd = next === -1 ? val.length : next;
    else break;
  }

  const lines = val.slice(blockStart, blockEnd).split("\n");
  const rows = lines.map(l => l.replace(/^\s*\|/, "").replace(/\|\s*$/, "").split("|").map(c => c.trim()));
  const cols = Math.max(...rows.map(r => r.length));
  const sepRowIdx = lines.findIndex(l => l.replace(/[|\s\-:]/g, "") === "");

  // Cursor row index within the block
  let offset = blockStart;
  let curRowIdx = 0;
  for (let i = 0; i < lines.length; i++) {
    const end = offset + lines[i].length;
    if (pos <= end) { curRowIdx = i; break; }
    offset = end + 1;
    curRowIdx = i;
  }
  const cursorLineStart = blockStart + lines.slice(0, curRowIdx).reduce((a, l) => a + l.length + 1, 0);
  const posInLine = pos - cursorLineStart;
  const pipes = (lines[curRowIdx].slice(0, posInLine).match(/\|/g) || []).length;
  const curColIdx = Math.max(0, pipes - 1);

  return { val, pos, blockStart, blockEnd, lines, rows, cols, curRowIdx, curColIdx, sepRowIdx };
}

function _rebuildTable(ctx, newRows) {
  const ta = document.getElementById("editor-area");
  if (!ta) return;
  const formatted = newRows.map(row => "| " + row.join(" | ") + " |").join("\n");
  ta.value = ctx.val.slice(0, ctx.blockStart) + formatted + ctx.val.slice(ctx.blockEnd);
  const newPos = Math.min(ctx.pos, ctx.blockStart + formatted.length);
  ta.setSelectionRange(newPos, newPos);
  flushEdit(ta);
}

function tableInsertRow() {
  const ta = ensureEditorFocus();
  if (!ta) return;
  const ctx = _getTableContext(ta);
  if (!ctx) return;
  const newRow = Array(ctx.cols).fill("");
  const rows = [...ctx.rows];
  rows.splice(ctx.curRowIdx + 1, 0, newRow);
  _rebuildTable(ctx, rows);
}

function tableDeleteRow() {
  const ta = ensureEditorFocus();
  if (!ta) return;
  const ctx = _getTableContext(ta);
  if (!ctx || ctx.rows.length <= 2) return; // keep header + separator at minimum
  if (ctx.curRowIdx === 0 || ctx.curRowIdx === ctx.sepRowIdx) return; // protect header/sep
  const rows = ctx.rows.filter((_, i) => i !== ctx.curRowIdx);
  _rebuildTable(ctx, rows);
}

function tableInsertCol() {
  const ta = ensureEditorFocus();
  if (!ta) return;
  const ctx = _getTableContext(ta);
  if (!ctx) return;
  const insertAt = ctx.curColIdx + 1;
  const rows = ctx.rows.map((row, ri) => {
    const padded = row.length < ctx.cols ? [...row, ...Array(ctx.cols - row.length).fill("")] : [...row];
    const cell = ri === ctx.sepRowIdx ? "---" : "";
    padded.splice(insertAt, 0, cell);
    return padded;
  });
  _rebuildTable(ctx, rows);
}

function tableDeleteCol() {
  const ta = ensureEditorFocus();
  if (!ta) return;
  const ctx = _getTableContext(ta);
  if (!ctx || ctx.cols <= 1) return;
  const rows = ctx.rows.map(row => {
    const padded = row.length < ctx.cols ? [...row, ...Array(ctx.cols - row.length).fill("")] : [...row];
    padded.splice(ctx.curColIdx, 1);
    return padded;
  });
  _rebuildTable(ctx, rows);
}

function tableAlignCol(align) {
  const ta = ensureEditorFocus();
  if (!ta) return;
  const ctx = _getTableContext(ta);
  if (!ctx || ctx.sepRowIdx < 0) return;
  const rows = ctx.rows.map((row, ri) => {
    if (ri !== ctx.sepRowIdx) return [...row];
    const padded = row.length < ctx.cols ? [...row, ...Array(ctx.cols - row.length).fill("---")] : [...row];
    const cur = padded[ctx.curColIdx] || "---";
    const dashes = "-".repeat(Math.max(3, cur.replace(/:/g, "").length));
    padded[ctx.curColIdx] = align === "left" ? `:${dashes}` : align === "right" ? `${dashes}:` : `:${dashes}:`;
    return padded;
  });
  _rebuildTable(ctx, rows);
}

function formatTable() {
  const ta = ensureEditorFocus();
  if (!ta) return;
  const val = ta.value;
  const pos = ta.selectionStart;

  // Find the contiguous table block containing the cursor.
  let blockStart = val.lastIndexOf("\n", pos - 1) + 1;
  while (blockStart > 0) {
    const prev = val.lastIndexOf("\n", blockStart - 2) + 1;
    if (/^\s*\|/.test(val.slice(prev, blockStart - 1))) blockStart = prev;
    else break;
  }
  let blockEnd = val.indexOf("\n", pos);
  if (blockEnd === -1) blockEnd = val.length;
  while (blockEnd < val.length) {
    const next = val.indexOf("\n", blockEnd + 1);
    const nextLine = val.slice(blockEnd + 1, next === -1 ? undefined : next);
    if (/^\s*\|/.test(nextLine)) blockEnd = next === -1 ? val.length : next;
    else break;
  }

  const lines = val.slice(blockStart, blockEnd).split("\n");

  // Parse each row into cells (strip outer pipes and trim).
  const rows = lines.map(l => l.replace(/^\s*\|/, "").replace(/\|\s*$/, "").split("|").map(c => c.trim()));
  const cols = Math.max(...rows.map(r => r.length));

  // Column widths: max content width per column, minimum 3 for separator dashes.
  const widths = Array.from({ length: cols }, (_, ci) =>
    Math.max(3, ...rows.map(r => (r[ci] || "").length))
  );

  const formatted = rows.map((row, ri) => {
    const isSep = lines[ri].replace(/[|\s\-:]/g, "") === "";
    return "| " + Array.from({ length: cols }, (_, ci) => {
      const cell = row[ci] || "";
      if (isSep) {
        return ("-".repeat(widths[ci]));
      }
      return cell.padEnd(widths[ci]);
    }).join(" | ") + " |";
  }).join("\n");

  ta.value = val.slice(0, blockStart) + formatted + val.slice(blockEnd);
  ta.setSelectionRange(pos, pos);
  flushEdit(ta);
}

// Cached read of `exportCssPath` for the session. Re-read on file-change
// is out of scope — clear the cache by re-setting / clearing the path.
let __exportCssCache = null; // { path, css } | null

async function resolveExportCss() {
  const t = state.settings || {};
  const p = (t.exportCssPath || "").trim();
  if (p) {
    if (__exportCssCache && __exportCssCache.path === p) return __exportCssCache.css;
    if (!invoke) return "";
    try {
      const css = await invoke("read_text_file", { path: p });
      __exportCssCache = { path: p, css: css || "" };
      return __exportCssCache.css;
    } catch (err) {
      showWlToast("Couldn't read export CSS file: " + err);
      return "";
    }
  }
  return t.exportCss || "";
}

async function pickExportCssPath() {
  if (!invoke) return;
  try {
    const path = await invoke("pick_open_css");
    if (!path) return;
    state.settings.exportCssPath = path;
    __exportCssCache = null;
    saveSettings();
    renderSettings();
  } catch (err) {
    showWlToast("Couldn't pick CSS file: " + err);
  }
}

// Inject `<style id="export-css">` into the document head. Returns a
// cleanup fn that removes the node.
function injectExportCss(css) {
  if (!css) return () => {};
  const existing = document.getElementById("export-css");
  if (existing) existing.remove();
  const el = document.createElement("style");
  el.id = "export-css";
  el.textContent = css;
  document.head.appendChild(el);
  return () => { el.remove(); };
}

async function printDocument() {
  const prev = state.mode;
  if (prev !== "view") {
    state.mode = "view";
    renderContent();
  }
  document.body.classList.add("printing");

  const css = await resolveExportCss();
  const cleanup = injectExportCss(css);
  const onAfter = () => {
    cleanup();
    window.removeEventListener("afterprint", onAfter);
  };
  window.addEventListener("afterprint", onAfter);

  window.print();
  document.body.classList.remove("printing");
  if (prev !== "view") {
    state.mode = prev;
    renderContent();
  }
}

async function exportHtml() {
  if (!invoke) return;
  const a = activeFile();
  if (!a) return;
  try {
    const baseName = (a.name || "document").replace(/\.md$/i, "");
    const path = await invoke("pick_save_html", { defaultName: baseName + ".html" });
    if (!path) return;

    const { html: bodyHtml } = renderMarkdown(a.content, a.path);

    // Fetch the compiled stylesheet so the export is truly self-contained.
    let css = "";
    try {
      const resp = await fetch("./styles.css");
      if (resp.ok) css = await resp.text();
    } catch (_) { /* non-fatal: export without styles */ }

    const t = state.settings;
    const themeAttr = `data-theme="${t.theme}" data-accent="${t.accent}"`;
    const fontStyle = `
      --md-body-font: ${document.documentElement.style.getPropertyValue("--md-body-font") || "system-ui, sans-serif"};
      --md-heading-font: ${document.documentElement.style.getPropertyValue("--md-heading-font") || "system-ui, sans-serif"};
      --md-max-width: ${t.contentWidth}px;
      --md-line-height: ${t.lineHeight};
      --md-body-size: ${t.bodySize}px;
    `.trim();

    const userCss = await resolveExportCss();

    const doc = `<!DOCTYPE html>
<html lang="en" ${themeAttr}>
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1"/>
<title>${escapeHtmlBasic(baseName)}</title>
<style>
${css}
:root { ${fontStyle} }
body { margin: 0; }
.export-wrap { padding: 2rem; max-width: var(--md-max-width, 760px); margin: 0 auto; }
</style>
${userCss ? `<style id="export-css">\n${userCss}\n</style>` : ""}
</head>
<body>
<div class="export-wrap md">${bodyHtml}</div>
</body>
</html>`;

    await invoke("save_file", { path, content: doc });
    showWlToast("Exported to " + path.split(/[\\/]/).pop());
  } catch (err) {
    showWlToast("HTML export failed: " + err);
  }
}

// Convert a "rich" markdown document (the welcome doc, callout-heavy notes,
// anything that leans on inline HTML + theme tokens) into a copy that a
// vanilla CommonMark reader can stomach. We keep what's broadly portable
// (headings, lists, tables, code, mermaid, KaTeX source, <kbd>, <details>)
// and strip the app-specific chrome (styled <div>/<figure>/<section>
// wrappers, decorative <svg>, inline style= and class= attributes).
function toPortableMarkdown(src) {
  let s = String(src || "");
  // Drop decorative inline SVGs entirely.
  s = s.replace(/<svg\b[\s\S]*?<\/svg>/gi, "");
  // Recover headings: <h2 style="…">Title</h2> → "## Title".
  s = s.replace(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/gi, (_m, lvl, inner) => {
    const text = inner.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
    if (!text) return "";
    return "\n" + "#".repeat(parseInt(lvl, 10)) + " " + text + "\n";
  });
  // Strip container/wrapper tags but keep their children. <p> and <span>
  // are included because once styles are gone they're just noise around
  // prose that's better expressed as plain markdown paragraphs.
  const blockTags = ["div", "figure", "figcaption", "section", "header", "footer",
                     "nav", "article", "aside", "main", "p", "span"];
  for (const tag of blockTags) {
    s = s.replace(new RegExp(`<${tag}\\b[^>]*>`, "gi"), "");
    s = s.replace(new RegExp(`</${tag}\\s*>`, "gi"), "");
  }
  // Strip style= and class= attributes from anything left (kbd, strong, details…).
  s = s.replace(/\s+style\s*=\s*"[^"]*"/gi, "")
       .replace(/\s+style\s*=\s*'[^']*'/gi, "")
       .replace(/\s+class\s*=\s*"[^"]*"/gi, "")
       .replace(/\s+class\s*=\s*'[^']*'/gi, "");
  // Drop now-empty inline tags (e.g. <strong></strong> left after stripping).
  s = s.replace(/<(strong|em|b|i|u|mark|code)\b[^>]*>\s*<\/\1>/gi, "");
  // Dedent. The original HTML used leading whitespace for layout — once the
  // wrappers are gone, 4-space indents would re-parse as code blocks. Strip
  // leading whitespace from lines that aren't legitimately indented markdown
  // (nested list items, nested blockquotes).
  s = s.split("\n").map(line => {
    if (/^\s{1,8}([-*+]|\d+\.)\s/.test(line)) return line; // nested list
    if (/^\s{1,8}>/.test(line)) return line;                // nested blockquote
    return line.replace(/^[ \t]+/, "");
  }).join("\n");
  // Collapse whitespace-only lines and runs of blank lines.
  s = s.replace(/^[ \t]+$/gm, "").replace(/\n{3,}/g, "\n\n");
  return s.trim() + "\n";
}

async function exportPortableMarkdown() {
  if (!invoke) return;
  const a = activeFile();
  if (!a) { showWlToast("Open a document first"); return; }
  try {
    const baseName = (a.name || "document").replace(/\.md$/i, "");
    const path = await invoke("pick_save_path", { defaultName: baseName + ".portable.md" });
    if (!path) return;
    const portable = toPortableMarkdown(a.content || "");
    await invoke("save_file", { path, content: portable });
    showWlToast("Portable copy saved to " + path.split(/[\\/]/).pop());
  } catch (err) {
    showWlToast("Portable export failed: " + err);
  }
}

// Export the document with all tracked changes accepted (clean copy).
async function exportClean() {
  if (!invoke) return;
  const a = activeFile();
  if (!a) { showWlToast("Open a document first"); return; }
  try {
    const baseName = (a.name || "document").replace(/\.md$/i, "");
    const path = await invoke("pick_save_path", { defaultName: baseName + ".clean.md" });
    if (!path) return;
    const cleaned = criticAcceptAll(a.content || "");
    await invoke("save_file", { path, content: cleaned });
    showWlToast("Clean copy saved to " + path.split(/[\\/]/).pop());
  } catch (err) {
    alert("Export failed: " + err);
  }
}

// Export the document preserving all CriticMarkup tokens (markup copy).
async function exportWithMarkup() {
  if (!invoke) return;
  const a = activeFile();
  if (!a) { showWlToast("Open a document first"); return; }
  try {
    const baseName = (a.name || "document").replace(/\.md$/i, "");
    const path = await invoke("pick_save_path", { defaultName: baseName + ".review.md" });
    if (!path) return;
    await invoke("save_file", { path, content: a.content || "" });
    showWlToast("Review copy saved to " + path.split(/[\\/]/).pop());
  } catch (err) {
    alert("Export failed: " + err);
  }
}

async function exportSettings() {
  if (!invoke) return;
  try {
    const path = await invoke("pick_save_json", { defaultName: "jmg-markdown-settings.json" });
    if (!path) return;
    const payload = JSON.stringify(state.settings, null, 2);
    await invoke("save_file", { path, content: payload });
  } catch (err) {
    showWlToast("Settings export failed: " + err);
  }
}
async function importSettings() {
  if (!invoke) return;
  try {
    const path = await invoke("pick_open_json");
    if (!path) return;
    const text = await invoke("read_text_file", { path });
    const parsed = JSON.parse(text);
    if (typeof parsed !== "object" || !parsed) throw new Error("Not a settings object");
    state.settings = { ...TWEAK_DEFAULTS, ...parsed };
    saveSettings();
    await loadCustomFonts();
    renderAll();
  } catch (err) {
    showWlToast("Settings import failed: " + err);
  }
}

function pinTab(id) {
  const f = state.files.find(x => x.id === id);
  if (!f) return;
  f.pinned = true;
  if (f.path && !(state.settings.pinnedPaths || []).includes(f.path)) {
    state.settings.pinnedPaths = [...(state.settings.pinnedPaths || []), f.path];
    saveSettings();
  }
  renderTabs();
}

function unpinTab(id) {
  const f = state.files.find(x => x.id === id);
  if (!f) return;
  f.pinned = false;
  if (f.path) {
    state.settings.pinnedPaths = (state.settings.pinnedPaths || []).filter(p => p !== f.path);
    saveSettings();
  }
  renderTabs();
}

function buildCtxMenu(x, y, items) {
  document.querySelector(".tab-ctx-menu")?.remove();
  const menu = document.createElement("div");
  menu.className = "tab-ctx-menu";
  menu.style.left = x + "px";
  menu.style.top = y + "px";

  for (const it of items) {
    if (it.separator) {
      const sep = document.createElement("div");
      sep.className = "tab-ctx-sep";
      menu.append(sep);
      continue;
    }
    const el = document.createElement("div");
    el.className = "tab-ctx-item" + (it.disabled ? " disabled" : "");
    el.textContent = it.label;
    if (!it.disabled) {
      el.onclick = () => { menu.remove(); it.run(); };
    }
    menu.append(el);
  }
  document.body.append(menu);

  // Position adjust if it would overflow the viewport.
  const rect = menu.getBoundingClientRect();
  if (rect.right > window.innerWidth) menu.style.left = (window.innerWidth - rect.width - 8) + "px";
  if (rect.bottom > window.innerHeight) menu.style.top = (window.innerHeight - rect.height - 8) + "px";

  const onDocClick = () => { menu.remove(); document.removeEventListener("click", onDocClick); document.removeEventListener("keydown", onDocKey); };
  const onDocKey = (e) => { if (e.key === "Escape") { menu.remove(); document.removeEventListener("click", onDocClick); document.removeEventListener("keydown", onDocKey); } };
  setTimeout(() => document.addEventListener("click", onDocClick, { once: true }), 0);
  document.addEventListener("keydown", onDocKey, { once: true });
  return menu;
}

function showTabMenu(id, pinned, x, y) {
  const idx = state.openTabs.indexOf(id);
  const rightCount = idx === -1 ? 0 : state.openTabs.slice(idx + 1).filter(t => {
    const f = state.files.find(x => x.id === t); return f && !f.pinned;
  }).length;
  const otherCount = state.openTabs.filter(t => {
    const f = state.files.find(x => x.id === t); return t !== id && f && !f.pinned;
  }).length;
  const f = state.files.find(x => x.id === id);
  const filePath = f && f.path;

  buildCtxMenu(x, y, [
    { label: pinned ? "Unpin tab" : "Pin tab", run: () => pinned ? unpinTab(id) : pinTab(id) },
    { separator: true },
    { label: "Copy path", disabled: !filePath, run: () => navigator.clipboard.writeText(filePath).catch(() => {}) },
    { separator: true },
    { label: "Close tab", disabled: pinned, run: () => closeTab(id) },
    { label: `Close other tabs (${otherCount})`, disabled: otherCount === 0, run: () => closeOtherTabs(id) },
    { label: `Close tabs to the right (${rightCount})`, disabled: rightCount === 0, run: () => closeTabsToRight(id) },
    { separator: true },
    { label: "Reopen closed tab", disabled: state.closedTabStack.length === 0, run: () => reopenClosedTab() },
  ]);
}

function closeOtherTabs(id) {
  const others = state.openTabs.filter(t => t !== id);
  for (const t of others) {
    const tf = state.files.find(x => x.id === t);
    if (!tf || !tf.pinned) closeTab(t);
  }
}
function closeTabsToRight(id) {
  const idx = state.openTabs.indexOf(id);
  if (idx === -1) return;
  for (const t of state.openTabs.slice(idx + 1)) {
    const tf = state.files.find(x => x.id === t);
    if (!tf || !tf.pinned) closeTab(t);
  }
}
function reopenClosedTab() {
  while (state.closedTabStack.length) {
    const entry = state.closedTabStack.pop();
    if (!entry || !entry.path) continue;
    // If already open, just switch.
    const existing = state.files.find(f => f.path === entry.path);
    if (existing) { setActive(existing.id); return; }
    openRecent(entry.path);
    return;
  }
}

// After a rename, look for links pointing at the old name/path in every open
// buffer plus every file in the open folder (read from disk for those we
// haven't loaded). If any are found, prompt once and apply the replacements.
async function maybeUpdateLinksOnRename(oldPath, newPath, oldName, newName) {
  const oldStem = oldName.replace(/\.[^.\\/]+$/, "");
  const newStem = newName.replace(/\.[^.\\/]+$/, "");
  // Patterns to look for in markdown link / wikilink targets.
  const literalPath = oldPath;
  const wikilinkRe = new RegExp(`\\[\\[${escapeRegex(oldStem)}(?=[\\]|])`, "g");
  const mdLinkRe = new RegExp(`\\]\\((${escapeRegex(literalPath)})\\)`, "g");
  const mdLinkNameRe = new RegExp(`\\]\\(([^)\\s]*${escapeRegex(oldName)})\\)`, "g");

  const hits = []; // [{ source: "buffer"|"disk", file, replaceFn }]
  for (const f of state.files) {
    if (!f.content) continue;
    let count = 0;
    const next = f.content
      .replace(wikilinkRe, () => { count++; return `[[${newStem}`; })
      .replace(mdLinkRe, () => { count++; return `](${newPath})`; })
      .replace(mdLinkNameRe, (m, p1) => {
        // Only rewrite the file-name portion, leaving any preceding path
        // intact. Avoids clobbering same-named files in other folders.
        if (!p1.endsWith(oldName)) return m;
        count++;
        return `](${p1.slice(0, -oldName.length)}${newName})`;
      });
    if (count > 0) hits.push({ file: f, next, count });
  }

  if (!hits.length) return;
  const totalRefs = hits.reduce((acc, h) => acc + h.count, 0);
  const ok = window.confirm(
    `Update ${totalRefs} link${totalRefs === 1 ? "" : "s"} in ${hits.length} open file${hits.length === 1 ? "" : "s"} that point at "${oldName}"?`
  );
  if (!ok) return;
  for (const h of hits) {
    h.file.content = h.next;
    h.file.dirty = true;
  }
  // If the active file was edited, refresh the editor area.
  const a = activeFile();
  if (a && hits.some(h => h.file.id === a.id)) {
    const ta = document.getElementById("editor-area");
    if (ta) ta.value = a.content;
    scheduleHighlight();
    schedulePreviewRender();
  }
}

function showFileTreeMenu(path, isFolder, x, y) {
  if (!invoke) return;
  const folder = state.folder;
  const parentDir = isFolder ? path : path.replace(/[\/\\][^\/\\]+$/, "");
  const relativeToFolder = (p) => {
    if (!folder) return p;
    const rootPath = folder.path.replace(/[\/\\]+$/, "");
    if (p.startsWith(rootPath)) return p.slice(rootPath.length).replace(/^[\/\\]+/, "");
    return p;
  };
  const promptInline = async (msg, def = "") => {
    const r = window.prompt(msg, def);
    return r == null ? null : r.trim();
  };

  buildCtxMenu(x, y, [
    { label: "New file…", run: async () => {
        const name = await promptInline("New file name", "untitled.md");
        if (!name) return;
        const newPath = `${parentDir}/${name}`.replace(/\/\/+/, "/");
        try {
          await invoke("create_file", { path: newPath });
          await refreshFolder();
          openRecent(newPath);
        } catch (err) { showWlToast("Could not create file: " + err); }
      } },
    { label: "New folder…", run: async () => {
        const name = await promptInline("New folder name", "folder");
        if (!name) return;
        const newPath = `${parentDir}/${name}`.replace(/\/\/+/, "/");
        try {
          await invoke("create_folder", { path: newPath });
          if (state.folder) state.folder.expanded.add(newPath);
          await refreshFolder();
        } catch (err) { showWlToast("Could not create folder: " + err); }
      } },
    { separator: true },
    { label: "Rename…", run: async () => {
        const oldName = path.replace(/^.*[\/\\]/, "");
        const newName = await promptInline("New name", oldName);
        if (!newName || newName === oldName) return;
        const newPath = `${parentDir}/${newName}`.replace(/\/\/+/, "/");
        try {
          await invoke("rename_path", { oldPath: path, newPath });
          const f = state.files.find(x => x.path === path);
          if (f) { f.path = newPath; f.name = newName; }
          // Offer to update any links that point at the old name/path.
          await maybeUpdateLinksOnRename(path, newPath, oldName, newName);
          await refreshFolder();
          renderAll();
        } catch (err) { showWlToast("Rename failed: " + err); }
      } },
    { label: "Duplicate", run: async () => {
        try {
          const newPath = await invoke("duplicate_path", { path });
          await refreshFolder();
          if (!isFolder) openRecent(newPath);
        } catch (err) { showWlToast("Duplicate failed: " + err); }
      } },
    { label: "Move to trash", run: async () => {
        const name = path.replace(/^.*[\/\\]/, "");
        if (!window.confirm(`Move "${name}" to trash?`)) return;
        try {
          await invoke("delete_path", { path });
          // Close any open tab for this exact path or paths inside the deleted folder.
          const toClose = state.openTabs
            .map(id => state.files.find(f => f.id === id))
            .filter(f => f && f.path && (f.path === path || f.path.startsWith(path + "/") || f.path.startsWith(path + "\\")));
          for (const f of toClose) {
            state.openTabs = state.openTabs.filter(t => t !== f.id);
            state.files = state.files.filter(x => x.id !== f.id);
          }
          if (!state.openTabs.includes(state.activeId)) state.activeId = state.openTabs[state.openTabs.length - 1] || null;
          await refreshFolder();
          renderAll();
        } catch (err) { showWlToast("Move to trash failed: " + err); }
      } },
    { separator: true },
    { label: "Reveal in file manager", run: async () => {
        try { await invoke("reveal_in_os", { path }); } catch (err) { showWlToast("Reveal failed: " + err); }
      } },
    { label: "Copy absolute path", run: () => navigator.clipboard.writeText(path).catch(()=>{}) },
    { label: "Copy relative path",
      disabled: !folder,
      run: () => navigator.clipboard.writeText(relativeToFolder(path)).catch(()=>{}) },
    { label: "Copy markdown link",
      disabled: isFolder,
      run: () => {
        const name = path.replace(/^.*[\/\\]/, "");
        const stem = name.replace(/\.[^.]+$/, "");
        const target = folder ? relativeToFolder(path) : path;
        navigator.clipboard.writeText(`[${stem}](${target})`).catch(()=>{});
      } },
    { label: "Copy wikilink",
      disabled: isFolder,
      run: () => {
        const stem = path.replace(/^.*[\/\\]/, "").replace(/\.[^.]+$/, "");
        navigator.clipboard.writeText(`[[${stem}]]`).catch(()=>{});
      } },
    { separator: true },
    { label: "Collapse all folders", disabled: !folder, run: () => {
        if (!state.folder) return;
        state.folder.expanded = new Set([state.folder.path]);
        renderSidebar();
      } },
    { label: "Refresh folder", disabled: !folder, run: () => refreshFolder() },
  ]);
}

async function renameFile(id) {
  if (!invoke) return;
  const f = state.files.find(x => x.id === id);
  if (!f || !f.path) return;
  const newName = prompt("Rename to:", f.name);
  if (!newName || newName === f.name) return;
  const sep = f.path.includes("/") ? "/" : "\\";
  const dir = f.path.substring(0, f.path.lastIndexOf(sep));
  const newPath = dir + sep + newName;
  try {
    await invoke("rename_file", { old_path: f.path, new_path: newPath });
    const oldPath = f.path;
    f.path = newPath;
    f.name = newName;
    // Update pinned paths if needed
    const pp = state.settings.pinnedPaths;
    const pi = pp.indexOf(oldPath);
    if (pi !== -1) { pp[pi] = newPath; saveSettings(); }
    pushRecent(newPath, newName);
    renderTitle(); renderTabs(); renderSidebar(); renderStatus();
  } catch (err) {
    showWlToast("Rename failed: " + err);
  }
}

// ---------- Renderers ----------
function renderTitle() {
  const a = activeFile();
  const title = a ? `${a.name}${a.dirty ? " •" : ""} — simple-mark` : "simple-mark";
  const winApi = window.__TAURI__ && window.__TAURI__.window;
  const getCurrent = winApi && (winApi.getCurrentWindow || winApi.getCurrent);
  if (getCurrent) {
    try { getCurrent().setTitle(title); } catch (_) {}
  }
  document.title = title;
  if (a) {
    els.tbTitle.innerHTML = `<span class="tb-doc-name">${escapeHtml(a.name)}${a.dirty ? '<span class="tb-dirty"> •</span>' : ""}</span><span class="tb-sep">—</span><span class="tb-app-name">simple-mark</span>`;
  } else {
    els.tbTitle.innerHTML = `<span class="tb-app-name">simple-mark</span>`;
  }
}

function renderTabs() {
  const pinned = state.openTabs.filter(id => { const f = state.files.find(x => x.id === id); return f && f.pinned; });
  const unpinned = state.openTabs.filter(id => { const f = state.files.find(x => x.id === id); return !f || !f.pinned; });
  const sorted = [...pinned, ...unpinned];
  els.tabs.innerHTML = sorted.map(id => {
    const f = state.files.find(x => x.id === id);
    if (!f) return "";
    const active = id === state.activeId ? " active" : "";
    return `
      <div class="tab${active}" data-id="${f.id}" data-pinned="${f.pinned}" draggable="true">
        ${f.dirty
          ? '<span class="tab-dirty"></span>'
          : `<span class="sb-icon" style="color: var(--t-fg-3); width:12px;height:12px;">${icon("file-text", 12)}</span>`}
        <span class="tab-name">${escapeHtml(f.name)}</span>
        ${f.pinned
          ? `<span class="tab-pin">${icon("pin", 11)}</span>`
          : `<button class="tab-close" data-id="${f.id}" title="Close">${icon("x", 11)}</button>`}
      </div>
    `;
  }).join("");

  // Mode segments active state + aria-pressed
  document.querySelectorAll(".mode-seg").forEach(b => {
    const pressed = b.dataset.mode === state.mode;
    b.classList.toggle("active", pressed);
    b.setAttribute("aria-pressed", String(pressed));
  });

  // Sidebar/outline/find toggle buttons — sync aria-pressed with visual state
  const _setSidebarPressed = (id, val) => {
    const el = document.getElementById(id);
    if (el) { el.classList.toggle("active", val); el.setAttribute("aria-pressed", String(val)); }
  };
  _setSidebarPressed("btn-sidebar", state.settings.showSidebar);
  _setSidebarPressed("btn-outline", state.settings.showOutline);
  _setSidebarPressed("btn-find",    state.findOpen);

  // CriticMarkup toggle: visible only when current doc contains CM tokens
  const _cmActive = activeFile();
  const _hasCm = _cmActive && hasCriticMarkup(_cmActive.content);
  const _cmBtn = document.getElementById("btn-cm-toggle");
  if (_cmBtn) {
    _cmBtn.hidden = !_hasCm;
    _cmBtn.classList.toggle("cm-markup-active", _hasCm && state.criticMode === "markup");
    _cmBtn.title = `${state.criticMode === "markup" ? "Clean view" : "Markup view"} (Ctrl+Shift+M)`;
  }
  // Annotations panel button: visible only when current doc has CM tokens
  const _annBtn = document.getElementById("btn-annotations");
  if (_annBtn) {
    _annBtn.hidden = !_hasCm;
    _annBtn.classList.toggle("active", state.settings.showAnnotations && _hasCm);
  }

  // Keep the active tab visible if there are more than fit.
  requestAnimationFrame(scrollActiveTabIntoView);
}

function renderSidebar() {
  // "Open now" — files currently in tabs.
  const open = state.openTabs
    .map(id => state.files.find(f => f.id === id))
    .filter(Boolean);
  const openItems = open.map(f => `
    <div class="sb-row file${f.id === state.activeId ? " active" : ""}" data-open="${f.id}">
      <span class="sb-icon">${icon("file-text", 13)}</span>
      <span class="sb-name">${escapeHtml(f.name)}</span>
      ${f.dirty ? `<span class="sb-meta" title="Unsaved">•</span>` : ""}
    </div>
  `).join("");

  // "Recent" — persisted, dedupes anything already open.
  const openPaths = new Set(open.map(f => f.path).filter(Boolean));
  const recents = state.settings.recents
    .filter(r => !openPaths.has(r.path))
    .slice(0, 10);
  // Group recents: those inside the open folder appear first, then "others".
  const folderRoot = state.folder ? state.folder.path.replace(/[\/\\]+$/, "") : null;
  const isInFolder = (p) => folderRoot && (p === folderRoot || p.startsWith(folderRoot + "/") || p.startsWith(folderRoot + "\\"));
  const recentRow = (r) => {
    const missing = __missingRecents.has(r.path);
    return `
    <div class="sb-row file${missing ? " missing" : ""}" data-recent="${escapeHtml(r.path)}" title="${escapeHtml(r.path)}${missing ? " — missing" : ""}">
      <span class="sb-icon">${icon("file-text", 13)}</span>
      <span class="sb-name">${escapeHtml(r.name)}</span>
      <span class="sb-meta">${missing ? "missing" : relativeTime(r.lastOpened)}</span>
    </div>`;
  };
  let recentItems = "";
  if (folderRoot) {
    const inFolder = recents.filter(r => isInFolder(r.path));
    const others = recents.filter(r => !isInFolder(r.path));
    if (inFolder.length) recentItems += inFolder.map(recentRow).join("");
    if (others.length) recentItems += `<div class="sb-recent-sep">Other folders</div>` + others.map(recentRow).join("");
  } else {
    recentItems = recents.map(recentRow).join("");
  }

  const folder = state.folder;
  const folderSection = folder ? `
    <div class="sb-section">
      <div class="sb-section-label folder-header">
        <span style="display:inline-flex;gap:6px;align-items:center;min-width:0;">
          ${icon("folder-open", 11)}
          <span class="sb-folder-name" title="${escapeHtml(folder.path)}">${escapeHtml(folder.name)}</span>
        </span>
        <span class="folder-actions">
          <button class="icon-btn" id="sb-folder-refresh" title="Refresh folder">${icon("clock", 11)}</button>
          <button class="icon-btn" id="sb-folder-close" title="Close folder">${icon("x", 11)}</button>
        </span>
      </div>
      <div class="sb-tree">
        ${folder.tree.children.length
          ? folder.tree.children.map(n => renderFolderTree(n, 0)).join("")
          : `<div class="sb-empty">No markdown files in this folder.</div>`}
      </div>
    </div>
  ` : "";

  els.sidebar.innerHTML = `
    <div class="sb-header">
      <div class="sb-title">
        <img class="sb-logo" src="logo-hash.svg" alt=""/>
        <span>simple-mark</span>
      </div>
      <div style="display:flex;gap:2px;">
        <button class="icon-btn" id="sb-openfolder" title="Open folder (${MOD_LABEL}+Shift+O)">${icon("folder-open", 14)}</button>
        <button class="icon-btn" id="sb-newtab" title="New file (${MOD_LABEL}+N)">${icon("plus", 14)}</button>
      </div>
    </div>
    <div class="sb-search">
      ${icon("search", 14)}
      <input placeholder="Search files…"/>
    </div>
    <div class="sb-nav">
      ${folderSection}
      ${openItems
        ? `<div class="sb-section">
            <div class="sb-section-label">${icon("file-text", 11)} Open</div>
            <div class="sb-tree">${openItems}</div>
           </div>`
        : ""}
      ${recentItems
        ? `<div class="sb-section">
            <div class="sb-section-label">${icon("clock", 11)} Recent</div>
            <div class="sb-tree">${recentItems}</div>
           </div>`
        : ""}
      ${(!openItems && !recentItems && !folderSection)
        ? `<div class="sb-empty">Use <kbd>${MOD_LABEL}</kbd>+<kbd>O</kbd> to open a file, <kbd>${MOD_LABEL}</kbd>+<kbd>Shift</kbd>+<kbd>O</kbd> for a folder, or drop one onto this window.</div>`
        : ""}
    </div>
    <div class="sb-footer">
      <button class="icon-btn" id="sb-settings" title="Settings (${MOD_LABEL}+,)">${icon("settings", 14)}</button>
      <button class="icon-btn" id="sb-palette" title="Command palette (${MOD_LABEL}+P)">${icon("command", 14)}</button>
      <div class="ver">v0.1.0</div>
    </div>
    <div class="sb-resizer" id="sb-resizer" title="Drag to resize"></div>
  `;
}

function relativeTime(ts) {
  if (!ts) return "";
  const dt = Date.now() - ts;
  const m = Math.floor(dt / 60000);
  if (m < 1) return "just now";
  if (m < 60) return m + "m";
  const h = Math.floor(m / 60);
  if (h < 24) return h + "h";
  const d = Math.floor(h / 24);
  if (d < 30) return d + "d";
  return new Date(ts).toLocaleDateString();
}

// Per-file outline collapsed state. Keyed by path (or in-memory file id for
// untitled drafts). Values are Sets of slug-ids of collapsed parent headings.
const __outlineCollapsed = new Map();
function outlineKey(f) { return f && (f.path || ("id:" + f.id)); }
function outlineCollapsedSet(f) {
  const k = outlineKey(f);
  if (!k) return new Set();
  if (!__outlineCollapsed.has(k)) __outlineCollapsed.set(k, new Set());
  return __outlineCollapsed.get(k);
}

let __outlineFilter = "";

function renderOutline() {
  const a = activeFile();
  if (!a) { els.outline.innerHTML = ""; return; }

  const heads = extractSectionWords(a.content);
  const collapsed = outlineCollapsedSet(a);
  const q = __outlineFilter.trim().toLowerCase();
  let html = "";

  // Build parent chain so we can hide children of collapsed parents.
  const parents = []; // stack of { level, id }
  const items = [];
  for (const h of heads) {
    while (parents.length && parents[parents.length - 1].level >= h.level) parents.pop();
    const hiddenByParent = parents.some(p => collapsed.has(p.id));
    const passesFilter = !q || h.text.toLowerCase().includes(q);
    const isCollapsed = collapsed.has(h.id);
    const hasChildren = heads.some(h2 => h2.line > h.line && h2.level > h.level);
    items.push({ h, hidden: hiddenByParent, passesFilter, isCollapsed, hasChildren });
    parents.push({ level: h.level, id: h.id });
  }

  const filtered = q
    ? items.filter(it => it.passesFilter && !it.hidden)
    : items.filter(it => !it.hidden);

  const total = heads.reduce((acc, h) => acc + h.words, 0);
  const listHtml = filtered.length
    ? filtered.map(it => {
        const h = it.h;
        const caret = it.hasChildren
          ? `<span class="outline-chev${it.isCollapsed ? " closed" : ""}" data-outline-toggle="${h.id}">${icon("chevron-right", 10)}</span>`
          : `<span class="outline-chev-spacer"></span>`;
        return `
          <div class="outline-item h${h.level}${h.id === state.activeHeading ? " active" : ""}"
               data-jump="${h.id}" title="${h.words} words">
            ${caret}
            <span class="outline-name">${escapeHtml(stripHeadingText(h.text))}</span>
            <span class="outline-count">${h.words}</span>
          </div>`;
      }).join("")
    : (q ? `<div class="outline-empty">No headings match "${escapeHtml(q)}".</div>` : `<div class="outline-empty">No headings yet.</div>`);

  html = `
    <div class="outline-title">On this page <span class="outline-total">${total} w</span></div>
    <div class="outline-filter">
      <input id="outline-filter-input" type="text" placeholder="Filter headings…" value="${escapeHtml(__outlineFilter)}"/>
      ${__outlineFilter ? `<button class="icon-btn" id="outline-filter-clear">${icon("x", 11)}</button>` : ""}
    </div>
    <div class="outline-list">${listHtml}</div>`;

  // Backlinks: scan open files for [[CurrentName]] references.
  const baseName = a.name.replace(/\.\w+$/, "");
  const wlPattern = "[[" + baseName;
  const backlinks = state.files.filter(f => f.id !== a.id && f.content && f.content.includes(wlPattern));
  if (backlinks.length) {
    const blItems = backlinks.map(f => `
      <div class="outline-item backlink-item" data-switch-id="${f.id}" title="${escapeHtml(f.path || f.name)}">
        <span>${escapeHtml(f.name)}</span>
      </div>
    `).join("");
    html += `<div class="outline-section-title">Backlinks <span class="outline-total">${backlinks.length}</span></div>${blItems}`;
  }

  els.outline.innerHTML = `<div class="outline-resizer" id="outline-resizer" title="Drag to resize"></div>` + html;

  // Wire filter input every render (it gets re-created with innerHTML).
  const filterInp = document.getElementById("outline-filter-input");
  if (filterInp) {
    filterInp.addEventListener("input", () => { __outlineFilter = filterInp.value; renderOutline(); filterInp.focus(); });
  }
  const filterClr = document.getElementById("outline-filter-clear");
  if (filterClr) filterClr.addEventListener("click", () => { __outlineFilter = ""; renderOutline(); });
}

// Track which heading is currently nearest the top of the preview and
// highlight it in the outline. Debounced to one rAF per scroll burst.
let __activeHeadRaf = false;
function trackActiveHeading() {
  if (__activeHeadRaf) return;
  __activeHeadRaf = true;
  requestAnimationFrame(() => {
    __activeHeadRaf = false;
    const reader = document.querySelector(".reader");
    if (!reader) return;
    const heads = reader.querySelectorAll(".reader-inner :is(h1,h2,h3,h4,h5,h6)[id]");
    if (!heads.length) return;
    let bestId = null;
    let bestTop = -Infinity;
    const threshold = reader.scrollTop + 32;
    for (const h of heads) {
      const top = h.offsetTop - reader.offsetTop;
      if (top <= threshold && top > bestTop) { bestTop = top; bestId = h.id; }
    }
    if (bestId && bestId !== state.activeHeading) {
      state.activeHeading = bestId;
      // Only re-render the outline list, not the input — avoid stealing focus.
      const item = els.outline.querySelector(`.outline-item.active`);
      if (item) item.classList.remove("active");
      const fresh = els.outline.querySelector(`.outline-item[data-jump="${cssEscape(bestId)}"]`);
      if (fresh) fresh.classList.add("active");
    }
  });
}
document.addEventListener("scroll", (e) => {
  if (!e.target || !e.target.classList) return;
  if (e.target.classList.contains("reader")) trackActiveHeading();
  if (e.target.classList.contains("lens-host")) trackActiveHeadingLens();
}, true);

let __activeHeadLensRaf = false;
function trackActiveHeadingLens() {
  if (__activeHeadLensRaf) return;
  __activeHeadLensRaf = true;
  requestAnimationFrame(() => {
    __activeHeadLensRaf = false;
    const host = document.querySelector(".lens-host");
    if (!host) return;
    const a = activeFile();
    if (!a) return;
    const headings = extractHeadings(a.content);
    if (!headings.length) return;
    const lensArea = document.getElementById("lens-area");
    if (!lensArea) return;
    // Walk segments from top to bottom; track the last heading above the threshold.
    const threshold = host.scrollTop + 48;
    let bestId = null;
    for (const seg of lensArea.children) {
      const top = seg.offsetTop - host.offsetTop;
      if (top > threshold) break;
      const start = +seg.dataset.start, end = +seg.dataset.end;
      for (const h of headings) {
        if (h.line >= start && h.line <= end) bestId = h.id;
      }
    }
    if (bestId && bestId !== state.activeHeading) {
      state.activeHeading = bestId;
      const item = els.outline.querySelector(".outline-item.active");
      if (item) item.classList.remove("active");
      const fresh = els.outline.querySelector(`.outline-item[data-jump="${cssEscape(bestId)}"]`);
      if (fresh) fresh.classList.add("active");
    }
  });
}

// Outline collapse-toggle (delegated to els.outline; clicks the chevron only).
els.outline.addEventListener("click", (e) => {
  const t = e.target.closest("[data-outline-toggle]");
  if (!t) return;
  e.stopPropagation();
  const a = activeFile();
  if (!a) return;
  const set = outlineCollapsedSet(a);
  const id = t.dataset.outlineToggle;
  if (set.has(id)) set.delete(id); else set.add(id);
  renderOutline();
});

/// extractHeadings + sectional word counts (everything until the next heading
/// of the same or lower depth).
function extractSectionWords(src) {
  const lines = src.split("\n");
  const heads = [];
  let inFence = false;
  for (let i = 0; i < lines.length; i++) {
    const ln = lines[i];
    if (/^```/.test(ln)) { inFence = !inFence; continue; }
    if (inFence) continue;
    const m = ln.match(/^(#{1,6})\s+(.*)$/);
    if (m) heads.push({ level: m[1].length, text: m[2].trim(), id: slug(m[2]), line: i });
  }
  for (let i = 0; i < heads.length; i++) {
    const start = heads[i].line + 1;
    const end = heads[i + 1] ? heads[i + 1].line : lines.length;
    const body = lines.slice(start, end).join(" ").replace(/[`*#>_~\-]/g, "").trim();
    heads[i].words = body ? body.split(/\s+/).length : 0;
  }
  return heads;
}

function renderContent() {
  scheduleMermaid(); // queued for after the new HTML lands
  const a = activeFile();
  els.formatbar.hidden = !a || state.mode === "view" || state.mode === "review";
  if (!a) {
    const recents = (state.settings.recents || []).slice(0, 5);
    const recentList = recents.length
      ? `
        <div class="empty-recents">
          <div class="empty-recents-title">Recent files</div>
          ${recents.map(r => `
            <button class="empty-recent-row" data-recent="${escapeHtml(r.path)}" title="${escapeHtml(r.path)}">
              ${icon("file-text", 12)}
              <span class="empty-recent-name">${escapeHtml(r.name)}</span>
              <span class="empty-recent-time">${relativeTime(r.lastOpened)}</span>
            </button>
          `).join("")}
        </div>`
      : "";
    els.content.innerHTML = `
      <div class="empty">
        <img class="empty-logo" src="logo-hash.svg" alt=""/>
        <h2>Open a file to begin</h2>
        <p>Pick a markdown file from disk, drop one onto this window, or start a new draft.</p>
        <div class="actions">
          <button class="btn" id="empty-open">Open file</button>
          <button class="btn ghost" id="empty-open-folder">Open folder</button>
          <button class="btn ghost" id="empty-new">New document</button>
        </div>
        <p style="margin-top:12px;">or press <kbd>${MOD_LABEL}</kbd>+<kbd>O</kbd> · <kbd>${MOD_LABEL}</kbd>+<kbd>Shift</kbd>+<kbd>O</kbd> · <kbd>${MOD_LABEL}</kbd>+<kbd>N</kbd></p>
        ${recentList}
      </div>
    `;
    return;
  }

  const t = state.settings;
  const rendered = renderMarkdown(a.content, a.path);
  const _rwc = a.content.trim() ? a.content.trim().split(/\s+/).filter(Boolean).length : 0;
  const _rmins = Math.max(1, Math.ceil(_rwc / 200));
  const _rtBar = _rwc > 0
    ? `<div class="reading-time-bar">${_rmins} min read · ${_rwc.toLocaleString()} words</div>`
    : "";

  if (state.mode === "view") {
    els.content.innerHTML = `
      <div class="single">
        <div class="reader" data-density="${t.density}">
          ${_rtBar}
          <div class="reader-inner md">${rendered.html}</div>
        </div>
      </div>
    `;
  } else if (state.mode === "edit") {
    els.content.innerHTML = `
      <div class="single">
        <div class="editor" data-density="${t.density}">
          <div class="editor-inner${t.showGutter ? " with-gutter" : ""}">
            <div class="hl-wrap">
              ${t.showGutter ? renderGutter(a.content) : ""}
              <pre class="hl" id="editor-hl" aria-hidden="true"></pre>
              <div class="find-highlight-layer" id="find-highlight-layer" aria-hidden="true"></div>
              <div class="bracket-match-layer" id="bracket-match-layer" aria-hidden="true"></div>
              <div class="prose-marker-layer" id="prose-marker-layer" aria-hidden="true"></div>
              <textarea class="editor-textarea" id="editor-area" spellcheck="${t.spellcheck}" aria-label="Document editor" aria-multiline="true" aria-description="Tab inserts spaces. Press Escape then Tab to move focus out of the editor."></textarea>
            </div>
          </div>
        </div>
      </div>
    `;
    const ta = document.getElementById("editor-area");
    ta.value = a.content;
    ta.style.whiteSpace = state.settings.wordWrap !== false ? "pre-wrap" : "pre";
    // New file — invalidate the line cache so updateHighlight re-processes from scratch.
    __hlLineCache = __hlFenceAt = null;
    updateHighlight();
    ta.focus({ preventScroll: true });
  } else if (state.mode === "review") {
    // Review mode: markup preview occupying the full content area.
    // criticMode is forced to "markup" by setMode before this renders,
    // so `rendered.html` already has CM tokens highlighted.
    els.content.innerHTML = `
      <div class="single review-mode">
        <div class="reader" data-density="${t.density}">
          ${_rtBar}
          <div class="reader-inner md">${rendered.html}</div>
        </div>
      </div>
    `;
  } else if (state.mode === "lens") {
    els.content.innerHTML = `
      <div class="single">
        <div class="lens-host" data-density="${t.density}">
          ${renderLensDom(a.content)}
        </div>
      </div>
    `;
    const lens = document.getElementById("lens-area");
    if (lens) lens.focus({ preventScroll: true });
  } else {
    // split
    const _sr = Math.min(0.8, Math.max(0.2, t.splitRatio || 0.5));
    els.content.innerHTML = `
      <div class="split" id="split-view" style="grid-template-columns:${_sr}fr 4px ${1 - _sr}fr">
        <div class="pane">
          <div class="pane-header"><span class="dot"></span> Source</div>
          <div class="editor" data-density="${t.density}">
            <div class="editor-inner${t.showGutter ? " with-gutter" : ""}">
              <div class="hl-wrap">
                ${t.showGutter ? renderGutter(a.content) : ""}
                <pre class="hl" id="editor-hl" aria-hidden="true"></pre>
                <div class="find-highlight-layer" id="find-highlight-layer" aria-hidden="true"></div>
                <div class="bracket-match-layer" id="bracket-match-layer" aria-hidden="true"></div>
                <div class="prose-marker-layer" id="prose-marker-layer" aria-hidden="true"></div>
                <textarea class="editor-textarea" id="editor-area" spellcheck="${t.spellcheck}" aria-label="Document editor" aria-multiline="true" aria-description="Tab inserts spaces. Press Escape then Tab to move focus out of the editor."></textarea>
              </div>
            </div>
          </div>
        </div>
        <div class="divider" id="split-divider"></div>
        <div class="pane">
          <div class="pane-header"><span class="dot"></span> Preview</div>
          <div class="reader" data-density="${t.density}">
            <div class="reader-inner md" id="preview-inner">${rendered.html}</div>
          </div>
        </div>
      </div>
    `;
    const ta = document.getElementById("editor-area");
    ta.value = a.content;
    ta.style.whiteSpace = state.settings.wordWrap !== false ? "pre-wrap" : "pre";
    updateHighlight();
    attachSplitResizer();
  }
  // Post-render hooks for the freshly-rendered preview DOM.
  els.content.querySelectorAll(".reader-inner").forEach(enhanceTables);
  refreshBlockReorderUi();
}

function attachSplitResizer() {
  const split = document.getElementById("split-view");
  const divider = document.getElementById("split-divider");
  if (!split || !divider) return;
  let dragging = false;
  divider.addEventListener("mousedown", (e) => {
    dragging = true;
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
    e.preventDefault();
  });
  const onMove = (e) => {
    if (!dragging) return;
    const rect = split.getBoundingClientRect();
    const ratio = Math.min(0.8, Math.max(0.2, (e.clientX - rect.left) / rect.width));
    split.style.gridTemplateColumns = `${ratio}fr 4px ${1 - ratio}fr`;
    state.settings.splitRatio = ratio;
  };
  const onUp = () => {
    if (!dragging) return;
    dragging = false;
    document.body.style.cursor = "";
    document.body.style.userSelect = "";
    saveSettings();
  };
  document.addEventListener("mousemove", onMove);
  document.addEventListener("mouseup", onUp);
}

function renderGutter(content) {
  // Each div holds the actual line text (invisible via CSS) so the gutter wraps
  // identically to the textarea. CSS counters supply the visible line number.
  // Lint severity is layered on per-line via the lint-mark / sev-* classes.
  const esc = s => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const sevByLine = new Map();
  const sevRank = { error: 3, warning: 2, info: 1 };
  for (const it of _lintIssues || []) {
    const cur = sevByLine.get(it.line);
    const sev = it.severity || "warning";
    if (!cur || sevRank[sev] > sevRank[cur]) sevByLine.set(it.line, sev);
  }
  const divs = content.split("\n").map((l, i) => {
    const sev = sevByLine.get(i + 1);
    const attrs = sev ? ` class="lint-mark sev-${sev}" title="Lint: ${sev}"` : "";
    return `<div${attrs}>${esc(l) || "&#8203;"}</div>`;
  }).join("");
  return `<div class="editor-gutter" aria-hidden="true">${divs}</div>`;
}

function resetSessionState() {
  _sessionStart = null;
  _sessionLastEdit = null;
  _lintIssues = [];
  clearTimeout(_lintTimer);
}

function tickSession() {
  const now = Date.now();
  if (_sessionStart === null || (now - _sessionLastEdit) > SESSION_IDLE_MS) {
    _sessionStart = now;
  }
  _sessionLastEdit = now;
}

function fmtSession(ms) {
  const m = Math.floor(ms / 60000);
  if (m < 60) return m + "m";
  return Math.floor(m / 60) + "h " + (m % 60) + "m";
}

function timeSince(ts) {
  const s = Math.floor((Date.now() - ts) / 1000);
  if (s < 5) return "just now";
  if (s < 60) return s + "s ago";
  const m = Math.floor(s / 60);
  if (m < 60) return m + "m ago";
  return Math.floor(m / 60) + "h ago";
}

// ---------- Markdown linting ----------
function lintMarkdown(content) {
  const issues = [];

  // 0. Frontmatter — surface parser problems as info/warning.
  const fm = parseFrontmatter(content);
  if (fm.matched) {
    for (const it of fm.issues) {
      issues.push({ line: it.line, msg: it.msg, severity: it.severity });
    }
  }
  const fmConsumed = fm.matched ? fm.consumed : 0;
  const fmLineOffset = fm.matched ? content.slice(0, fmConsumed).split("\n").length - 1 : 0;
  const body = content.slice(fmConsumed);

  const lines = body.split("\n");
  let fenceDepth = 0;
  let blankRun = 0;
  const headingSeen = new Map();
  let prevHeadingLevel = 0;
  const linkDefIds = new Set();

  // Collect reference-link definitions to validate references later.
  for (const ln of lines) {
    const m = ln.match(/^\[([^\]]+)\]:\s+\S/);
    if (m) linkDefIds.add(m[1]);
  }

  for (let i = 0; i < lines.length; i++) {
    const ln = lines[i];
    const lineNo = i + 1 + fmLineOffset;

    const fenceM = ln.match(/^(`{3,}|~{3,})/);
    if (fenceM) {
      if (fenceDepth === 0) fenceDepth = fenceM[1].length;
      else if (fenceM[1].length >= fenceDepth) fenceDepth = 0;
      blankRun = 0;
      continue;
    }
    if (fenceDepth > 0) { blankRun = 0; continue; }

    // ATX heading without space after #
    if (/^#{1,6}[^#\s]/.test(ln)) {
      const _ln = ln;
      issues.push({ line: lineNo, msg: "Heading missing space after #", severity: "warning",
        fix: { label: "Add space after #", apply: (c) => {
          const ls = c.split("\n");
          const i = ls.indexOf(_ln);
          if (i >= 0) ls[i] = ls[i].replace(/^(#{1,6})([^#\s])/, "$1 $2");
          return ls.join("\n");
        }}});
    }

    // Headings + inconsistent increments
    const hM = ln.match(/^(#{1,6})\s+(.*)/);
    if (hM) {
      const level = hM[1].length;
      const key = hM[2].trim().toLowerCase();
      if (headingSeen.has(key)) {
        issues.push({ line: lineNo, msg: `Duplicate heading "${hM[2].trim()}"`, severity: "warning" });
      } else {
        headingSeen.set(key, lineNo);
      }
      if (prevHeadingLevel && level > prevHeadingLevel + 1) {
        issues.push({ line: lineNo, msg: `Heading level jumps from h${prevHeadingLevel} to h${level} (skips h${prevHeadingLevel + 1})`, severity: "info" });
      }
      prevHeadingLevel = level;
    }

    // Image without alt text
    const imgs = ln.match(/!\[([^\]]*)\]\(([^)]+)\)/g) || [];
    for (const tag of imgs) {
      const m = tag.match(/!\[([^\]]*)\]\(([^)]+)\)/);
      if (m && !m[1].trim()) {
        issues.push({ line: lineNo, msg: `Image missing alt text: ${m[2]}`, severity: "info" });
      }
    }

    // Reference link with no definition
    const refs = ln.match(/\[[^\]]+\]\[([^\]]+)\]/g) || [];
    for (const tag of refs) {
      const m = tag.match(/\[[^\]]+\]\[([^\]]+)\]/);
      if (m && !linkDefIds.has(m[1])) {
        issues.push({ line: lineNo, msg: `Reference link to undefined id [${m[1]}]`, severity: "warning" });
      }
    }

    // Trailing whitespace creating a hard break (silent surprise)
    if (/  +$/.test(ln) && ln.trim() !== "") {
      const _ln = ln;
      issues.push({ line: lineNo, msg: "Trailing spaces form a hard line break — use `\\n` or an explicit `<br>` instead", severity: "info",
        fix: { label: "Remove trailing spaces", apply: (c) => {
          const ls = c.split("\n");
          const i = ls.indexOf(_ln);
          if (i >= 0) ls[i] = ls[i].replace(/  +$/, "");
          return ls.join("\n");
        }}});
    }

    // Table sanity: header / separator must have the same column count.
    if (/^\s*\|.*\|\s*$/.test(ln) && /^\s*\|[\s\-:|]+\|\s*$/.test(lines[i + 1] || "")) {
      const head = ln.split("|").slice(1, -1).length;
      const sep = lines[i + 1].split("|").slice(1, -1).length;
      if (head !== sep) {
        issues.push({ line: lineNo + 1, msg: `Table header/separator mismatch (${head} vs ${sep} columns)`, severity: "warning" });
      }
    }

    // Excess blank lines (>2 consecutive)
    if (ln.trim() === "") {
      blankRun++;
      if (blankRun === 3) {
        issues.push({ line: lineNo, msg: "More than two consecutive blank lines", severity: "info",
          fix: { label: "Collapse to two blank lines", apply: (c) => c.replace(/\n{4,}/g, "\n\n\n") }});
      }
    } else {
      blankRun = 0;
    }
  }

  if (fenceDepth > 0) {
    issues.push({ line: lines.length + fmLineOffset, msg: "Unclosed code fence", severity: "error" });
  }

  // Equation refs: \ref{name} / \eqref{name} that don't resolve to a labelled
  // display-math block. Skips fenced code so prose examples don't false-fire.
  if (state.settings.equationNumbering !== false) {
    const { labels } = scanEquationLabels(content);
    const fullLines = content.split("\n");
    let fence = false;
    const seen = new Set();
    for (let i = 0; i < fullLines.length; i++) {
      const ln = fullLines[i];
      if (/^```/.test(ln)) { fence = !fence; continue; }
      if (fence) continue;
      const re = /\\(?:eqref|ref)\{([^}]+)\}/g;
      let m;
      while ((m = re.exec(ln))) {
        const name = m[1];
        const key = name + ":" + (i + 1);
        if (seen.has(key)) continue;
        if (!labels.has(name)) {
          issues.push({ line: i + 1, msg: `Unknown equation reference \\ref{${name}} (no display-math block with that \\label)`, severity: "warning" });
          seen.add(key);
        }
      }
    }
  }

  // Citation rules: report unknown @keys when a .bib index is loaded.
  if (__bibIndex.length) {
    const seen = new Set();
    const fullLines = content.split("\n");
    let fence = false;
    for (let i = 0; i < fullLines.length; i++) {
      const ln = fullLines[i];
      if (/^```/.test(ln)) { fence = !fence; continue; }
      if (fence) continue;
      const re = /(^|[^A-Za-z0-9_])@([A-Za-z][A-Za-z0-9_:\-]*)/g;
      let m;
      while ((m = re.exec(ln))) {
        const key = m[2];
        if (__bibByKey.has(key) || seen.has(key)) continue;
        if (!__bibByKey.has(key)) {
          issues.push({ line: i + 1, msg: `Unknown citation key @${key} (not in any .bib file)`, severity: "warning" });
          seen.add(key);
        }
      }
    }
  }

  // HTML tag balance: detect unclosed / mismatched tags outside fenced blocks.
  {
    const VOID = new Set(["area","base","br","col","embed","hr","img","input","link","meta","param","source","track","wbr"]);
    const fullLines = content.split("\n");
    let fence = false;
    // Stack entries: { name, line }
    const stack = [];
    const tagRe = /<(\/?)([a-zA-Z][a-zA-Z0-9-]*)(?:\s[^>]*)?\/?>/g;
    for (let i = 0; i < fullLines.length; i++) {
      const ln = fullLines[i];
      if (/^```/.test(ln)) { fence = !fence; continue; }
      if (fence) continue;
      // Strip inline code spans so backtick-quoted tags don't confuse the scanner.
      const stripped = ln.replace(/`[^`]*`/g, m => " ".repeat(m.length));
      tagRe.lastIndex = 0;
      let m;
      while ((m = tagRe.exec(stripped))) {
        const isClose = m[1] === "/";
        const name = m[2].toLowerCase();
        if (VOID.has(name)) continue;
        if (m[0].endsWith("/>")) continue; // self-closing
        if (isClose) {
          if (stack.length === 0) {
            issues.push({ line: i + 1, msg: `Unmatched closing tag </${name}>`, severity: "warning" });
          } else if (stack[stack.length - 1].name !== name) {
            const expected = stack[stack.length - 1];
            issues.push({ line: i + 1, msg: `Closing tag </${name}> does not match open <${expected.name}> (line ${expected.line})`, severity: "warning" });
          } else {
            stack.pop();
          }
        } else {
          stack.push({ name, line: i + 1 });
        }
      }
    }
    for (const { name, line } of stack) {
      issues.push({ line, msg: `Unclosed tag <${name}>`, severity: "warning" });
    }
  }

  return issues;
}

function scheduleLint() {
  clearTimeout(_lintTimer);
  _lintTimer = setTimeout(() => {
    const a = activeFile();
    _lintIssues = a ? lintMarkdown(a.content) : [];
    renderStatus();
    applyGutterLintMarks();
    if (__lintPanelOpen) renderLintPanel();
  }, 800);
}

// Patch the existing gutter's per-line classes to match _lintIssues without
// rebuilding the editor textarea (which would steal focus and reset the caret).
function applyGutterLintMarks() {
  const gutter = document.querySelector(".editor-gutter");
  if (!gutter) return;
  const sevByLine = new Map();
  const sevRank = { error: 3, warning: 2, info: 1 };
  for (const it of _lintIssues || []) {
    const cur = sevByLine.get(it.line);
    const sev = it.severity || "warning";
    if (!cur || sevRank[sev] > sevRank[cur]) sevByLine.set(it.line, sev);
  }
  const rows = gutter.children;
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    row.className = "";
    const sev = sevByLine.get(i + 1);
    if (sev) {
      row.className = "lint-mark sev-" + sev;
      row.title = `Lint: ${sev}`;
    } else {
      row.removeAttribute("title");
    }
  }
}

function toggleLintPanel(force) {
  __lintPanelOpen = typeof force === "boolean" ? force : !__lintPanelOpen;
  renderLintPanel();
}

function renderLintPanel() {
  let panel = document.getElementById("lint-panel");
  if (!panel) {
    panel = document.createElement("div");
    panel.id = "lint-panel";
    panel.className = "lint-panel";
    els.app.appendChild(panel);
  }
  panel.classList.toggle("open", __lintPanelOpen);
  if (!__lintPanelOpen) return;

  const rows = _lintIssues.map((iss, idx) => {
    const sev = iss.severity || "warning";
    const fixBtn = iss.fix
      ? `<button class="lint-fix-btn" data-lint-fix="${idx}" title="${escapeHtml(iss.fix.label)}">${icon("wrench", 11)}</button>`
      : "";
    return `
      <div class="lint-row sev-${sev}" data-lint-line="${iss.line}">
        <span class="lint-sev sev-${sev}" title="${sev}">${sev === "error" ? "✕" : sev === "warning" ? "!" : "·"}</span>
        <span class="lint-loc">L${iss.line}</span>
        <span class="lint-msg">${escapeHtml(iss.msg)}</span>
        ${fixBtn}
      </div>`;
  }).join("");
  const counts = _lintIssues.reduce((acc, x) => {
    const s = x.severity || "warning";
    acc[s] = (acc[s] || 0) + 1;
    return acc;
  }, {});
  const fixableCount = _lintIssues.filter(i => i.fix).length;
  const summary = _lintIssues.length
    ? `${_lintIssues.length} issue${_lintIssues.length !== 1 ? "s" : ""} (${counts.error || 0} err, ${counts.warning || 0} warn, ${counts.info || 0} info)`
    : "no issues";
  const fixAllBtn = fixableCount
    ? `<button class="lint-fix-all-btn" data-lint-fix-all title="Fix all auto-fixable issues">${icon("wrench", 11)} Fix all (${fixableCount})</button>`
    : "";
  panel.innerHTML = `
    <div class="lint-head">
      <span class="lint-head-title">Lint — ${summary}</span>
      ${fixAllBtn}
      <button class="icon-btn" data-lint-close>${icon("x", 13)}</button>
    </div>
    ${rows ? `<div class="lint-body">${rows}</div>` : ""}
  `;
}

// Single delegated listener — survives innerHTML replacements.
(function wireLintPanel() {
  document.addEventListener("click", (e) => {
    if (e.target.closest("[data-lint-close]")) { toggleLintPanel(false); return; }
    if (e.target.closest("[data-lint-fix-all]")) { applyAllLintFixes(); return; }
    const fixBtn = e.target.closest("[data-lint-fix]");
    if (fixBtn) { applyLintFix(+fixBtn.dataset.lintFix); return; }
    const row = e.target.closest("#lint-panel [data-lint-line]");
    if (row) { jumpToLine(+row.dataset.lintLine); toggleLintPanel(false); }

    // Dismiss stats popup when clicking outside it or the trigger
    if (els.statsPopup && !els.statsPopup.hidden &&
        !e.target.closest("#stats-popup") && !e.target.closest("#status-words")) {
      els.statsPopup.hidden = true;
    }
  });
})();

function jumpToLine(lineNo) {
  if (state.mode === "view") setMode("split");
  requestAnimationFrame(() => {
    const ta = document.getElementById("editor-area");
    if (!ta) return;
    const lines = ta.value.split("\n");
    let offset = 0;
    for (let i = 0; i < lineNo - 1 && i < lines.length; i++) offset += lines[i].length + 1;
    ta.focus();
    ta.setSelectionRange(offset, offset);
    const lh = parseFloat(getComputedStyle(ta).lineHeight) || 20;
    const editor = ta.closest(".editor");
    if (editor) editor.scrollTo({ top: Math.max(0, (lineNo - 1) * lh - editor.clientHeight / 3) });
  });
}

function _writeLintFix(ta, fixed) {
  ta.setSelectionRange(0, ta.value.length);
  document.execCommand("insertText", false, fixed);
  if (ta.value !== fixed) { ta.value = fixed; ta.dispatchEvent(new Event("input", { bubbles: true })); }
  flushEdit(ta);
  scheduleLint();
}

function applyLintFix(idx) {
  const iss = _lintIssues[idx];
  if (!iss?.fix) return;
  const ta = document.getElementById("editor-area");
  if (!ta) { showWlToast("Switch to Edit or Split mode to apply fix."); return; }
  const fixed = iss.fix.apply(ta.value);
  if (fixed === ta.value) return;
  _writeLintFix(ta, fixed);
}

function applyAllLintFixes() {
  const fixable = _lintIssues.filter(i => i.fix);
  if (!fixable.length) return;
  const ta = document.getElementById("editor-area");
  if (!ta) { showWlToast("Switch to Edit or Split mode to apply fixes."); return; }
  // Apply bottom-to-top so line-based fixes don't shift each other's targets
  const sorted = [...fixable].sort((a, b) => b.line - a.line);
  let content = ta.value;
  for (const iss of sorted) content = iss.fix.apply(content);
  if (content === ta.value) return;
  _writeLintFix(ta, content);
  showWlToast(`Applied ${fixable.length} fix${fixable.length !== 1 ? "es" : ""}.`);
}

function renderStatus() {
  const a = activeFile();
  const t = state.settings;
  ensureVimBar();
  if (!a) {
    els.statusbar.innerHTML = `
      <span class="group">${icon("file-text", 12)} No file</span>
      <span class="right">
        <span class="group">${THEMES.find(x => x.id === t.theme)?.label || ""}</span>
      </span>
    `;
    return;
  }
  const text = a.content.replace(/[`*#>_~\-]/g, "").trim();
  const words = text ? text.split(/\s+/).length : 0;
  const chars = a.content.length;
  const minutes = Math.max(1, Math.ceil(words / 220));

  // Word-count chip — uses main's goal-bar variant when a goal is set.
  const goal = t.wordGoal | 0;
  let wordSpan;
  if (goal > 0) {
    const pct = Math.min(100, Math.round((words / goal) * 100));
    const done = words >= goal;
    const near = !done && pct >= 80;
    const cls = done ? "goal-done" : near ? "goal-near" : "";
    wordSpan = `<button class="group status-btn word-goal-group ${cls}" id="status-words" data-status="words" title="Word goal: ${goal.toLocaleString()} — click for document statistics" aria-label="Word goal ${pct}% — open document statistics">` +
      `<span class="goal-bar"><span class="goal-fill" style="width:${pct}%"></span></span>` +
      `${words.toLocaleString()} / ${goal.toLocaleString()} words · ${pct}%</button>`;
  } else {
    wordSpan = `<button class="group status-btn" id="status-words" data-status="words" title="Click for document statistics" aria-label="Word count: ${words.toLocaleString()} words — open document statistics">${words.toLocaleString()} words · ${chars.toLocaleString()} chars</button>`;
  }

  // Line/column + selected word count (from the live textarea when present).
  const ta = document.getElementById("editor-area");
  let posLabel = "";
  let selLabel = "";
  if (ta) {
    const pos = ta.selectionStart;
    const before = ta.value.slice(0, pos);
    const line = before.split("\n").length;
    const col  = pos - (before.lastIndexOf("\n") + 1) + 1;
    posLabel = `<span class="group" data-status="pos" title="Line ${line}, column ${col}">Ln ${line}, Col ${col}</span>`;
    if (ta.selectionEnd > ta.selectionStart) {
      const sel = ta.value.slice(ta.selectionStart, ta.selectionEnd);
      const cleaned = sel.replace(/[`*#>_~\-]/g, "").trim();
      const selWords = cleaned ? cleaned.split(/\s+/).length : 0;
      selLabel = `<span class="group" data-status="sel" title="Selection: ${sel.length} chars">${selWords.toLocaleString()} sel</span>`;
    }
  }

  // Current heading path (chain of ancestor headings up to the caret line).
  let headingPath = "";
  if (ta) {
    const caretLine = ta.value.slice(0, ta.selectionStart).split("\n").length;
    const lines = a.content.split("\n");
    const stack = [];
    let inFence = false;
    for (let i = 0; i < Math.min(caretLine, lines.length); i++) {
      const ln = lines[i];
      if (/^```/.test(ln)) { inFence = !inFence; continue; }
      if (inFence) continue;
      const m = ln.match(/^(#{1,6})\s+(.*)$/);
      if (m) {
        const lvl = m[1].length;
        while (stack.length && stack[stack.length - 1].lvl >= lvl) stack.pop();
        stack.push({ lvl, text: m[2].trim() });
      }
    }
    if (stack.length) {
      const trail = stack.map(s => escapeHtml(s.text)).join(" › ");
      headingPath = `<span class="group status-heading" data-status="heading" title="Current heading path">${icon("list", 11)} ${trail}</span>`;
    }
  }

  const sessionSpan = (_sessionStart !== null)
    ? `<span class="group">↑ ${fmtSession(Date.now() - _sessionStart)}</span>`
    : "";
  const savedSpan = (typeof _lastSaveTime !== "undefined" && _lastSaveTime)
    ? `<span class="group saved-indicator" title="Last saved at ${new Date(_lastSaveTime).toLocaleTimeString()}">${icon("check", 11)} ${timeSince(_lastSaveTime)}</span>`
    : "";
  const counts = _lintIssues.reduce((acc, x) => {
    const s = x.severity || "warning";
    acc[s] = (acc[s] || 0) + 1;
    return acc;
  }, {});
  const lintSpan = _lintIssues.length
    ? `<span class="group lint-indicator" id="lint-indicator" title="${counts.error || 0} errors, ${counts.warning || 0} warnings, ${counts.info || 0} info">${
        counts.error ? `<span class="lint-dot sev-error">${counts.error}</span>` : ""}${
        counts.warning ? `<span class="lint-dot sev-warning">${counts.warning}</span>` : ""}${
        counts.info ? `<span class="lint-dot sev-info">${counts.info}</span>` : ""}</span>`
    : "";

  let saveState = "";
  if (a._saveState === "saving") saveState = `<span class="group save-state saving">Saving…</span>`;
  else if (a._saveState === "failed") saveState = `<button class="group status-btn save-state failed" data-status="save-failed" title="Click for details" aria-label="Save failed — click for details">Save failed</button>`;
  else if (a._saveState === "saved" || a._savedAt) saveState = `<span class="group save-state saved" title="Last saved ${new Date(a._savedAt || Date.now()).toLocaleTimeString()}">Saved ${relativeTime(a._savedAt || Date.now())}</span>`;

  const eolLabel = (a.eol || "lf").toUpperCase();
  const bomLabel = a.bom ? " (BOM)" : "";

  const tasks = countTasks(a.content);
  const taskSpan = tasks.total > 0
    ? `<button class="group status-btn status-tasks${tasks.total - tasks.done === 0 ? " complete" : ""}" data-status="tasks" title="${tasks.done}/${tasks.total} tasks done" aria-label="${tasks.done} of ${tasks.total} tasks done — move completed to Done section">☑ ${tasks.done}/${tasks.total}</button>`
    : "";

  // Citation pill — only when the doc has @key references.
  const cites = countCitations(a.content);
  const citeSpan = cites.total > 0
    ? `<span class="group status-cites${cites.unknown ? " has-unknown" : ""}" title="${cites.total} citation${cites.total === 1 ? "" : "s"}${cites.unknown ? `, ${cites.unknown} unknown` : ""}">@ ${cites.total}${cites.unknown ? ` · ${cites.unknown}?` : ""}</span>`
    : "";

  els.statusbar.innerHTML = `
    <button class="group status-btn status-path" data-status="path" title="Reveal in file manager" aria-label="Reveal ${escapeHtml(a.path || a.name)} in file manager">${icon("file-text", 12)} ${escapeHtml(a.path || a.name)}</button>
    ${saveState ? `<span class="sep"></span>${saveState}` : ""}
    <span class="sep"></span>
    <button class="group status-btn" data-status="eol" title="Toggle line endings (LF ↔ CRLF)" aria-label="Line endings: ${eolLabel} — click to toggle">${eolLabel}</button>
    <span class="sep"></span>
    <button class="group status-btn" data-status="bom" title="UTF-8${bomLabel ? " with byte-order mark" : ""}" aria-label="Encoding: UTF-8${bomLabel} — click to toggle BOM">UTF-8${bomLabel}</button>
    ${headingPath ? `<span class="sep"></span>${headingPath}` : ""}
    ${posLabel ? `<span class="sep"></span>${posLabel}` : ""}
    <span class="right">
      ${selLabel}
      ${citeSpan}
      ${taskSpan}
      ${wordSpan}
      ${sessionSpan}
      ${savedSpan}
      ${lintSpan}
      <span class="group">${icon("clock", 11)} ${minutes} min read</span>
      ${llmStatusChipHtml()}
      <button class="group status-btn status-theme" data-status="theme" title="Click to change theme" aria-label="Theme: ${THEMES.find(x => x.id === t.theme)?.label || ""} — click to change">${THEMES.find(x => x.id === t.theme)?.label || ""}</button>
    </span>
  `;
}

// =====================================================================
// Named snapshots + auto-snapshots
// Named: { name, content, time }       under  jmg.snap.<b64>      (cap 20)
// Auto:  { ts, content, label: null }  under  jmg.snap.auto.<b64> (cap N)
// =====================================================================

function _snapKey(pathOrName) {
  try { return "jmg.snap." + btoa(pathOrName).replace(/[=+/]/g, c => ({ "=": "", "+": "-", "/": "_" })[c]); }
  catch { return "jmg.snap." + pathOrName.replace(/\W/g, "_"); }
}
function _autoSnapKey(pathOrName) {
  try { return "jmg.snap.auto." + btoa(pathOrName).replace(/[=+/]/g, c => ({ "=": "", "+": "-", "/": "_" })[c]); }
  catch { return "jmg.snap.auto." + pathOrName.replace(/\W/g, "_"); }
}
function getSnapshots(pathOrName) {
  try { return JSON.parse(localStorage.getItem(_snapKey(pathOrName)) || "[]"); } catch { return []; }
}
function setSnapshots(pathOrName, snaps) {
  try { localStorage.setItem(_snapKey(pathOrName), JSON.stringify(snaps)); } catch (err) { console.warn("snapshot save failed", err); }
}
function getAutoSnapshots(pathOrName) {
  try { return JSON.parse(localStorage.getItem(_autoSnapKey(pathOrName)) || "[]"); } catch { return []; }
}
function setAutoSnapshots(pathOrName, snaps) {
  try { localStorage.setItem(_autoSnapKey(pathOrName), JSON.stringify(snaps)); }
  catch (err) {
    // Quota likely exceeded — drop oldest half and retry once.
    try {
      const half = snaps.slice(0, Math.max(1, Math.floor(snaps.length / 2)));
      localStorage.setItem(_autoSnapKey(pathOrName), JSON.stringify(half));
      showWlToast("Snapshot storage trimmed");
    } catch (_) { console.warn("auto-snapshot save failed", err); }
  }
}

function saveSnapshot() {
  const a = activeFile();
  if (!a) return;
  const name = prompt("Snapshot name (e.g. 'Draft 1', 'Before rewrite'):");
  if (!name) return;
  const key = a.path || a.name;
  const snaps = getSnapshots(key);
  snaps.unshift({ name, content: a.content, time: Date.now() });
  setSnapshots(key, snaps.slice(0, 20));
  showWlToast("Snapshot saved: " + name);
}

// ---- Auto-snapshot trigger ---------------------------------------------
// State per active file: when the buffer first went dirty, when we last took
// an auto-snapshot, and a pending 10s idle timer.
const __autoSnap = {
  timer: null,
  // Map<fileKey, { dirtySince: number, lastAt: number }>
  meta: new Map(),
};
function _autoSnapMeta(key) {
  let m = __autoSnap.meta.get(key);
  if (!m) { m = { dirtySince: 0, lastAt: 0 }; __autoSnap.meta.set(key, m); }
  return m;
}
function maybeAutoSnapshot() {
  const a = activeFile();
  if (!a) return;
  const t = state.settings;
  if (t.autoSnapshot === false) return;
  const key = a.path || a.name;
  const meta = _autoSnapMeta(key);
  if (a.dirty) {
    if (!meta.dirtySince) meta.dirtySince = Date.now();
  } else {
    meta.dirtySince = 0;
  }
  // Debounced 10s idle check. Re-arms on every edit.
  clearTimeout(__autoSnap.timer);
  __autoSnap.timer = setTimeout(() => _autoSnapAttempt(key, a.id), 10_000);
}
function _autoSnapAttempt(key, fileId) {
  const a = activeFile();
  if (!a || a.id !== fileId) return; // file/tab changed since timer started
  const t = state.settings;
  if (t.autoSnapshot === false) return;
  const meta = _autoSnapMeta(key);
  if (!meta.dirtySince) return;
  const intervalMs = Math.max(1, Math.min(60, t.autoSnapshotInterval || 5)) * 60_000;
  const now = Date.now();
  if (now - meta.dirtySince < intervalMs) return;
  if (meta.lastAt && now - meta.lastAt < intervalMs) return;
  const snaps = getAutoSnapshots(key);
  if (snaps.length && snaps[0].content === a.content) return;
  snaps.unshift({ ts: now, content: a.content, label: null });
  const cap = Math.max(1, Math.min(200, t.autoSnapshotCap || 50));
  setAutoSnapshots(key, snaps.slice(0, cap));
  meta.lastAt = now;
}

function restoreSnapshot() {
  const a = activeFile();
  const ta = document.getElementById("editor-area");
  if (!a || !ta) return;
  const key = a.path || a.name;
  const snaps = getSnapshots(key);
  if (!snaps.length) { showWlToast("No snapshots for this file."); return; }
  const menu = document.createElement("div");
  menu.className = "snapshot-menu";
  menu.innerHTML = `
    <div class="snap-title">Restore snapshot</div>
    ${snaps.map((s, i) => `
      <div class="snap-item" data-snap-idx="${i}">
        <span class="snap-name">${escapeHtml(s.name)}</span>
        <span class="snap-date">${new Date(s.time).toLocaleString()}</span>
      </div>
    `).join("")}
    <div class="snap-item snap-cancel">Cancel</div>
  `;
  document.body.append(menu);
  const remove = () => menu.remove();
  menu.addEventListener("click", (e) => {
    const item = e.target.closest("[data-snap-idx]");
    if (e.target.closest(".snap-cancel")) { remove(); return; }
    if (!item) return;
    const idx = parseInt(item.dataset.snapIdx, 10);
    if (isNaN(idx)) return;
    remove();
    if (!confirm(`Restore "${snaps[idx].name}"? Current content will be replaced.`)) return;
    ta.value = snaps[idx].content;
    a.content = snaps[idx].content;
    a.dirty = true;
    flushEdit(ta);
    showWlToast("Restored: " + snaps[idx].name);
  });
  document.addEventListener("click", function onOut(ev) {
    if (!menu.contains(ev.target)) { remove(); document.removeEventListener("click", onOut); }
  }, { capture: true, once: false });
  // position near centre
  Object.assign(menu.style, { top: "30%", left: "50%", transform: "translateX(-50%)" });
}

// =====================================================================
// Snapshot timeline — sidebar listing of named + auto snapshots
// =====================================================================

// Cache for the most-recently-computed diff body so we don't re-invoke
// the Rust diff for the same snapshot on every hover.
const __snapDiffCache = new Map();

function _snapFingerprint(content) {
  if (!content) return "empty";
  const lines = content.split("\n");
  for (const ln of lines) {
    const m = ln.match(/^\s*#+\s+(.+?)\s*$/);
    if (m) return m[1].slice(0, 80);
  }
  const words = (content.trim().match(/\S+/g) || []).length;
  return words + " word" + (words === 1 ? "" : "s");
}

// Combine named + auto snapshots into a single chronological list.
function _combinedSnapshots(key) {
  const named = getSnapshots(key).map((s, i) => ({
    kind: "named", idx: i, ts: s.time, content: s.content, label: s.name,
  }));
  const auto = getAutoSnapshots(key).map((s, i) => ({
    kind: "auto", idx: i, ts: s.ts, content: s.content, label: s.label || null,
  }));
  return [...named, ...auto].sort((a, b) => b.ts - a.ts);
}

function showSnapshotTimeline() {
  const a = activeFile();
  if (!a) { showWlToast("No active file."); return; }
  closeSnapshotTimeline();
  const panel = document.createElement("aside");
  panel.className = "snapshot-timeline";
  panel.id = "snapshot-timeline";
  document.body.appendChild(panel);
  renderSnapshotTimeline();
  // Esc to close.
  panel._escHandler = (e) => { if (e.key === "Escape") closeSnapshotTimeline(); };
  document.addEventListener("keydown", panel._escHandler);
}

function closeSnapshotTimeline() {
  const panel = document.getElementById("snapshot-timeline");
  if (!panel) return;
  if (panel._escHandler) document.removeEventListener("keydown", panel._escHandler);
  panel.remove();
  __snapDiffCache.clear();
}

function renderSnapshotTimeline() {
  const panel = document.getElementById("snapshot-timeline");
  if (!panel) return;
  const a = activeFile();
  if (!a) { closeSnapshotTimeline(); return; }
  const key = a.path || a.name;
  const all = _combinedSnapshots(key);
  const fileLabel = a.name || a.path || "Untitled";

  panel.innerHTML = `
    <div class="snap-tl-head">
      <div class="snap-tl-title">Snapshots</div>
      <div class="snap-tl-sub" title="${esc(fileLabel)}">${escapeHtml(fileLabel)}</div>
      <button class="icon-btn" id="snap-tl-save" title="Save a named snapshot now">${icon("plus", 12)}</button>
      <button class="icon-btn" id="snap-tl-close" title="Close (Esc)">${icon("x", 12)}</button>
    </div>
    ${all.length === 0
      ? `<div class="snap-tl-empty">No snapshots yet. Edit and pause to capture one, or use “Save named snapshot…”.</div>`
      : `<div class="snap-tl-list">${all.map((s, i) => `
          <div class="snap-tl-row${s.kind === "named" ? " is-named" : ""}" data-snap-i="${i}" tabindex="0">
            <div class="snap-tl-row-top">
              <span class="snap-tl-kind">${s.kind === "named" ? "named" : "auto"}</span>
              <span class="snap-tl-time" title="${esc(new Date(s.ts).toLocaleString())}">${relativeTime(s.ts)}</span>
            </div>
            ${s.label ? `<div class="snap-tl-label">${escapeHtml(s.label)}</div>` : ""}
            <div class="snap-tl-fp">${escapeHtml(_snapFingerprint(s.content))}</div>
            <div class="snap-tl-actions">
              <button class="ghost-btn" data-snap-restore="${i}" title="Replace current buffer with this snapshot">Restore</button>
              ${s.kind === "auto"
                ? `<button class="ghost-btn" data-snap-name="${i}" title="Promote to a named snapshot">Name</button>`
                : ""}
              <button class="icon-btn" data-snap-del="${i}" title="Delete this snapshot">${icon("trash", 12)}</button>
            </div>
            <div class="snap-tl-diff" data-diff-i="${i}" hidden></div>
          </div>
        `).join("")}</div>`}
  `;

  // Wire row interactions.
  panel.querySelectorAll(".snap-tl-row").forEach(row => {
    const i = +row.dataset.snapI;
    const snap = all[i];
    row.addEventListener("mouseenter", () => _showSnapDiff(row, snap, a.content));
    row.addEventListener("focus",      () => _showSnapDiff(row, snap, a.content));
    row.addEventListener("mouseleave", () => _hideSnapDiff(row));
    row.addEventListener("blur",       () => _hideSnapDiff(row));
  });
  panel.addEventListener("click", (e) => {
    if (e.target.closest("#snap-tl-close")) { closeSnapshotTimeline(); return; }
    if (e.target.closest("#snap-tl-save")) { saveSnapshot(); renderSnapshotTimeline(); return; }
    const rest = e.target.closest("[data-snap-restore]");
    if (rest) { _snapTimelineRestore(all[+rest.dataset.snapRestore]); return; }
    const nm = e.target.closest("[data-snap-name]");
    if (nm) { _snapTimelinePromote(all[+nm.dataset.snapName]); return; }
    const del = e.target.closest("[data-snap-del]");
    if (del) { _snapTimelineDelete(all[+del.dataset.snapDel]); return; }
  });
}

async function _showSnapDiff(row, snap, current) {
  const box = row.querySelector(".snap-tl-diff");
  if (!box) return;
  box.hidden = false;
  if (snap.content === current) { box.textContent = "Identical to current buffer."; return; }
  const cached = __snapDiffCache.get(snap.ts + ":" + snap.kind);
  if (cached !== undefined) { box.innerHTML = cached; return; }
  box.textContent = "Computing diff…";
  try {
    const diffed = await invoke("diff_documents", {
      a: snap.content, b: current, granularity: "word",
    });
    // Render a compact preview: insertions/deletions only, first ~6 lines.
    const summary = _summariseDiff(diffed);
    __snapDiffCache.set(snap.ts + ":" + snap.kind, summary);
    box.innerHTML = summary;
  } catch (err) {
    box.textContent = "Diff failed.";
  }
}
function _hideSnapDiff(row) {
  const box = row.querySelector(".snap-tl-diff");
  if (box) { box.hidden = true; box.innerHTML = ""; }
}

// Trim a CriticMarkup-formatted diff to the parts that actually changed.
function _summariseDiff(diffed) {
  const out = [];
  const re = /\{(\+\+|--)([\s\S]*?)\1\}/g;
  let m, n = 0;
  while ((m = re.exec(diffed)) !== null) {
    const cls = m[1] === "++" ? "cm-ins" : "cm-del";
    const txt = escapeHtml(m[2]).slice(0, 120);
    out.push(`<span class="${cls}">${txt}</span>`);
    if (++n >= 8) { out.push("<span class=\"snap-tl-more\">…</span>"); break; }
  }
  return out.length ? out.join(" ") : "No textual changes detected.";
}

function _snapTimelineRestore(snap) {
  const a = activeFile();
  if (!a || !snap) return;
  if (a.dirty && a.content !== snap.content) {
    if (!confirm("Unsaved changes will be replaced. Restore this snapshot?")) return;
  } else if (a.content === snap.content) {
    showWlToast("Already at this snapshot.");
    return;
  }
  const ta = document.getElementById("editor-area");
  a.content = snap.content;
  a.dirty = true;
  if (ta) ta.value = snap.content;
  pushHistory(a, { force: true });
  onAfterEdit();
  renderContent();
  showWlToast(snap.kind === "named" ? `Restored: ${snap.label}` : "Restored auto-snapshot");
  renderSnapshotTimeline();
}

function _snapTimelinePromote(snap) {
  if (!snap || snap.kind !== "auto") return;
  const a = activeFile();
  if (!a) return;
  const name = prompt("Name this snapshot:", snap.label || "");
  if (!name || !name.trim()) return;
  const key = a.path || a.name;
  const named = getSnapshots(key);
  named.unshift({ name: name.trim(), content: snap.content, time: snap.ts });
  setSnapshots(key, named.slice(0, 20));
  // Remove from auto ring so it isn't duplicated in the timeline.
  const auto = getAutoSnapshots(key).filter(s => s.ts !== snap.ts);
  setAutoSnapshots(key, auto);
  showWlToast("Promoted: " + name.trim());
  renderSnapshotTimeline();
}

function _snapTimelineDelete(snap) {
  if (!snap) return;
  const a = activeFile();
  if (!a) return;
  if (!confirm(snap.kind === "named"
    ? `Delete named snapshot "${snap.label}"?`
    : "Delete this auto-snapshot?")) return;
  const key = a.path || a.name;
  if (snap.kind === "named") {
    const named = getSnapshots(key).filter(s => s.time !== snap.ts);
    setSnapshots(key, named);
  } else {
    const auto = getAutoSnapshots(key).filter(s => s.ts !== snap.ts);
    setAutoSnapshots(key, auto);
  }
  renderSnapshotTimeline();
}

// =====================================================================
// CriticMarkup — plain-text editorial review
// Spec: https://fletcher.github.io/MultiMarkdown-6/syntax/critic.html
// Tokens: {++ins++}  {--del--}  {~~old~>new~~}  {>>comment<<}  {==hl==}
// =====================================================================

function hasCriticMarkup(text) {
  return /\{\+\+|{--|{>>|{==|{~~/.test(text);
}

// Single-pass replacer: matches code spans/fences first (to skip them),
// then all five CriticMarkup token forms.
const _CM_RE = /(`{3,}[\s\S]*?`{3,}|`[^`\n]+`|\{\+\+[\s\S]*?\+\+\}|\{--[\s\S]*?--\}|\{~~[\s\S]*?~~\}|\{>>[\s\S]*?<<\}|\{==[\s\S]*?==\})/g;

// Populated each time processCriticMarkup runs. Maps id → { type, full, text1, text2 }.
// Keyed by IDs from processCriticMarkup (used by inline preview action bars).
let _cmTokenMap = new Map();

// Populated each time renderAnnotations runs. Maps id → { type, full, text, text2 }.
// Keyed by IDs from buildAnnotationsList (used by annotations panel buttons).
// Separate from _cmTokenMap because both iterate different sources (frontmatter-stripped
// vs full content), which can shift IDs for any document with frontmatter.
let _annItemMap = new Map();

function processCriticMarkup(src, mode) {
  if (!src || !hasCriticMarkup(src)) { _cmTokenMap = new Map(); return src; }
  _cmTokenMap = new Map();
  let id = 0;
  return src.replace(_CM_RE, (full) => {
    if (full[0] === "`") return full; // code span/fence — leave untouched
    let m;
    // {++insertion++}
    if ((m = full.match(/^\{\+\+([\s\S]*?)\+\+\}$/))) {
      const myId = ++id;
      _cmTokenMap.set(myId, { type: "ins", full, text1: m[1] });
      return mode === "clean" ? m[1]
        : `<ins class="cm-ins" data-cm-id="${myId}" data-cm-type="ins">${m[1]}</ins>`;
    }
    // {--deletion--}
    if ((m = full.match(/^\{--([\s\S]*?)--\}$/))) {
      const myId = ++id;
      _cmTokenMap.set(myId, { type: "del", full, text1: m[1] });
      return mode === "clean" ? ""
        : `<del class="cm-del" data-cm-id="${myId}" data-cm-type="del">${m[1]}</del>`;
    }
    // {~~old~>new~~}
    if ((m = full.match(/^\{~~([\s\S]*?)~>([\s\S]*?)~~\}$/))) {
      const myId = ++id;
      _cmTokenMap.set(myId, { type: "sub", full, text1: m[1], text2: m[2] });
      return mode === "clean" ? m[2]
        : `<del class="cm-del" data-cm-id="${myId}" data-cm-type="sub-del">${m[1]}</del><ins class="cm-ins" data-cm-id="${myId}" data-cm-type="sub-ins">${m[2]}</ins>`;
    }
    // {>>comment<<}
    if ((m = full.match(/^\{>>([\s\S]*?)<<\}$/))) {
      const myId = ++id;
      _cmTokenMap.set(myId, { type: "comment", full, text1: m[1].trim() });
      return mode === "clean" ? ""
        : `<span class="cm-comment-anchor" data-cm-id="${myId}" data-cm-type="comment"><span class="cm-comment-marker" aria-hidden="true">&#x25BE;</span><span class="cm-comment-bubble">${escapeHtmlBasic(m[1].trim())}</span></span>`;
    }
    // {==highlight==}
    if ((m = full.match(/^\{==([\s\S]*?)==\}$/))) {
      const myId = ++id;
      _cmTokenMap.set(myId, { type: "hl", full, text1: m[1] });
      return mode === "clean" ? m[1]
        : `<mark class="cm-hl" data-cm-id="${myId}" data-cm-type="hl">${m[1]}</mark>`;
    }
    return full;
  });
}

// Accept all tracked changes in source text (does not alter the file on disk).
function criticAcceptAll(src) {
  return src
    .replace(/\{\+\+([\s\S]*?)\+\+\}/g, "$1")
    .replace(/\{--([\s\S]*?)--\}/g, "")
    .replace(/\{~~([\s\S]*?)~>([\s\S]*?)~~\}/g, "$2")
    .replace(/\{>>([\s\S]*?)<<\}/g, "")
    .replace(/\{==([\s\S]*?)==\}/g, "$1");
}

// Reject all tracked changes in source text.
function criticRejectAll(src) {
  return src
    .replace(/\{\+\+([\s\S]*?)\+\+\}/g, "")
    .replace(/\{--([\s\S]*?)--\}/g, "$1")
    .replace(/\{~~([\s\S]*?)~>([\s\S]*?)~~\}/g, "$1")
    .replace(/\{>>([\s\S]*?)<<\}/g, "")
    .replace(/\{==([\s\S]*?)==\}/g, "$1");
}

// Apply a transform function (criticAcceptAll / criticRejectAll) to the
// active tab's content and push it back into the editor.
function applyToActiveContent(fn) {
  const a = activeFile();
  if (!a) return;
  _applyContentChange(a, fn(a.content));
  showWlToast("Changes resolved.");
}

// Toggle criticMode between "markup" and "clean", re-render preview.
function toggleCriticMode() {
  state.criticMode = state.criticMode === "markup" ? "clean" : "markup";
  schedulePreviewRender();
  renderAll();
}

// Insert a {>>comment<<} token at cursor (wraps selection if present).
function insertCriticComment() {
  const ta = document.getElementById("editor-area");
  if (!ta) return;
  const { selectionStart: s, selectionEnd: e, value } = ta;
  const sel  = value.slice(s, e);
  const name = state.settings.reviewerName ? `@${state.settings.reviewerName}: ` : "";
  const token = `{>>${name}${sel}<<}`;
  // Use document.execCommand so the insert is undoable.
  ta.focus();
  ta.setSelectionRange(s, e);
  document.execCommand("insertText", false, token);
  // Position cursor before the closing <<}
  const newPos = s + token.length - 3;
  ta.setSelectionRange(newPos, newPos);
  flushEdit(ta);
}

// Compare current document content to a named snapshot using Myers diff,
// opening the CriticMarkup-annotated result in a new unsaved tab.
async function compareToSnapshot() {
  const a = activeFile();
  if (!a) return;
  const key = a.path || a.name;
  const snaps = getSnapshots(key);
  if (!snaps.length) { showWlToast("No snapshots for this file."); return; }

  // Show snapshot picker (reuse the restoreSnapshot menu pattern)
  const choice = await new Promise(resolve => {
    const menu = document.createElement("div");
    menu.className = "snapshot-menu";
    menu.innerHTML = `
      <div class="snap-title">Compare to snapshot</div>
      ${snaps.map((s, i) => `
        <div class="snap-item" data-snap-idx="${i}">
          <span class="snap-name">${escapeHtml(s.name)}</span>
          <span class="snap-date">${new Date(s.time).toLocaleString()}</span>
        </div>
      `).join("")}
      <div class="snap-item snap-cancel">Cancel</div>
    `;
    document.body.append(menu);
    Object.assign(menu.style, { top: "30%", left: "50%", transform: "translateX(-50%)" });
    const cleanup = () => menu.remove();
    menu.addEventListener("click", (ev) => {
      if (ev.target.closest(".snap-cancel")) { cleanup(); resolve(null); return; }
      const item = ev.target.closest("[data-snap-idx]");
      if (!item) return;
      cleanup();
      resolve(parseInt(item.dataset.snapIdx, 10));
    });
    document.addEventListener("click", function onOut(ev) {
      if (!menu.contains(ev.target)) { cleanup(); resolve(null); document.removeEventListener("click", onOut); }
    }, { capture: true, once: false });
  });

  if (choice === null || isNaN(choice)) return;
  const snap = snaps[choice];

  // Compute diff using the Rust backend
  let diffed;
  try {
    diffed = await invoke("diff_documents", {
      a: snap.content,
      b: a.content,
      granularity: "word",
    });
  } catch (err) {
    showWlToast("Diff failed: " + err); return;
  }

  // Open result in a new unsaved tab
  const diffName = `diff-${a.name}`;
  const diffFile = newFile({ name: diffName, content: diffed });
  state.files.push(diffFile);
  state.openTabs.push(diffFile.id);
  state.activeId = diffFile.id;
  state.criticMode = "markup";
  renderAll();
  showWlToast(`Diff opened: ${snap.name} → current`);
}

// =====================================================================
// CriticMarkup — per-change accept / reject + annotations panel
// =====================================================================

// Commit a CM accept/reject change: update content, push history, then do a
// synchronous re-render so the view reflects the change immediately in all modes.
// (schedulePreviewRender alone is too slow and doesn't help in review or edit mode.)
function _applyContentChange(a, result) {
  a.content = result;
  a.dirty = true;
  pushHistory(a, { force: true });
  onAfterEdit();
  renderContent();
  renderAnnotations();
}

// Resolve a single CM token in a.content: remove the markup wrapper and
// leave either the kept text (accept) or the discarded text (reject).
function _resolveToken(a, full, replacement) {
  const idx = a.content.indexOf(full);
  if (idx === -1) return;
  _applyContentChange(a, a.content.slice(0, idx) + replacement + a.content.slice(idx + full.length));
}

// Apply a single-change accept to the active file's source text.
// Uses _annItemMap (populated by renderAnnotations) for panel buttons; falls
// back to _cmTokenMap for inline preview action-bar buttons.
function acceptChange(id) {
  const a = activeFile();
  if (!a) return;
  const info = _annItemMap.get(id) || _cmTokenMap.get(id);
  if (!info) return;
  const { type, full } = info;
  const text1 = info.text1 !== undefined ? info.text1 : info.text;
  const text2 = info.text2;
  const replacement =
    type === "ins"     ? text1 :
    type === "del"     ? ""    :
    type === "sub"     ? (text2 || "") :
    type === "comment" ? ""    :
    type === "hl"      ? text1 : full;
  _resolveToken(a, full, replacement);
}

// Apply a single-change reject to the active file's source text.
function rejectChange(id) {
  const a = activeFile();
  if (!a) return;
  const info = _annItemMap.get(id) || _cmTokenMap.get(id);
  if (!info) return;
  const { type, full } = info;
  const text1 = info.text1 !== undefined ? info.text1 : info.text;
  const replacement =
    type === "ins"     ? ""    :
    type === "del"     ? text1 :
    type === "sub"     ? text1 :
    type === "comment" ? ""    :
    type === "hl"      ? text1 : full;
  _resolveToken(a, full, replacement);
}

// Extract all CM tokens from src and return an ordered array of annotation objects.
function buildAnnotationsList(src) {
  if (!src || !hasCriticMarkup(src)) return [];
  const items = [];
  let id = 0;
  const re = new RegExp(_CM_RE.source, "g");
  let m;
  while ((m = re.exec(src)) !== null) {
    const full = m[0];
    if (full[0] === "`") continue;
    let mm;
    if ((mm = full.match(/^\{\+\+([\s\S]*?)\+\+\}$/)))
      items.push({ id: ++id, type: "ins", text: mm[1], full });
    else if ((mm = full.match(/^\{--([\s\S]*?)--\}$/)))
      items.push({ id: ++id, type: "del", text: mm[1], full });
    else if ((mm = full.match(/^\{~~([\s\S]*?)~>([\s\S]*?)~~\}$/)))
      items.push({ id: ++id, type: "sub", text: mm[1], text2: mm[2], full });
    else if ((mm = full.match(/^\{>>([\s\S]*?)<<\}$/)))
      items.push({ id: ++id, type: "comment", text: mm[1].trim(), full });
    else if ((mm = full.match(/^\{==([\s\S]*?)==\}$/)))
      items.push({ id: ++id, type: "hl", text: mm[1], full });
  }
  return items;
}

const _ANN_LABELS = { ins: "Insert", del: "Delete", sub: "Substitute", comment: "Comment", hl: "Highlight" };
const _ANN_CLASS  = { ins: "ann-ins", del: "ann-del", sub: "ann-sub", comment: "ann-comment", hl: "ann-hl" };

function renderAnnotations() {
  if (!els.annotations) return;
  const a = activeFile();
  if (!a || !state.settings.showAnnotations || !hasCriticMarkup(a.content)) {
    els.annotations.innerHTML = "";
    return;
  }
  const items = buildAnnotationsList(a.content);
  if (!items.length) { _annItemMap = new Map(); els.annotations.innerHTML = ""; return; }

  // Rebuild the panel-local lookup so acceptChange/rejectChange can work without
  // _cmTokenMap, which is keyed from processCriticMarkup's (frontmatter-stripped)
  // source and can have different IDs from buildAnnotationsList on the full content.
  _annItemMap = new Map(items.map(it => [it.id, it]));

  const inMarkup = state.criticMode === "markup";
  const rows = items.map(it => {
    const label = _ANN_LABELS[it.type] || it.type;
    const cls   = _ANN_CLASS[it.type] || "";
    const snippet = (it.text || "").slice(0, 60) + ((it.text || "").length > 60 ? "…" : "");
    const snippet2 = it.text2 ? ` → ${(it.text2 || "").slice(0, 40)}` : "";
    const canChange = it.type !== "hl";
    const actions = canChange && inMarkup ? `
      <div class="ann-actions">
        <button class="ann-btn ann-accept" data-ann-id="${it.id}" title="Accept this change">✓</button>
        <button class="ann-btn ann-reject" data-ann-id="${it.id}" title="Reject this change">✗</button>
      </div>` : "";
    return `
      <div class="ann-item" data-ann-scroll="${it.id}">
        <span class="ann-badge ${cls}">${label}</span>
        <span class="ann-text">${escapeHtml(snippet)}${escapeHtml(snippet2)}</span>
        ${actions}
      </div>`;
  }).join("");

  els.annotations.innerHTML = `
    <div class="ann-resizer" id="ann-resizer" title="Drag to resize"></div>
    <div class="ann-title">Annotations <span class="ann-count">${items.length}</span></div>
    <div class="ann-list">${rows}</div>
    <div class="ann-foot">
      <button class="ghost-btn" id="ann-accept-all-btn">Accept all</button>
      <button class="ghost-btn" id="ann-reject-all-btn">Reject all</button>
    </div>`;

  const annAccAll = document.getElementById("ann-accept-all-btn");
  if (annAccAll) annAccAll.onclick = () => applyToActiveContent(criticAcceptAll);
  const annRejAll = document.getElementById("ann-reject-all-btn");
  if (annRejAll) annRejAll.onclick = () => applyToActiveContent(criticRejectAll);
}

// Delegated click handler for per-item accept/reject in the annotations panel.
// Wired once after DOM creation.
function wireAnnotationsPanel() {
  els.annotations.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-ann-id]");
    if (!btn) return;
    const id = parseInt(btn.dataset.annId, 10);
    if (btn.classList.contains("ann-accept")) acceptChange(id);
    else if (btn.classList.contains("ann-reject")) rejectChange(id);
  });
  // Click on ann-item scrolls preview to that element
  els.annotations.addEventListener("click", (e) => {
    if (e.target.closest("[data-ann-id]")) return; // button handled above
    const item = e.target.closest("[data-ann-scroll]");
    if (!item) return;
    const id = item.dataset.annScroll;
    const el = document.querySelector(`.reader-inner [data-cm-id="${id}"]`);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
  });
}

// =====================================================================
// Document statistics popup
// =====================================================================

function _countSyllables(word) {
  word = word.toLowerCase().replace(/[^a-z]/g, "");
  if (!word) return 0;
  const vowelGroups = word.match(/[aeiou]+/g);
  let n = vowelGroups ? vowelGroups.length : 1;
  if (word.endsWith("e") && n > 1) n--;
  return Math.max(1, n);
}

function computeDocStats(src) {
  const plain = src.replace(/^---[\s\S]*?---\n?/, "")   // strip frontmatter
                   .replace(/```[\s\S]*?```/g, " ")     // strip code blocks
                   .replace(/`[^`]*`/g, " ")            // strip inline code
                   .replace(/!\[.*?\]\(.*?\)/g, " ")    // strip images
                   .replace(/\[([^\]]*)\]\(.*?\)/g, "$1") // unwrap links
                   .replace(/^#{1,6}\s+/gm, "")         // strip heading marks
                   .replace(/[*_~>|#\-]/g, " ");

  const wordList = plain.trim() ? plain.trim().split(/\s+/).filter(Boolean) : [];
  const words = wordList.length;
  const chars = src.length;
  const charsNoSpace = src.replace(/\s/g, "").length;

  const sentenceMatches = plain.match(/[^.!?]*[.!?]+/g) || [];
  const sentences = Math.max(1, sentenceMatches.filter(s => s.trim().length > 3).length);

  const paraMatches = src.replace(/```[\s\S]*?```/g, "").split(/\n{2,}/).filter(p => p.trim() && !/^---/.test(p.trim()));
  const paragraphs = paraMatches.length;

  const totalSyllables = wordList.reduce((acc, w) => acc + _countSyllables(w), 0);
  const avgWordsPerSentence = words / sentences;
  const avgSyllablesPerWord = words > 0 ? totalSyllables / words : 0;
  const fre = Math.max(0, Math.min(100, Math.round(
    206.835 - 1.015 * avgWordsPerSentence - 84.6 * avgSyllablesPerWord
  )));

  let freLabel;
  if (fre >= 90) freLabel = "Very easy";
  else if (fre >= 80) freLabel = "Easy";
  else if (fre >= 70) freLabel = "Fairly easy";
  else if (fre >= 60) freLabel = "Standard";
  else if (fre >= 50) freLabel = "Fairly difficult";
  else if (fre >= 30) freLabel = "Difficult";
  else freLabel = "Very confusing";

  const uniqueWords = new Set(wordList.map(w => w.toLowerCase().replace(/[^a-z0-9]/g, ""))).size;
  const avgWordLen = words > 0
    ? (wordList.reduce((a, w) => a + w.replace(/[^a-zA-Z]/g, "").length, 0) / words).toFixed(1)
    : 0;
  const minutes = Math.max(1, Math.ceil(words / 220));

  return { words, chars, charsNoSpace, sentences, paragraphs, uniqueWords, avgWordLen, fre, freLabel, minutes };
}

function showDocStats() {
  const a = activeFile();
  const popup = els.statsPopup;
  if (!popup) return;
  if (!popup.hidden) { popup.hidden = true; return; }
  if (!a) { popup.hidden = true; return; }

  const s = computeDocStats(a.content);
  popup.innerHTML = `
    <div class="stats-head">
      <span>Document statistics</span>
      <button class="icon-btn" id="btn-stats-close">${icon("x", 12)}</button>
    </div>
    <div class="stats-body">
      <div class="stats-row"><span class="stats-label">Words</span><span class="stats-val">${s.words.toLocaleString()}</span></div>
      <div class="stats-row"><span class="stats-label">Characters</span><span class="stats-val">${s.chars.toLocaleString()}</span></div>
      <div class="stats-row"><span class="stats-label">Chars (no spaces)</span><span class="stats-val">${s.charsNoSpace.toLocaleString()}</span></div>
      <div class="stats-row"><span class="stats-label">Sentences</span><span class="stats-val">${s.sentences.toLocaleString()}</span></div>
      <div class="stats-row"><span class="stats-label">Paragraphs</span><span class="stats-val">${s.paragraphs.toLocaleString()}</span></div>
      <div class="stats-row"><span class="stats-label">Unique words</span><span class="stats-val">${s.uniqueWords.toLocaleString()}</span></div>
      <div class="stats-row"><span class="stats-label">Avg word length</span><span class="stats-val">${s.avgWordLen} chars</span></div>
      <div class="stats-row"><span class="stats-label">Reading time</span><span class="stats-val">~${s.minutes} min</span></div>
      <div class="stats-row stats-readability">
        <span class="stats-label">Flesch reading ease</span>
        <span class="stats-val">${s.fre} — ${s.freLabel}</span>
      </div>
    </div>
  `;
  popup.hidden = false;
  document.getElementById("btn-stats-close").onclick = () => { popup.hidden = true; };
}

// Copy the rendered document (or selection) to the clipboard as rich text (text/html).
async function copyAsRichText() {
  const a = activeFile();
  if (!a) return;
  const rendered = renderMarkdown(a.content, a.path);
  const htmlDoc = `<!DOCTYPE html><html><body>${rendered.html}</body></html>`;
  try {
    await navigator.clipboard.write([
      new ClipboardItem({
        "text/html":  new Blob([htmlDoc],    { type: "text/html" }),
        "text/plain": new Blob([a.content],  { type: "text/plain" }),
      })
    ]);
    showWlToast("Copied as rich text");
  } catch {
    try {
      await navigator.clipboard.writeText(a.content);
      showWlToast("Copied as plain text");
    } catch (e2) {
      alert("Copy failed: " + e2);
    }
  }
}

// Open or create today's YYYY-MM-DD.md in the open folder.
async function openDailyNote() {
  const root = state.settings.folderRoot;
  if (!root) { showWlToast("Open a folder first to use daily notes."); return; }
  const today = new Date().toISOString().slice(0, 10);
  const sep = root.includes("/") ? "/" : "\\";
  const path = root + sep + today + ".md";
  try {
    const file = await invoke("open_file_at", { path });
    adoptOpenedFile(file);
  } catch (_) {
    const content = `# ${today}\n\n`;
    try {
      await invoke("save_file", { path, content });
      adoptOpenedFile({ path, name: today + ".md", content });
    } catch (err) { alert("Could not create daily note: " + err); }
  }
}

// Sort the selected lines (or current line) alphabetically.
function generateToc() {
  const a = activeFile();
  if (!a) return;
  const heads = extractSectionWords(a.content);
  if (!heads.length) { showWlToast("No headings found."); return; }
  const lines = heads.map(h => {
    const indent = "  ".repeat(Math.max(0, h.level - 1));
    return `${indent}- [${h.text}](#${slug(h.text)})`;
  });
  insertAtCursor("\n## Contents\n\n" + lines.join("\n") + "\n\n");
}

function renumberList() {
  const ta = document.getElementById("editor-area");
  if (!ta) return;
  const val = ta.value;
  const pos = ta.selectionStart;
  const lineNum = (val.slice(0, pos).match(/\n/g) || []).length;
  const lines = val.split("\n");
  if (!/^\s*\d+\. /.test(lines[lineNum] || "")) {
    showWlToast("Place the cursor inside a numbered list to renumber it.");
    return;
  }
  let start = lineNum;
  while (start > 0 && /^\s*\d+\. /.test(lines[start - 1])) start--;
  let end = lineNum;
  while (end < lines.length - 1 && /^\s*\d+\. /.test(lines[end + 1])) end++;
  let counter = 1;
  for (let i = start; i <= end; i++) {
    lines[i] = lines[i].replace(/^(\s*)\d+\. /, (_, ind) => `${ind}${counter++}. `);
  }
  const newVal = lines.join("\n");
  if (newVal === val) { showWlToast("List is already numbered correctly."); return; }
  ta.value = newVal;
  ta.setSelectionRange(pos, pos);
  const a = activeFile();
  if (a) { a.content = newVal; a.dirty = true; }
  flushEdit(ta);
  showWlToast("List renumbered.");
}

function sortSelectedLines() {
  const ta = document.getElementById("editor-area");
  if (!ta) return;
  const val = ta.value;
  const selStart = ta.selectionStart;
  const selEnd = ta.selectionEnd;
  if (selStart === selEnd) return;
  const lineStart = val.lastIndexOf("\n", selStart - 1) + 1;
  const lineEndIdx = val.lastIndexOf("\n", selEnd - 1);
  const blockEnd = lineEndIdx < selStart
    ? (val.indexOf("\n", selEnd) === -1 ? val.length : val.indexOf("\n", selEnd))
    : (val.indexOf("\n", lineEndIdx) === -1 ? val.length : val.indexOf("\n", lineEndIdx));
  const block = val.slice(lineStart, blockEnd);
  const sorted = block.split("\n").sort((a, b) => a.localeCompare(b)).join("\n");
  if (sorted === block) return;
  ta.setSelectionRange(lineStart, blockEnd);
  document.execCommand("insertText", false, sorted);
  flushEdit(ta);
}

function stripEmojis() {
  const ta = document.getElementById("editor-area");
  if (!ta) { showWlToast("Switch to Edit or Split mode first."); return; }
  // \p{Extended_Pictographic} covers all emoji glyphs; \p{RI}\p{RI} = country flags;
  // \p{EMod} = skin-tone modifiers; \u{FE0F}/\u{20E3} = variation selector / keycap;
  // \u{200D} = ZWJ used in compound sequences like 👨‍💻
  const emojiRe = /\p{RI}\p{RI}|\p{Extended_Pictographic}(?:\u{200D}\p{Extended_Pictographic}|\p{EMod}|\u{FE0F}\u{20E3}?)*|\p{EMod}|\u{FE0F}|\u{20E3}|\u{200D}/gu;
  const before = ta.value;
  const after = before.replace(emojiRe, "");
  if (after === before) { showWlToast("No emojis found."); return; }
  ta.setSelectionRange(0, ta.value.length);
  document.execCommand("insertText", false, after);
  if (ta.value !== after) { ta.value = after; ta.dispatchEvent(new Event("input", { bubbles: true })); }
  flushEdit(ta);
  showWlToast("Emojis removed.");
}

function toAscii() {
  const ta = document.getElementById("editor-area");
  if (!ta) { showWlToast("Switch to Edit or Split mode first."); return; }
  const SUBS = [
    [/[‘’′]/g,   "'"],
    [/[“”″]/g,   '"'],
    [/–/g,                 "--"],
    [/—/g,                 "---"],
    [/…/g,                 "..."],
    [/ /g,                 " "],
    [/[•‣⁃]/g,   "-"],
    [/→/g,                 "->"],
    [/←/g,                 "<-"],
    [/⇒/g,                 "=>"],
    [/×/g,                 "x"],
    [/÷/g,                 "/"],
    [/±/g,                 "+/-"],
    [/≠/g,                 "!="],
    [/≤/g,                 "<="],
    [/≥/g,                 ">="],
    [/≈/g,                 "~="],
    [/°/g,                 " deg"],
    [/ﬀ/g,                 "ff"],
    [/ﬁ/g,                 "fi"],
    [/ﬂ/g,                 "fl"],
    [/ﬃ/g,                 "ffi"],
    [/ﬄ/g,                 "ffl"],
  ];
  const before = ta.value;
  let after = before;
  for (const [re, sub] of SUBS) after = after.replace(re, sub);
  // Decompose accented chars into base + combining mark, then strip the marks (é → e)
  after = after.normalize("NFD").replace(/[̀-ͯ]/g, "");
  // Drop anything still non-ASCII
  after = after.replace(/[^\x00-\x7F]/g, "");
  if (after === before) { showWlToast("Document is already ASCII-only."); return; }
  ta.setSelectionRange(0, ta.value.length);
  document.execCommand("insertText", false, after);
  if (ta.value !== after) { ta.value = after; ta.dispatchEvent(new Event("input", { bubbles: true })); }
  flushEdit(ta);
  showWlToast("Converted to ASCII.");
}

async function formatDocument() {
  const ta = document.getElementById("editor-area");
  if (!ta) {
    showWlToast("Switch to Edit or Split mode to format.");
    return;
  }
  if (typeof prettier === "undefined" || !window.prettierPlugins?.markdown) {
    showWlToast("Prettier did not load — check the browser console.");
    return;
  }
  showWlToast("Formatting…");
  try {
    // Pass 1: markdown structure (headings, lists, blank lines, inline syntax)
    let result = await prettier.format(ta.value, {
      parser: "markdown",
      plugins: [window.prettierPlugins.markdown],
      proseWrap: "preserve",
    });
    // Pass 2: format each HTML block with the HTML plugin standalone —
    // the markdown plugin's embedder does not honour htmlWhitespaceSensitivity
    // so we do it ourselves, block by block.
    if (window.prettierPlugins?.html) {
      result = await formatHtmlBlocksInMarkdown(result);
    }
    if (result === ta.value) {
      showWlToast("Already clean.");
      return;
    }
    ta.setSelectionRange(0, ta.value.length);
    document.execCommand("insertText", false, result);
    if (ta.value !== result) {
      ta.value = result;
      ta.dispatchEvent(new Event("input", { bubbles: true }));
    }
    flushEdit(ta);
    showWlToast("Document formatted.");
  } catch (err) {
    showWlToast("Prettier error — see browser console.");
    console.error("formatDocument:", err);
  }
}

async function formatHtmlBlocksInMarkdown(src) {
  const lines = src.split("\n");
  const out = [];
  let i = 0;
  let inFence = false;
  let fenceChar = "";

  while (i < lines.length) {
    const line = lines[i];

    // Track fenced code blocks so we ignore HTML-looking lines inside them
    const fenceMatch = line.match(/^(`{3,}|~{3,})/);
    if (fenceMatch) {
      if (!inFence) { inFence = true; fenceChar = fenceMatch[1][0]; }
      else if (fenceMatch[1][0] === fenceChar) { inFence = false; }
      out.push(line); i++; continue;
    }
    if (inFence) { out.push(line); i++; continue; }

    // CommonMark type-6 HTML block: starts with a block-level tag at column 0–3
    if (/^[ ]{0,3}<[A-Za-z]/.test(line)) {
      const block = [];
      while (i < lines.length && lines[i].trim() !== "") {
        block.push(lines[i]);
        i++;
      }
      try {
        const formatted = await prettier.format(block.join("\n"), {
          parser: "html",
          plugins: [window.prettierPlugins.html],
          htmlWhitespaceSensitivity: "ignore",
          printWidth: 10000,
          singleAttributePerLine: true,
        });
        out.push(formatted.trimEnd());
      } catch {
        out.push(block.join("\n"));
      }
    } else {
      out.push(line); i++;
    }
  }
  return out.join("\n");
}

// Status-bar click handlers (delegated through els.app's existing click listener).
// Note: word-count click delegates to `showDocStats` (main's richer popup with
// Flesch reading ease, unique word count, etc.). Writing-stats mode lives only
// in the schedule-lint integration; the popup ignores it for now.
function handleStatusClick(target) {
  const a = activeFile();
  switch (target) {
    case "eol": {
      if (!a) return;
      a.eol = a.eol === "crlf" ? "lf" : "crlf";
      a.dirty = true;
      renderStatus(); renderTabs();
      return;
    }
    case "tasks": {
      moveCompletedTasksToBottom();
      return;
    }
    case "bom": {
      if (!a) return;
      a.bom = !a.bom;
      a.dirty = true;
      renderStatus(); renderTabs();
      return;
    }
    case "save-failed": {
      if (a && a._saveState === "failed") showSaveErrorDialog(a, a._saveError || "Save failed");
      return;
    }
    case "llm": {
      toggleSettings(true);
      return;
    }
    case "path": {
      if (a && a.path && invoke) {
        invoke("reveal_in_os", { path: a.path }).catch(()=>{});
      }
      return;
    }
    case "theme":
      togglePalette(true);
      els.paletteInput && (els.paletteInput.value = "theme");
      els.paletteInput && els.paletteInput.dispatchEvent(new Event("input"));
      return;
    case "words":
      showDocStats();
      return;
    case "heading":
    case "pos":
    case "sel":
      return;
  }
}

// Focus trap for slide-in panels (WCAG 2.1.2, 4.1.2).
// Keeps Tab / Shift+Tab cycling within `panel` while it is open.
// Returns a cleanup function that removes the listener.
function _trapFocus(panel) {
  const sel = 'a[href],button:not([disabled]),input,select,textarea,[tabindex]:not([tabindex="-1"])';
  const getFocusable = () => [...panel.querySelectorAll(sel)].filter(el => !el.closest("[hidden]") && el.offsetParent !== null);
  const handler = (e) => {
    if (e.key !== "Tab") return;
    const focusable = getFocusable();
    if (!focusable.length) return;
    const first = focusable[0], last = focusable[focusable.length - 1];
    if (e.shiftKey) { if (document.activeElement === first) { e.preventDefault(); last.focus(); } }
    else            { if (document.activeElement === last)  { e.preventDefault(); first.focus(); } }
  };
  panel.addEventListener("keydown", handler);
  return () => panel.removeEventListener("keydown", handler);
}

// Opener helper: move focus into panel, set aria-hidden, return opener element for restore.
function _openPanel(panel, openerEl) {
  panel.removeAttribute("aria-hidden");
  // Focus first focusable element inside the panel
  const sel = 'button:not([disabled]),input,select,textarea,[tabindex]:not([tabindex="-1"])';
  const first = panel.querySelector(sel);
  if (first) first.focus();
  return openerEl;
}

// Closer helper: restore aria-hidden and return focus to opener.
function _closePanel(panel, openerEl) {
  panel.setAttribute("aria-hidden", "true");
  if (openerEl && document.contains(openerEl)) openerEl.focus();
}

let _settingsTrapCleanup = null;
let _settingsOpener = null;

function renderSettings() {
  els.settingsPanel.classList.toggle("open", state.settingsOpen);
  els.settingsOverlay.classList.toggle("open", state.settingsOpen);
  if (!state.settingsOpen) return;

  const t = state.settings;
  const bodyFonts = [...FONT_CHOICES.body, ...t.customFonts];
  const headFonts = [...FONT_CHOICES.heading, ...t.customFonts];
  const accentVal = t.customAccent || "#047857";

  // Curated overrideable tokens for the custom-theme builder.
  const themeKeys = [
    ["--t-app-bg",       "App background"],
    ["--t-canvas",       "Canvas"],
    ["--t-sidebar-bg",   "Sidebar"],
    ["--t-fg-1",         "Primary text"],
    ["--t-fg-2",         "Muted text"],
    ["--t-hairline",     "Border / hairline"],
  ];

  els.settingsBody.innerHTML = `
    <div class="settings-search">
      <label for="settings-search-input" class="visually-hidden">Search settings</label>
      ${icon("search", 13)}
      <input id="settings-search-input" type="text" placeholder="Search settings…" autocomplete="off" spellcheck="false" value="${esc(state.__settingsQuery || "")}"/>
      ${state.__settingsQuery ? `<button class="icon-btn" id="settings-search-clear" title="Clear" aria-label="Clear search">${icon("x", 12)}</button>` : ""}
    </div>
    <details class="tweak-section" open>
      <summary class="tweak-section-title">Appearance</summary>
      ${row("Theme", TOOLTIPS.theme, `
        <select class="tweak-select" data-tk="theme" title="${esc(TOOLTIPS.theme)}">
          ${THEMES.map(x => `<option value="${x.id}"${x.id === t.theme ? " selected" : ""}>${x.label} — ${x.mood}</option>`).join("")}
        </select>
      `)}
      ${row("Accent (preset)", TOOLTIPS.accent, `
        <div class="accent-picker">
          ${ACCENTS.map(a => `
            <button class="accent-swatch${(a.id === t.accent && !t.customAccent) ? " active" : ""}" data-accent="${a.id}" title="${a.id}">
              ${a.swatch.map(c => `<span style="background:${c}"></span>`).join("")}
            </button>
          `).join("")}
        </div>
      `)}
      ${row(`Custom accent ${t.customAccent ? `<span class="val">${t.customAccent}</span>` : ""}`, TOOLTIPS.customAccent, `
        <div class="color-row">
          <input type="color" class="color-input" data-tk="customAccent" value="${accentVal}" title="${esc(TOOLTIPS.customAccent)}"/>
          <input type="text" class="tweak-input mono-input" data-tk="customAccent" value="${t.customAccent}" placeholder="#RRGGBB or blank to use preset" title="${esc(TOOLTIPS.customAccent)}"/>
          ${t.customAccent ? `<button class="icon-btn" data-clear-accent title="Clear custom accent">${icon("x")}</button>` : ""}
        </div>
      `)}
    </details>

    <details class="tweak-section">
      <summary class="tweak-section-title">Theme preview</summary>
      <div class="hint">Live sample of every surface affected by the active theme + accent. Anything that looks wrong here will look wrong in real documents.</div>
      <div class="theme-preview md reader-inner">
        <h2>Heading 2 — section</h2>
        <h3>Heading 3</h3>
        <p>Body text with an <a href="#">accent-coloured link</a>, <strong>bold</strong> emphasis, <em>italic</em>, and <code>inline code</code>. Selection look: <mark class="theme-preview-sel">selected text</mark>; search highlight: <mark class="theme-preview-find">match</mark>.</p>
        <blockquote>Blockquote with a left rule and muted body colour.</blockquote>
        <pre><span class="lang-label">js</span><button class="code-copy" tabindex="-1">⧉</button><code class="hljs language-js">function <span class="hljs-title">demo</span>() {
  return <span class="hljs-string">"hello"</span>;
}</code></pre>
        <table><thead><tr><th>Col A</th><th>Col B</th></tr></thead>
          <tbody><tr><td>cell</td><td>cell</td></tr><tr><td>cell</td><td>cell</td></tr></tbody></table>
        <ul class="contains-task-list">
          <li class="task-list-item"><input type="checkbox" disabled/> incomplete</li>
          <li class="task-list-item"><input type="checkbox" checked disabled/> complete</li>
        </ul>
        <div class="callout callout-note" style="--callout-hue:210">
          <div class="callout-header">ℹ️ NOTE</div>
          <div class="callout-body"><p>Callouts carry their hue through the active theme.</p></div>
        </div>
      </div>
    </details>

    <details class="tweak-section">
      <summary class="tweak-section-title">Saved themes</summary>
      <div class="hint">Save the current theme + accent combination under a name so you can recall it instantly.</div>
      ${(t.savedThemes || []).length > 0 ? `
        <div class="saved-theme-list">
          ${(t.savedThemes || []).map(st => `
            <div class="saved-theme-row">
              <span class="saved-theme-name">${escapeHtml(st.name)}</span>
              <button class="icon-btn" data-load-theme="${st.id}" title="Apply this theme">${icon("eye", 12)}</button>
              <button class="icon-btn" data-del-theme="${st.id}" title="Delete">${icon("trash", 12)}</button>
            </div>
          `).join("")}
        </div>
      ` : `<div class="cmd-empty">No saved themes yet.</div>`}
      <button class="ghost-btn" id="btn-save-theme">${icon("bookmark", 12)} Save current as…</button>
    </details>

    <details class="tweak-section">
      <summary class="tweak-section-title">Custom theme</summary>
      <div class="hint">Override individual colours. Any value left blank inherits from <em>${THEMES.find(x => x.id === t.theme)?.label || "the chosen theme"}</em>.</div>
      <div class="theme-grid">
        ${themeKeys.map(([k, label]) => {
          const cur = t.customTheme[k] || "";
          const fallback = currentTokenValue(k);
          return `
            <div class="theme-row" title="${esc(label)}">
              <input type="color" class="color-input small" data-tk-token="${k}" value="${cur || fallback || "#000000"}"/>
              <div class="theme-row-label">
                <div class="theme-row-name">${label}</div>
                <input type="text" class="tweak-input mono-input" data-tk-token="${k}" value="${cur}" placeholder="${fallback || "auto"}"/>
              </div>
              ${cur ? `<button class="icon-btn" data-clear-token="${k}" title="Reset">${icon("x")}</button>` : ""}
            </div>
          `;
        }).join("")}
        ${Object.keys(t.customTheme).length ? `<button class="ghost-btn" id="reset-theme">Reset all overrides</button>` : ""}
      </div>
    </details>

    <details class="tweak-section">
      <summary class="tweak-section-title">Typography</summary>
      ${row("Body font", TOOLTIPS.bodyFont, `
        <select class="tweak-select" data-tk="bodyFont" title="${esc(TOOLTIPS.bodyFont)}">
          ${bodyFonts.map(f => `<option value="${f.id}"${f.id === t.bodyFont ? " selected" : ""}>${f.label}</option>`).join("")}
        </select>
      `)}
      ${row("Heading font", TOOLTIPS.headingFont, `
        <select class="tweak-select" data-tk="headingFont" title="${esc(TOOLTIPS.headingFont)}">
          ${headFonts.map(f => `<option value="${f.id}"${f.id === t.headingFont ? " selected" : ""}>${f.label}</option>`).join("")}
        </select>
      `)}
      ${row("Custom fonts", "Upload your own .ttf, .otf, .woff or .woff2 file.", `
        <div class="font-list">
          ${t.customFonts.map(f => `
            <div class="font-chip">
              <span style="font-family: '${f.family}', sans-serif">${escapeHtml(f.family)}</span>
              <button class="icon-btn" data-rm-font="${f.id}" title="Remove ${escapeHtml(f.label)}">${icon("x", 12)}</button>
            </div>
          `).join("")}
          <label class="ghost-btn">
            ${icon("plus", 12)} Add font
            <input type="file" id="font-file" accept=".ttf,.otf,.woff,.woff2" style="display:none"/>
          </label>
        </div>
      `)}
      ${row(`Body size <span class="val">${t.bodySize}px</span>`, TOOLTIPS.bodySize, `
        <input class="tweak-slider" type="range" min="13" max="22" step="1" value="${t.bodySize}" data-tk="bodySize" title="${esc(TOOLTIPS.bodySize)}"/>
      `)}
      ${row(`Line height <span class="val">${t.lineHeight.toFixed(2)}</span>`, TOOLTIPS.lineHeight, `
        <input class="tweak-slider" type="range" min="1.3" max="2" step="0.05" value="${t.lineHeight}" data-tk="lineHeight" title="${esc(TOOLTIPS.lineHeight)}"/>
      `)}
      ${row(`Editor size <span class="val">${t.editorSize ? t.editorSize + "px" : "follow body"}</span>`, "Override the editor font size (0 = inherit from body size).", `
        <input class="tweak-slider" type="range" min="0" max="24" step="1" value="${t.editorSize}" data-tk="editorSize" title="0 = follow body size"/>
      `)}
      ${row(`Preview size <span class="val">${t.previewSize ? t.previewSize + "px" : "follow body"}</span>`, "Override the reader font size (0 = inherit from body size).", `
        <input class="tweak-slider" type="range" min="0" max="24" step="1" value="${t.previewSize}" data-tk="previewSize" title="0 = follow body size"/>
      `)}
      ${row(`Code size <span class="val">${t.codeSize ? t.codeSize + "px" : "default"}</span>`, "Font size for inline + fenced code (0 = the CSS default of 0.92em).", `
        <input class="tweak-slider" type="range" min="0" max="22" step="1" value="${t.codeSize}" data-tk="codeSize" title="0 = default"/>
      `)}
      ${row(`Editor line height <span class="val">${+t.editorLineHeight > 0 ? (+t.editorLineHeight).toFixed(2) : "follow body"}</span>`, "Override the editor textarea line height (0 = inherit from body line height).", `
        <input class="tweak-slider" type="range" min="0" max="2.2" step="0.05" value="${t.editorLineHeight}" data-tk="editorLineHeight" title="0 = follow body line height"/>
      `)}
      ${toggleRow("Code ligatures", "codeLigatures", t.codeLigatures, "Enable contextual ligatures (=>, ->, ==, !==) in code and the editor textarea — requires a code font that ships them.")}
    </details>

    <details class="tweak-section" open>
      <summary class="tweak-section-title">Layout</summary>
      ${row(`Content width <span class="val">${t.contentWidth}px</span>`, TOOLTIPS.contentWidth, `
        <input class="tweak-slider" type="range" min="520" max="1200" step="10" value="${t.contentWidth}" data-tk="contentWidth" title="${esc(TOOLTIPS.contentWidth)}"/>
      `)}
      ${row("Density", TOOLTIPS.density, `
        <div class="tweak-radio" data-tk="density" title="${esc(TOOLTIPS.density)}">
          ${["compact","cozy","spacious"].map(d => `<button data-val="${d}" class="${d === t.density ? "active" : ""}">${d[0].toUpperCase()+d.slice(1)}</button>`).join("")}
        </div>
      `)}
      ${toggleRow("Sidebar",  "showSidebar", t.showSidebar, TOOLTIPS.showSidebar)}
      ${toggleRow("Outline",  "showOutline", t.showOutline, TOOLTIPS.showOutline)}
      ${toggleRow("Show chrome", "showChrome", t.showChrome, TOOLTIPS.showChrome)}
      ${toggleRow("Line numbers (editor)", "showGutter", t.showGutter, TOOLTIPS.showGutter)}
    </details>

    <details class="tweak-section" open>
      <summary class="tweak-section-title">Behaviour</summary>
      ${toggleRow("Auto-save",       "autoSave",    t.autoSave,   TOOLTIPS.autoSave)}
      ${toggleRow("Typewriter mode", "typewriter",  t.typewriter, TOOLTIPS.typewriter)}
      ${toggleRow("Focus mode", "focusMode", t.focusMode, TOOLTIPS.focusMode)}
      ${toggleRow("Auto-pair delimiters", "autopair", t.autopair, TOOLTIPS.autopair)}
      ${toggleRow("Smart punctuation", "smartPunctuation", t.smartPunctuation, TOOLTIPS.smartPunctuation)}
      ${toggleRow("Browser spell check", "spellcheck", t.spellcheck, TOOLTIPS.spellcheck)}
      ${row("Custom dictionary", "Words to add to the spell-check dictionary, one per line. Requires spell check to be enabled.", `
        <textarea class="tweak-input spell-words-input" data-tk="spellcheckWords" rows="4" placeholder="word&#10;another-word">${escapeHtml(t.spellcheckWords || "")}</textarea>
      `)}
      ${toggleRow("Word wrap", "wordWrap", t.wordWrap !== false, TOOLTIPS.wordWrap)}
      ${toggleRow("Vim mode", "vimMode", t.vimMode, "Modal editing: Normal, Insert, and Visual modes with standard vim keybindings.")}
      ${toggleRow("Scroll sync (split)", "scrollSync", t.scrollSync, TOOLTIPS.scrollSync)}
      ${toggleRow("Sortable tables (preview)", "sortableTables", t.sortableTables !== false, TOOLTIPS.sortableTables)}
      ${toggleRow("Inline mermaid preview (edit mode)", "inlineMermaidPreview", t.inlineMermaidPreview !== false, TOOLTIPS.inlineMermaidPreview)}
      ${toggleRow("Drag-to-reorder preview blocks", "blockReorder", t.blockReorder !== false, TOOLTIPS.blockReorder)}
      ${row(`Auto-save delay <span class="val">${t.autoSaveDelay}ms</span>`, "Wait this long after the last keystroke before saving.", `
        <input class="tweak-slider" type="range" min="500" max="5000" step="100" value="${t.autoSaveDelay}" data-tk="autoSaveDelay"/>
      `)}
      ${toggleRow("Deep undo", "deepUndo", t.deepUndo !== false, TOOLTIPS.deepUndo)}
      ${row(`Deep undo history <span class="val">${t.deepUndoCap || 200}</span>`, TOOLTIPS.deepUndoCap, `
        <input class="tweak-slider" type="range" min="50" max="1000" step="10" value="${t.deepUndoCap || 200}" data-tk="deepUndoCap"/>
      `)}
      ${row("Word goal", TOOLTIPS.wordGoal, `
        <input class="tweak-input word-goal-input" type="number" min="0" max="1000000" step="100"
          value="${t.wordGoal || 0}" placeholder="0 = off" data-tk="wordGoal"/>
      `)}
    </details>

    <details class="tweak-section">
      <summary class="tweak-section-title">Snapshots</summary>
      <div class="hint">Auto-snapshots quietly capture the buffer on a timer so you can roll back to any point in your session. Open the timeline from the palette (<code>Snapshots: timeline</code>).</div>
      ${toggleRow("Auto-snapshots", "autoSnapshot", t.autoSnapshot !== false, TOOLTIPS.autoSnapshot)}
      ${row(`Interval <span class="val">${Math.max(1, Math.min(60, t.autoSnapshotInterval || 5))} min</span>`, TOOLTIPS.autoSnapshotInterval, `
        <input class="tweak-slider" type="range" min="1" max="60" step="1" value="${Math.max(1, Math.min(60, t.autoSnapshotInterval || 5))}" data-tk="autoSnapshotInterval"/>
      `)}
      ${row(`Keep up to <span class="val">${Math.max(1, Math.min(200, t.autoSnapshotCap || 50))}</span>`, TOOLTIPS.autoSnapshotCap, `
        <input class="tweak-slider" type="range" min="1" max="200" step="1" value="${Math.max(1, Math.min(200, t.autoSnapshotCap || 50))}" data-tk="autoSnapshotCap"/>
      `)}
      <div class="tweak-row" style="justify-content:flex-end">
        <button class="ghost-btn" id="btn-snap-timeline">${icon("clock", 12)} Open timeline</button>
      </div>
    </details>

    <details class="tweak-section">
      <summary class="tweak-section-title">Prose checker</summary>
      <div class="hint">Spelling and rule-based style checks. Pure-local, no AI involved. Right-click (or <kbd>Alt</kbd>+<kbd>Enter</kbd>) on an underlined word for suggestions and to add it to the document's terminology list.</div>
      ${toggleRow("Enable prose checker", "proseEnabled", t.proseEnabled, "Master switch. Turning this off hides all spell-check and style underlines.")}
      ${toggleProseRule("Spelling", "spell", t.proseChecks?.spell !== false, "Custom spell checker (en-GB, nspell). Separate from the browser spell-check above — both can run independently. Words in the document's terminology bypass this check.")}
      ${toggleProseRule("Repeated words", "repeated", t.proseChecks?.repeated !== false, "Catches \"the the\" and similar.")}
      ${toggleProseRule("Indefinite articles", "article", t.proseChecks?.article !== false, "\"a apple\" / \"an cat\". Heuristic; mostly right.")}
      ${toggleProseRule("Banned words", "banned", t.proseChecks?.banned !== false, "Flag words listed under <code>terminology-banned</code> in the document frontmatter.")}
      ${toggleProseRule("Whitespace", "whitespace", t.proseChecks?.whitespace !== false, "Multiple consecutive spaces.")}
    </details>

    <details class="tweak-section">
      <summary class="tweak-section-title">Math</summary>
      <div class="hint">Display-math blocks (<code>$$ … $$</code>) get sequential numbers. Use <code>\label{name}</code> inside a block, then <code>\ref{name}</code> (yields <em>1</em>) or <code>\eqref{name}</code> (yields <em>(1)</em>) anywhere in inline math. Add <code>\nonumber</code> or <code>\notag</code> to skip a block.</div>
      ${toggleRow("Equation numbering", "equationNumbering", t.equationNumbering !== false, TOOLTIPS.equationNumbering)}
    </details>

    <details class="tweak-section">
      <summary class="tweak-section-title">Citations</summary>
      <div class="hint">Render <code>@key</code> references from <code>.bib</code> files indexed in the open folder. Unknown keys are left untouched. A References section is appended to the preview when there is at least one resolved citation.</div>
      ${row("Citation style", TOOLTIPS.citationStyle, `
        <select class="tweak-select" data-tk="citationStyle" title="${esc(TOOLTIPS.citationStyle)}">
          <option value="numbered"${(t.citationStyle || "numbered") === "numbered" ? " selected" : ""}>Numbered — [1], [2]</option>
          <option value="author-year"${t.citationStyle === "author-year" ? " selected" : ""}>Author-year — (Smith 2024)</option>
          <option value="none"${t.citationStyle === "none" ? " selected" : ""}>None — leave @key as-is</option>
        </select>
      `)}
    </details>

    <details class="tweak-section">
      <summary class="tweak-section-title">Review</summary>
      <div class="hint">CriticMarkup tracks insertions, deletions, substitutions and comments in plain text. Interoperable with nvUltra, MultiMarkdown, Obsidian.</div>
      ${row("Reviewer name", TOOLTIPS.reviewerName, `
        <input class="tweak-input" type="text" data-tk="reviewerName"
          value="${esc(t.reviewerName || "")}" placeholder="e.g. Alice"
          title="${esc(TOOLTIPS.reviewerName)}"/>
      `)}
      ${toggleRow("Default to markup view", "criticAutoMarkup", t.criticAutoMarkup, TOOLTIPS.criticAutoMarkup)}
      ${toggleRow("Show annotations panel", "showAnnotations", t.showAnnotations, TOOLTIPS.showAnnotations)}
    </details>

    <details class="tweak-section">
      <summary class="tweak-section-title">Export</summary>
      <div class="hint">Custom CSS injected when you Print / Export PDF (Ctrl+P) or Export HTML. Independent of the editor theme. If you only want rules during print, wrap them in <code>@media print { … }</code>.</div>
      ${row("Inline CSS", TOOLTIPS.exportCss, `
        <textarea class="tweak-input" data-tk="exportCss" rows="6"
          placeholder="@media print {&#10;  body { font-family: 'Times New Roman', serif; }&#10;  h1 { page-break-before: always; }&#10;}"
          title="${esc(TOOLTIPS.exportCss)}">${escapeHtml(t.exportCss || "")}</textarea>
      `)}
      ${row("CSS file", TOOLTIPS.exportCssPath, `
        <div class="export-css-path-row" style="display:flex;gap:6px;align-items:center;width:100%">
          <input class="tweak-input mono-input" type="text" data-tk="exportCssPath"
            value="${esc(t.exportCssPath || "")}" placeholder="(empty — use inline CSS above)"
            title="${esc(TOOLTIPS.exportCssPath)}" style="flex:1"/>
          <button class="ghost-btn" id="btn-pick-export-css" title="Pick a .css file">${icon("folder-open", 12)} Browse…</button>
          <button class="ghost-btn" id="btn-clear-export-css" title="Clear the file path">${icon("x", 12)}</button>
        </div>
      `)}
      ${row("Pandoc", "Pandoc enables PDF / DOCX / ODT export from the palette. Install it from https://pandoc.org and restart simple-mark.", `
        <span class="tweak-input" style="display:inline-flex;align-items:center;min-height:0;padding:4px 8px;opacity:${state.pandocVersion ? 1 : 0.6}">
          ${state.pandocVersion ? escapeHtml(state.pandocVersion) : "not detected"}
        </span>
      `)}
    </details>

    <details class="tweak-section">
      <summary class="tweak-section-title">AI</summary>
      <div class="hint">AI features (local + remote models, providers) have their own dedicated panel — click <button class="link-btn" id="open-llm-from-settings">Open AI settings</button> or use the ${icon("sparkles", 12)} button in the toolbar.</div>
    </details>

    <details class="tweak-section">
      <summary class="tweak-section-title">Snippets</summary>
      <div class="hint">Type a trigger word then <kbd>Space</kbd> to expand it. Placeholders: <code>\${date}</code>, <code>\${time}</code>, <code>\${file.name}</code>, <code>\${selection}</code>.</div>
      ${renderSnippetsList()}
    </details>

    <details class="tweak-section">
      <summary class="tweak-section-title">Custom commands</summary>
      <div class="hint">Press <kbd>Ctrl</kbd>+<kbd>P</kbd> to open the palette. Add your own commands here — placeholders <code>\${date}</code>, <code>\${time}</code>, <code>\${file.name}</code>, <code>\${file.path}</code>, <code>\${selection}</code> are substituted at run time.</div>
      ${renderCommandsList()}
      ${renderCommandEditor()}
    </details>

    <details class="tweak-section">
      <summary class="tweak-section-title">Keyboard</summary>
      <div class="hint">Rebind any shortcut. Click <strong>Record</strong>, then press the new combo. <kbd>Esc</kbd> cancels, <kbd>Backspace</kbd> clears the override.</div>
      ${renderShortcutsList()}
    </details>

    <details class="tweak-section">
      <summary class="tweak-section-title">Settings</summary>
      <div class="settings-actions">
        <button class="ghost-btn" id="btn-export-settings" title="Save your settings as a JSON file">${icon("save", 12)} Export…</button>
        <button class="ghost-btn" id="btn-import-settings" title="Load settings from a JSON file">${icon("folder-open", 12)} Import…</button>
        <button class="ghost-btn" id="btn-reset-settings" title="Reset all customisation to defaults">${icon("x", 12)} Reset all</button>
      </div>
    </details>

    <details class="tweak-section">
      <summary class="tweak-section-title">Support simple-mark</summary>
      <div class="hint">simple-mark is free and open source. If it saves you time, a coffee or a sponsor goes a long way.</div>
      <div class="support-links">
        <button class="support-btn kofi-btn" data-open-url="https://ko-fi.com/TODO" title="Buy me a coffee on Ko-fi">
          ${icon("coffee", 13)} Buy me a coffee
        </button>
        <button class="support-btn github-btn" data-open-url="https://github.com/sponsors/TODO" title="Sponsor on GitHub">
          ${icon("heart", 13)} GitHub Sponsors
        </button>
      </div>
    </details>
  `;
  applySettingsFilter();
  wireSettingsSearchInput();
}

function wireSettingsSearchInput() {
  const inp = document.getElementById("settings-search-input");
  if (!inp) return;
  inp.addEventListener("input", () => {
    state.__settingsQuery = inp.value;
    applySettingsFilter();
    // Toggle the clear button visibility without re-rendering the whole panel.
    const wrap = inp.parentElement;
    let clr = document.getElementById("settings-search-clear");
    if (inp.value && !clr) {
      clr = document.createElement("button");
      clr.id = "settings-search-clear";
      clr.className = "icon-btn";
      clr.title = "Clear";
      clr.innerHTML = icon("x", 12);
      wrap.appendChild(clr);
      clr.addEventListener("click", () => {
        inp.value = ""; state.__settingsQuery = "";
        applySettingsFilter(); clr.remove();
        inp.focus();
      });
    } else if (!inp.value && clr) {
      clr.remove();
    }
  });
  const clr0 = document.getElementById("settings-search-clear");
  if (clr0) clr0.addEventListener("click", () => {
    inp.value = ""; state.__settingsQuery = "";
    applySettingsFilter(); clr0.remove();
    inp.focus();
  });
}

function applySettingsFilter() {
  const q = (state.__settingsQuery || "").trim().toLowerCase();
  const body = els.settingsBody;
  if (!body) return;
  if (!q) {
    body.querySelectorAll(".tweak-row, .tweak-section, .tweak-section-title").forEach(el => {
      el.style.display = "";
    });
    return;
  }
  // Filter row-level matches inside each section, then hide sections with no hits.
  body.querySelectorAll(".tweak-section").forEach(section => {
    const titleEl = section.querySelector(".tweak-section-title");
    const title = titleEl ? titleEl.textContent.toLowerCase() : "";
    const titleMatch = title.includes(q);
    let anyVisible = titleMatch;
    section.querySelectorAll(".tweak-row").forEach(row => {
      const text = row.textContent.toLowerCase();
      const match = titleMatch || text.includes(q);
      row.style.display = match ? "" : "none";
      if (match) anyVisible = true;
    });
    section.style.display = anyVisible ? "" : "none";
    if (anyVisible && section.open === false) section.open = true;
  });
}

// ---------- Custom commands UI ----------
// `state._cmdEdit` holds the in-progress command being added/edited:
//   null    = nothing
//   "new"   = adding a new one
//   <id>    = editing an existing one
function renderSnippetsList() {
  const snips = state.settings.snippets || [];
  const rows = snips.map((s, i) => `
    <div class="cmd-row">
      <div class="cmd-row-main">
        <div class="cmd-row-label">${escapeHtml(s.trigger)}</div>
        <div class="cmd-row-meta">${escapeHtml((s.body || "").slice(0, 60))}</div>
      </div>
      <button class="icon-btn" data-snip-del="${i}" title="Delete">${icon("trash", 12)}</button>
    </div>
  `).join("");
  return `
    ${snips.length ? `<div class="cmd-list">${rows}</div>` : `<div class="cmd-empty">No snippets yet.</div>`}
    <div class="tweak-row" style="gap:6px;margin-top:6px">
      <input type="text" class="tweak-input" id="snip-trigger" placeholder="trigger" style="width:90px" title="Trigger word (no spaces)"/>
      <input type="text" class="tweak-input" id="snip-body" placeholder="expansion text" title="Expanded text"/>
      <button class="ghost-btn" id="btn-snip-add">${icon("plus", 12)} Add</button>
    </div>
  `;
}

function renderCommandsList() {
  const cmds = state.settings.commands || [];
  if (!cmds.length) {
    return `<div class="cmd-empty">No custom commands yet.</div>`;
  }
  return `
    <div class="cmd-list">
      ${cmds.map(c => `
        <div class="cmd-row">
          <div class="cmd-row-main">
            <div class="cmd-row-label">${escapeHtml(c.label || "(unnamed)")}</div>
            <div class="cmd-row-meta">${escapeHtml(c.kind === "wrap" ? `wrap “${c.prefix || ""}…${c.suffix || ""}”` : (c.text || "").slice(0, 60))}</div>
          </div>
          <button class="icon-btn" data-cmd-edit="${c.id}" title="Edit">${icon("edit", 12)}</button>
          <button class="icon-btn" data-cmd-del="${c.id}" title="Delete">${icon("trash", 12)}</button>
        </div>
      `).join("")}
    </div>
  `;
}

function renderCommandEditor() {
  const editing = state._cmdEdit;
  if (!editing) {
    return `<button class="ghost-btn" id="btn-cmd-add">${icon("plus", 12)} Add command</button>`;
  }
  const cur =
    editing === "new"
      ? { id: "", label: "", keywords: "", kind: "snippet", text: "", prefix: "", suffix: "" }
      : (state.settings.commands || []).find(c => c.id === editing) || { kind: "snippet" };
  const kind = cur.kind === "wrap" ? "wrap" : "snippet";
  return `
    <div class="cmd-editor" data-kind="${kind}">
      <div class="tweak-row">
        <label class="tweak-label" for="cmd-label">Label</label>
        <input type="text" class="tweak-input" id="cmd-label" value="${escapeHtml(cur.label || "")}" placeholder="e.g. Insert today's date"/>
      </div>
      <div class="tweak-row">
        <label class="tweak-label" for="cmd-keywords">Keywords (optional)</label>
        <input type="text" class="tweak-input" id="cmd-keywords" value="${escapeHtml(cur.keywords || "")}" placeholder="comma or space separated"/>
      </div>
      <div class="tweak-row">
        <div class="tweak-label">Kind</div>
        <div class="tweak-radio" id="cmd-kind">
          <button data-val="snippet" class="${kind === "snippet" ? "active" : ""}">Insert text</button>
          <button data-val="wrap" class="${kind === "wrap" ? "active" : ""}">Wrap selection</button>
        </div>
      </div>
      <div class="cmd-kind-pane" data-kind-pane="snippet">
        <div class="tweak-row">
          <label class="tweak-label" for="cmd-text">Text to insert</label>
          <textarea class="tweak-input cmd-text" id="cmd-text" rows="5" placeholder="Hello \${file.name}, today is \${date}.">${escapeHtml(cur.text || "")}</textarea>
        </div>
      </div>
      <div class="cmd-kind-pane" data-kind-pane="wrap">
        <div class="tweak-row">
          <label class="tweak-label" for="cmd-prefix">Prefix</label>
          <input type="text" class="tweak-input mono-input" id="cmd-prefix" value="${escapeHtml(cur.prefix || "")}" placeholder="e.g. **"/>
        </div>
        <div class="tweak-row">
          <label class="tweak-label" for="cmd-suffix">Suffix</label>
          <input type="text" class="tweak-input mono-input" id="cmd-suffix" value="${escapeHtml(cur.suffix || "")}" placeholder="e.g. **"/>
        </div>
      </div>
      <div class="cmd-editor-actions">
        <button class="ghost-btn" id="btn-cmd-save">${icon("save", 12)} Save</button>
        <button class="ghost-btn" id="btn-cmd-cancel">${icon("x", 12)} Cancel</button>
      </div>
    </div>
  `;
}

function startCommandEdit(id) {
  state._cmdEdit = id;
  renderSettings();
}
function cancelCommandEdit() {
  state._cmdEdit = null;
  renderSettings();
}
function saveCommandEdit() {
  const label = document.getElementById("cmd-label").value.trim();
  const keywords = document.getElementById("cmd-keywords").value.trim();
  const kindBtn = document.querySelector("#cmd-kind button.active");
  const kind = kindBtn ? kindBtn.dataset.val : "snippet";
  if (!label) { alert("Please give the command a label."); return; }
  const payload = { label, keywords, kind };
  if (kind === "wrap") {
    payload.prefix = document.getElementById("cmd-prefix").value;
    payload.suffix = document.getElementById("cmd-suffix").value;
    if (!payload.prefix && !payload.suffix) {
      alert("Wrap commands need at least a prefix or suffix.");
      return;
    }
  } else {
    payload.text = document.getElementById("cmd-text").value;
    if (!payload.text) { alert("Please enter some text to insert."); return; }
  }
  if (state._cmdEdit === "new") {
    payload.id = "u-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 6);
    state.settings.commands = [...(state.settings.commands || []), payload];
  } else {
    payload.id = state._cmdEdit;
    state.settings.commands = (state.settings.commands || []).map(c => c.id === payload.id ? payload : c);
  }
  saveSettings();
  state._cmdEdit = null;
  renderSettings();
}
function deleteCommand(id) {
  if (!confirm("Delete this command?")) return;
  state.settings.commands = (state.settings.commands || []).filter(c => c.id !== id);
  saveSettings();
  renderSettings();
}

// ---------- Keyboard shortcuts UI ----------
// `state._shortcutCapture` is the cmdId currently waiting for a keydown.
function renderShortcutsList() {
  const ids = uniqueShortcutCmdIds();
  const over = state.settings.shortcutOverrides || {};
  const capturing = state._shortcutCapture;
  const rows = ids.map(cid => {
    const label = labelForCmdId(cid);
    const hasOverride = Object.prototype.hasOwnProperty.call(over, cid) && !!over[cid];
    const combo = effectiveComboFor(cid);
    const isCapturing = capturing === cid;
    const collisions = isCapturing ? [] : collisionsFor(combo, cid);
    const warning = collisions.length
      ? `<div class="kbd-row-warn">Also bound to: ${collisions.map(c => escapeHtml(labelForCmdId(c))).join(", ")}</div>`
      : "";
    return `
      <div class="kbd-row${isCapturing ? " capturing" : ""}${hasOverride ? " has-override" : ""}" data-kbd-cmd="${escapeHtml(cid)}">
        <div class="kbd-row-main">
          <div class="kbd-row-label">${escapeHtml(label)}</div>
          <div class="kbd-row-combo">
            ${isCapturing
              ? `<span class="kbd-row-prompt">Press a key combo… (Esc cancel, Backspace clear)</span>`
              : (combo ? `<span class="kbd-row-kbd">${escapeHtml(formatCombo(combo))}</span>` : `<span class="kbd-row-empty">unbound</span>`)}
            ${hasOverride && !isCapturing ? `<span class="kbd-row-tag">override</span>` : ""}
          </div>
          ${warning}
        </div>
        ${isCapturing
          ? `<button class="ghost-btn" data-kbd-cancel="${escapeHtml(cid)}" title="Cancel">${icon("x", 12)}</button>`
          : `<button class="ghost-btn" data-kbd-record="${escapeHtml(cid)}" title="Record a new combo">${icon("edit", 12)} Record</button>`}
        ${hasOverride && !isCapturing
          ? `<button class="icon-btn" data-kbd-reset="${escapeHtml(cid)}" title="Reset to default">${icon("x", 12)}</button>`
          : ""}
      </div>
    `;
  }).join("");
  return `<div class="kbd-list">${rows}</div>`;
}

function startShortcutCapture(cmdId) {
  state._shortcutCapture = cmdId;
  renderSettings();
}

function cancelShortcutCapture() {
  state._shortcutCapture = null;
  renderSettings();
}

function applyShortcutOverride(cmdId, combo) {
  if (!state.settings.shortcutOverrides) state.settings.shortcutOverrides = {};
  state.settings.shortcutOverrides[cmdId] = combo;
  state._shortcutCapture = null;
  saveSettings();
  renderSettings();
}

function clearShortcutOverride(cmdId) {
  const over = state.settings.shortcutOverrides || {};
  if (Object.prototype.hasOwnProperty.call(over, cmdId)) {
    delete over[cmdId];
    state.settings.shortcutOverrides = over;
    saveSettings();
  }
  state._shortcutCapture = null;
  renderSettings();
}

// Capture handler: while a row is in record mode, the next keydown becomes the
// new combo. Esc cancels, Backspace clears the override entirely. Plain
// modifier-only presses are ignored. Runs at capture phase so it preempts the
// global shortcut dispatcher.
window.addEventListener("keydown", (e) => {
  const cid = state._shortcutCapture;
  if (!cid) return;
  // Only intercept while the Settings panel is open and the user isn't typing
  // into a form control (text fields etc.).
  if (!state.settingsOpen) return;
  e.preventDefault();
  e.stopPropagation();
  if (e.key === "Escape") { cancelShortcutCapture(); return; }
  if (e.key === "Backspace") { clearShortcutOverride(cid); return; }
  // Ignore lone modifier keydowns — wait for the actual key.
  if (e.key === "Control" || e.key === "Meta" || e.key === "Alt" || e.key === "Shift") return;
  const combo = shortcutKey(e);
  applyShortcutOverride(cid, combo);
}, true);

let _rowIdSeq = 0;
function row(label, tooltip, body) {
  // Inject a unique id into the first form control so the <label for> can link to it.
  const uid = `tk-ctrl-${++_rowIdSeq}`;
  const linkedBody = body.replace(/(<(?:input|select|textarea)\b(?![^>]*\bid=))/, `$1 id="${uid}"`);
  const forAttr = linkedBody !== body ? ` for="${uid}"` : "";
  return `
    <div class="tweak-row" title="${esc(tooltip || "")}">
      <label class="tweak-label"${forAttr}>${label}</label>
      ${linkedBody}
    </div>
  `;
}
function esc(s) {
  return String(s || "").replace(/"/g, "&quot;");
}

// Entire row is clickable — bigger hit target than the 36px switch.
function toggleRow(label, key, value, tooltip) {
  return `
    <div class="tweak-toggle" data-tk="${key}" data-toggle="1" title="${esc(tooltip || "")}">
      <span class="tweak-toggle-name">${label}</span>
      <span class="tweak-switch${value ? " on" : ""}"></span>
    </div>
  `;
}

function toggleProseRule(label, ruleKey, value, tooltip) {
  return `
    <div class="tweak-toggle prose-rule-toggle" data-prose-rule="${ruleKey}" title="${esc(tooltip || "")}">
      <span class="tweak-toggle-name">${label}</span>
      <span class="tweak-switch${value ? " on" : ""}"></span>
    </div>
  `;
}

function currentTokenValue(varName) {
  const v = getComputedStyle(document.documentElement).getPropertyValue(varName).trim();
  // Color-input wants a literal hex. If the resolved value is rgb()/rgba()/var(), skip.
  if (!v) return "";
  if (/^#[0-9a-fA-F]{3,8}$/.test(v)) {
    if (v.length === 4) return "#" + v[1]+v[1]+v[2]+v[2]+v[3]+v[3];
    return v.slice(0, 7);
  }
  // Try to parse rgb()/rgba()
  const m = v.match(/rgba?\(([^)]+)\)/);
  if (m) {
    const parts = m[1].split(",").map(s => parseFloat(s.trim()));
    if (parts.length >= 3) return rgbToHex(parts[0], parts[1], parts[2]);
  }
  return "";
}

// ---------- Full render orchestrator ----------
function renderAll() {
  applySettings();
  renderTitle();
  renderTabs();
  renderSidebar();
  renderContent();
  renderOutline();
  renderAnnotations();
  renderStatus();
  renderSettings();
}

// ---------- Event wiring ----------
els.app.addEventListener("click", (e) => {
  const target = e.target.closest("[data-mode]");
  if (target) { setMode(target.dataset.mode); return; }

  // tab activation
  const tab = e.target.closest(".tab[data-id]");
  if (tab && !e.target.closest(".tab-close")) {
    setActive(tab.dataset.id);
    return;
  }
  // tab close
  const close = e.target.closest(".tab-close[data-id]");
  if (close) { e.stopPropagation(); closeTab(close.dataset.id); return; }

  // sidebar file row
  const sbRow = e.target.closest("[data-open]");
  if (sbRow) { setActive(sbRow.dataset.open); return; }

  // sidebar recent file row
  const rec = e.target.closest("[data-recent]");
  if (rec) { openRecent(rec.dataset.recent); return; }

  // outline fold toggle
  const fold = e.target.closest("[data-fold]");
  if (fold) {
    const fid = fold.dataset.fold;
    if (_outlineCollapsed.has(fid)) _outlineCollapsed.delete(fid);
    else _outlineCollapsed.add(fid);
    renderOutline();
    return;
  }

  // outline jump
  const jump = e.target.closest("[data-jump]");
  if (jump) { jumpToHeading(jump.dataset.jump); return; }

  // outline backlink — switch to that file
  const bl = e.target.closest("[data-switch-id]");
  if (bl) { setActive(bl.dataset.switchId); return; }

  // lint indicator in statusbar
  if (e.target.closest("#lint-indicator")) { toggleLintPanel(); return; }

  // generic status-bar items (word count, eol, bom, theme, path, tasks, heading, …)
  const stat = e.target.closest("[data-status]");
  if (stat && els.statusbar.contains(stat)) { handleStatusClick(stat.dataset.status); return; }
});

els.app.addEventListener("contextmenu", (e) => {
  const tab = e.target.closest(".tab[data-id]");
  if (tab) {
    e.preventDefault();
    const id = tab.dataset.id;
    const f = state.files.find(x => x.id === id);
    if (!f) return;
    showTabMenu(id, f.pinned, e.clientX, e.clientY);
    return;
  }
  // File-tree right-click: file row, folder row, or empty tree → context menu.
  const tree = e.target.closest("[data-open-path], [data-toggle-folder], .sb-tree, .sb-folder-name");
  if (tree && els.sidebar.contains(tree)) {
    const fileRow = e.target.closest("[data-open-path]");
    const folderRow = e.target.closest("[data-toggle-folder]");
    if (fileRow || folderRow) {
      e.preventDefault();
      const path = (fileRow && fileRow.dataset.openPath) || (folderRow && folderRow.dataset.toggleFolder);
      showFileTreeMenu(path, !!folderRow, e.clientX, e.clientY);
    }
  }
});

// Wheel over the tab strip → horizontal scroll (otherwise overflowing tabs
// are awkward to navigate without a trackpad).
els.tabs.addEventListener("wheel", (e) => {
  // Only intercept primarily-vertical scrolls (mouse wheel). Trackpad
  // horizontal gestures already deliver deltaX.
  if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
    els.tabs.scrollLeft += e.deltaY;
    e.preventDefault();
  }
}, { passive: false });

// After every tab render, scroll the active tab into view.
function scrollActiveTabIntoView() {
  const active = els.tabs.querySelector(".tab.active");
  if (!active) return;
  const tabsRect = els.tabs.getBoundingClientRect();
  const activeRect = active.getBoundingClientRect();
  if (activeRect.left < tabsRect.left) {
    els.tabs.scrollLeft -= (tabsRect.left - activeRect.left) + 12;
  } else if (activeRect.right > tabsRect.right) {
    els.tabs.scrollLeft += (activeRect.right - tabsRect.right) + 12;
  }
}

// Middle-click on a tab closes it (skips pinned tabs).
els.app.addEventListener("auxclick", (e) => {
  if (e.button !== 1) return;
  const tab = e.target.closest(".tab[data-id]");
  if (!tab) return;
  const f = state.files.find(x => x.id === tab.dataset.id);
  if (!f || f.pinned) return;
  e.preventDefault();
  closeTab(tab.dataset.id);
});

// Tab drag-to-reorder
let _dragTabId = null;
els.app.addEventListener("dragstart", (e) => {
  const tab = e.target.closest(".tab[data-id]");
  if (!tab) return;
  _dragTabId = tab.dataset.id;
  e.dataTransfer.effectAllowed = "move";
  tab.classList.add("dragging");
});
els.app.addEventListener("dragend", (e) => {
  const tab = e.target.closest(".tab[data-id]");
  if (tab) tab.classList.remove("dragging");
  _dragTabId = null;
  document.querySelectorAll(".tab.drag-over").forEach(t => t.classList.remove("drag-over"));
});
els.app.addEventListener("dragover", (e) => {
  const tab = e.target.closest(".tab[data-id]");
  if (!tab || !_dragTabId || tab.dataset.id === _dragTabId) return;
  e.preventDefault();
  e.dataTransfer.dropEffect = "move";
  document.querySelectorAll(".tab.drag-over").forEach(t => t.classList.remove("drag-over"));
  tab.classList.add("drag-over");
});
els.app.addEventListener("drop", (e) => {
  const tab = e.target.closest(".tab[data-id]");
  if (!tab || !_dragTabId || tab.dataset.id === _dragTabId) return;
  e.preventDefault();
  const fromIdx = state.openTabs.indexOf(_dragTabId);
  const toIdx = state.openTabs.indexOf(tab.dataset.id);
  if (fromIdx === -1 || toIdx === -1) return;
  state.openTabs.splice(fromIdx, 1);
  state.openTabs.splice(toIdx, 0, _dragTabId);
  saveSessionThrottled();
  renderTabs();
  document.querySelectorAll(".tab.drag-over").forEach(t => t.classList.remove("drag-over"));
});

// Drag image from sidebar → drop into editor as markdown reference
els.app.addEventListener("dragstart", (e) => {
  const row = e.target.closest("[data-drag-path]");
  if (!row) return;
  e.dataTransfer.setData("text/x-sm-img-path", row.dataset.dragPath);
  e.dataTransfer.setData("text/x-sm-img-name", row.dataset.dragName || row.dataset.dragPath.split(/[\\/]/).pop());
  e.dataTransfer.effectAllowed = "copy";
});

els.content.addEventListener("dragover", (e) => {
  if (!e.dataTransfer.types.includes("text/x-sm-img-path")) return;
  e.preventDefault();
  e.dataTransfer.dropEffect = "copy";
});

els.content.addEventListener("drop", (e) => {
  if (!e.dataTransfer.types.includes("text/x-sm-img-path")) return;
  e.preventDefault();
  const ta = document.getElementById("editor-area");
  if (!ta) return;
  const imgPath = e.dataTransfer.getData("text/x-sm-img-path");
  const imgName = e.dataTransfer.getData("text/x-sm-img-name");
  const a = activeFile();
  let relPath = imgPath;
  if (a && a.path) {
    const sep = a.path.includes("/") ? "/" : "\\";
    const docDir = a.path.substring(0, a.path.lastIndexOf(sep));
    if (imgPath.startsWith(docDir + sep)) {
      relPath = imgPath.slice(docDir.length + 1);
    }
  }
  // Position cursor at drop point if possible, otherwise insert at current cursor
  ta.focus();
  insertAtCursor(`![${imgName.replace(/\.[^.]+$/, "")}](${relPath})`);
});

// Drag-to-reorder top-level preview blocks. Scoped to .block-drag-handle so
// it doesn't interfere with tab or sidebar DnD.
els.app.addEventListener("dragstart", _handleBlockDragStart);
els.app.addEventListener("dragend", _handleBlockDragEnd);
els.app.addEventListener("dragover", _handleBlockDragOver);
els.app.addEventListener("dragleave", _handleBlockDragLeave);
els.app.addEventListener("drop", _handleBlockDrop);

document.getElementById("btn-settings").onclick = () => toggleSettings();
document.getElementById("btn-settings-close").onclick = () => toggleSettings(false);
els.settingsOverlay.onclick = () => toggleSettings(false);
document.getElementById("btn-share").onclick = () => toggleShare();
document.getElementById("btn-share-close").onclick = () => toggleShare(false);
els.shareOverlay.onclick = () => toggleShare(false);
document.getElementById("btn-sidebar").onclick = () => setTweak("showSidebar", !state.settings.showSidebar);
document.getElementById("btn-outline").onclick = () => setTweak("showOutline", !state.settings.showOutline);
document.getElementById("btn-cm-toggle").onclick = () => toggleCriticMode();
document.getElementById("btn-annotations").onclick = () => setTweak("showAnnotations", !state.settings.showAnnotations);
document.getElementById("btn-find").onclick = () => toggleFind();
document.getElementById("btn-find-close").onclick = () => toggleFind(false);
document.getElementById("btn-find-prev").onclick = () => findNext(true);
document.getElementById("btn-find-next").onclick = () => findNext(false);
document.getElementById("btn-find-regex").onclick = () => {
  state.findRegex = !state.findRegex;
  state.settings.__findRegex = state.findRegex;
  saveSettings();
  const r = document.getElementById("btn-find-regex");
  r.classList.toggle("active", state.findRegex);
  r.setAttribute("aria-pressed", String(state.findRegex));
  els.findbar.classList.toggle("regex-mode", state.findRegex);
  highlightFind();
};
document.getElementById("btn-find-case").onclick = () => {
  state.findCase = !state.findCase;
  state.settings.findCase = state.findCase;
  saveSettings();
  const c = document.getElementById("btn-find-case");
  c.classList.toggle("active", state.findCase);
  c.setAttribute("aria-pressed", String(state.findCase));
  highlightFind();
};
document.getElementById("btn-find-whole").onclick = () => {
  state.findWhole = !state.findWhole;
  state.settings.findWhole = state.findWhole;
  saveSettings();
  const w = document.getElementById("btn-find-whole");
  w.classList.toggle("active", state.findWhole);
  w.setAttribute("aria-pressed", String(state.findWhole));
  highlightFind();
};
document.getElementById("btn-replace").onclick = () => replaceOnce();
document.getElementById("btn-replace-all").onclick = () => replaceAll();
// Replace textarea: Enter inserts newline naturally; Ctrl+Enter triggers replace.
els.replaceInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && e.ctrlKey) {
    if (e.shiftKey) replaceAll();
    else replaceOnce();
    e.preventDefault();
  }
});
els.replaceInput.addEventListener("input", () => {
  autoResizeFindTextarea(els.replaceInput);
});
// Find textarea: Enter = next match, Shift+Enter = prev match.
// Ctrl+Enter inserts a literal newline so you can search across lines.
els.findInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    if (e.ctrlKey) {
      // Insert literal newline at cursor position.
      const pos = e.target.selectionStart;
      const val = e.target.value;
      e.target.value = val.slice(0, pos) + "\n" + val.slice(e.target.selectionEnd);
      e.target.setSelectionRange(pos + 1, pos + 1);
      state.findText = e.target.value;
      autoResizeFindTextarea(e.target);
      highlightFind();
    } else {
      findNext(e.shiftKey);
    }
    e.preventDefault();
  }
});
document.getElementById("btn-open").onclick = () => openFileDialog();
document.getElementById("btn-save").onclick = () => saveActive();
document.getElementById("btn-newtab").onclick = () => createBlank();

// ---------- Resizers (sidebar / outline / annotations / split divider) ----------
(function setupResizers() {
  let active = null;            // "sidebar" | "outline" | "annotations" | "split"
  let startX = 0;
  let startWidth = 0;
  let startRatio = 0;
  let splitRect = null;

  const onMove = (e) => {
    if (!active) return;
    const dx = e.clientX - startX;
    if (active === "sidebar") {
      const w = Math.max(180, Math.min(560, startWidth + dx));
      document.documentElement.style.setProperty("--sidebar-width", w + "px");
      state.settings.sidebarWidth = w;
    } else if (active === "outline") {
      const w = Math.max(160, Math.min(560, startWidth - dx));
      document.documentElement.style.setProperty("--outline-width", w + "px");
      state.settings.outlineWidth = w;
    } else if (active === "annotations") {
      const w = Math.max(160, Math.min(420, startWidth - dx));
      document.documentElement.style.setProperty("--annotations-width", w + "px");
      state.settings.annotationsWidth = w;
    } else if (active === "split" && splitRect) {
      const ratio = Math.max(0.15, Math.min(0.85, (e.clientX - splitRect.left) / splitRect.width));
      document.documentElement.style.setProperty("--split-left", ratio.toFixed(4));
      document.documentElement.style.setProperty("--split-right", (1 - ratio).toFixed(4));
      state.settings.splitRatio = ratio;
    }
  };
  const onUp = () => {
    if (!active) return;
    document.body.classList.remove("dragging-resizer");
    els.sidebar.classList.remove("dragging");
    els.outline.classList.remove("dragging");
    document.querySelectorAll(".split.dragging, .split .divider.dragging, .sb-resizer.dragging, .outline-resizer.dragging, .ann-resizer.dragging")
      .forEach(el => el.classList.remove("dragging"));
    els.annotations.classList.remove("dragging");
    active = null; splitRect = null;
    window.removeEventListener("mousemove", onMove);
    window.removeEventListener("mouseup",   onUp);
    saveSettings();
  };

  // Delegate mousedown: targets are inside sidebar/outline (re-rendered) or content (re-rendered for split).
  document.addEventListener("mousedown", (e) => {
    if (e.button !== 0) return;
    const sb = e.target.closest && e.target.closest("#sb-resizer");
    if (sb) {
      active = "sidebar";
      startX = e.clientX;
      startWidth = els.sidebar.getBoundingClientRect().width;
      sb.classList.add("dragging");
      els.sidebar.classList.add("dragging");
      document.body.classList.add("dragging-resizer");
      window.addEventListener("mousemove", onMove);
      window.addEventListener("mouseup",   onUp);
      e.preventDefault();
      return;
    }
    const ob = e.target.closest && e.target.closest("#outline-resizer");
    if (ob) {
      active = "outline";
      startX = e.clientX;
      startWidth = els.outline.getBoundingClientRect().width;
      ob.classList.add("dragging");
      els.outline.classList.add("dragging");
      document.body.classList.add("dragging-resizer");
      window.addEventListener("mousemove", onMove);
      window.addEventListener("mouseup",   onUp);
      e.preventDefault();
      return;
    }
    const ab = e.target.closest && e.target.closest("#ann-resizer");
    if (ab) {
      active = "annotations";
      startX = e.clientX;
      startWidth = els.annotations.getBoundingClientRect().width;
      ab.classList.add("dragging");
      els.annotations.classList.add("dragging");
      document.body.classList.add("dragging-resizer");
      window.addEventListener("mousemove", onMove);
      window.addEventListener("mouseup",   onUp);
      e.preventDefault();
      return;
    }
    const div = e.target.closest && e.target.closest(".split .divider");
    if (div) {
      const split = div.parentElement;
      active = "split";
      splitRect = split.getBoundingClientRect();
      startX = e.clientX;
      startRatio = state.settings.splitRatio || 0.5;
      div.classList.add("dragging");
      split.classList.add("dragging");
      document.body.classList.add("dragging-resizer");
      window.addEventListener("mousemove", onMove);
      window.addEventListener("mouseup",   onUp);
      e.preventDefault();
      return;
    }
  });
})();

// Sidebar buttons attach after render — use delegation
els.sidebar.addEventListener("click", (e) => {
  if (e.target.closest("#sb-newtab")) createBlank();
  if (e.target.closest("#sb-settings")) toggleSettings(true);
  if (e.target.closest("#sb-palette")) togglePalette(true);
  if (e.target.closest("#sb-openfolder")) openFolderDialog();
  if (e.target.closest("#sb-folder-close")) closeFolder();
  if (e.target.closest("#sb-folder-refresh")) refreshFolder();

  const fold = e.target.closest("[data-toggle-folder]");
  if (fold) { toggleFolderNode(fold.dataset.toggleFolder); return; }

  const filePath = e.target.closest("[data-open-path]");
  if (filePath) { openRecent(filePath.dataset.openPath); return; }
});

// Settings panel — delegated. Sliders + color inputs update state in-place
// without rerendering the whole panel so the active control keeps focus.
els.settingsBody.addEventListener("input", (e) => {
  // Custom-theme token color/text input
  const tokEl = e.target.closest("[data-tk-token]");
  if (tokEl) {
    const key = tokEl.dataset.tkToken;
    let val = tokEl.value || "";
    if (tokEl.type === "text" && val && !/^#[0-9a-fA-F]{3,8}$/.test(val) && !/^rgb/.test(val)) return;
    if (val) state.settings.customTheme[key] = val;
    else delete state.settings.customTheme[key];
    saveSettings();
    applySettings();
    return;
  }

  const el = e.target.closest("[data-tk]");
  if (!el) return;
  const k = el.dataset.tk;
  if (el.tagName === "SELECT") {
    setTweak(k, el.value);
  } else if (el.type === "range") {
    const val = (k === "lineHeight") ? parseFloat(el.value) : parseInt(el.value, 10);
    state.settings[k] = val;
    saveSettings();
    applySettings();
    const lbl = el.parentElement.querySelector(".tweak-label .val");
    if (lbl) {
      let txt;
      if (k === "lineHeight") txt = val.toFixed(2);
      else if (k === "autoSaveDelay") txt = `${val}ms`;
      else if (k === "deepUndoCap") txt = `${val}`;
      else if (k === "autoSnapshotInterval") txt = `${val} min`;
      else if (k === "autoSnapshotCap") txt = `${val}`;
      else txt = `${val}px`;
      lbl.textContent = txt;
    }
    renderStatus();
  } else if (el.type === "color" && k === "customAccent") {
    state.settings.customAccent = el.value;
    saveSettings();
    applySettings();
    // Update the paired text input (sibling)
    const text = el.parentElement.querySelector('input[type="text"][data-tk="customAccent"]');
    if (text) text.value = el.value;
  } else if (el.type === "text" && k === "customAccent") {
    const v = el.value.trim();
    if (v && !/^#[0-9a-fA-F]{6}$/.test(v)) return;
    state.settings.customAccent = v;
    saveSettings();
    applySettings();
  } else if (el.type === "text" && k === "exportCssPath") {
    state.settings.exportCssPath = el.value.trim();
    __exportCssCache = null;
    saveSettings();
  } else if (el.tagName === "TEXTAREA" && k === "exportCss") {
    state.settings.exportCss = el.value;
    saveSettings();
  } else if (el.type === "number") {
    const val = Math.max(0, parseInt(el.value, 10) || 0);
    setTweak(k, val);
  } else if (el.tagName === "TEXTAREA") {
    // Avoid renderSettings() (loses focus); just persist and apply without re-render.
    state.settings[k] = el.value;
    saveSettings();
    applySettings();
    // WHY: spellcheckWords feeds prose.js terminology; without this re-push,
    // the custom dictionary only takes effect on the next doc switch.
    if (k === "spellcheckWords" && typeof applyDocTerminology === "function") {
      applyDocTerminology();
    }
  }
});

els.settingsBody.addEventListener("click", (e) => {
  // Saved themes
  if (e.target.closest("#btn-save-theme")) {
    const name = prompt("Name for this theme:");
    if (!name || !name.trim()) return;
    const t = state.settings;
    const entry = {
      id: "st-" + Date.now().toString(36),
      name: name.trim(),
      theme: t.theme,
      accent: t.accent,
      customAccent: t.customAccent,
      customTheme: { ...t.customTheme },
    };
    state.settings.savedThemes = [...(t.savedThemes || []), entry];
    saveSettings();
    renderSettings();
    return;
  }
  const loadThemeBtn = e.target.closest("[data-load-theme]");
  if (loadThemeBtn) {
    const st = (state.settings.savedThemes || []).find(x => x.id === loadThemeBtn.dataset.loadTheme);
    if (st) {
      state.settings.theme = st.theme;
      state.settings.themeAuto = false;
      state.settings.accent = st.accent;
      state.settings.customAccent = st.customAccent || "";
      state.settings.customTheme = { ...(st.customTheme || {}) };
      saveSettings();
      applySettings();
      renderSettings();
    }
    return;
  }
  const delThemeBtn = e.target.closest("[data-del-theme]");
  if (delThemeBtn) {
    state.settings.savedThemes = (state.settings.savedThemes || []).filter(x => x.id !== delThemeBtn.dataset.delTheme);
    saveSettings();
    renderSettings();
    return;
  }

  // Accent preset
  const swatch = e.target.closest(".accent-swatch");
  if (swatch) {
    // Picking a preset clears any custom accent so it can take effect.
    state.settings.customAccent = "";
    setTweak("accent", swatch.dataset.accent);
    return;
  }
  // Clear-custom-accent button
  if (e.target.closest("[data-clear-accent]")) {
    state.settings.customAccent = "";
    saveSettings();
    applySettings();
    renderSettings();
    return;
  }
  // Reset one token override
  const clearTok = e.target.closest("[data-clear-token]");
  if (clearTok) {
    delete state.settings.customTheme[clearTok.dataset.clearToken];
    saveSettings();
    applySettings();
    renderSettings();
    return;
  }
  // Reset all overrides
  if (e.target.closest("#reset-theme")) {
    state.settings.customTheme = {};
    saveSettings();
    applySettings();
    renderSettings();
    return;
  }
  // Remove a custom font
  const rmFont = e.target.closest("[data-rm-font]");
  if (rmFont) { removeCustomFont(rmFont.dataset.rmFont); return; }

  // Snippet add/delete
  if (e.target.closest("#btn-snip-add")) {
    const trigger = (document.getElementById("snip-trigger")?.value || "").trim().replace(/\s/g, "");
    const body = (document.getElementById("snip-body")?.value || "").trim();
    if (!trigger || !body) return;
    state.settings.snippets = [...(state.settings.snippets || []).filter(s => s.trigger !== trigger), { trigger, body }];
    saveSettings();
    renderSettings();
    return;
  }
  const snipDelBtn = e.target.closest("[data-snip-del]");
  if (snipDelBtn) {
    const idx = parseInt(snipDelBtn.dataset.snipDel, 10);
    const snips = state.settings.snippets || [];
    if (!isNaN(idx) && idx >= 0 && idx < snips.length) {
      snips.splice(idx, 1);
      state.settings.snippets = snips;
      saveSettings();
      renderSettings();
    }
    return;
  }

  // Custom commands actions
  if (e.target.closest("#btn-cmd-add")) { startCommandEdit("new"); return; }
  if (e.target.closest("#btn-cmd-cancel")) { cancelCommandEdit(); return; }
  if (e.target.closest("#btn-cmd-save")) { saveCommandEdit(); return; }
  const editBtn = e.target.closest("[data-cmd-edit]");
  if (editBtn) { startCommandEdit(editBtn.dataset.cmdEdit); return; }
  const delBtn = e.target.closest("[data-cmd-del]");
  if (delBtn) { deleteCommand(delBtn.dataset.cmdDel); return; }
  // Kind selector inside command editor — just toggles CSS, no re-render
  const kindBtn = e.target.closest("#cmd-kind button");
  if (kindBtn) {
    document.querySelectorAll("#cmd-kind button").forEach(b => b.classList.remove("active"));
    kindBtn.classList.add("active");
    const editor = document.querySelector(".cmd-editor");
    if (editor) editor.dataset.kind = kindBtn.dataset.val;
    return;
  }

  // Keyboard shortcuts
  const kbdRecBtn = e.target.closest("[data-kbd-record]");
  if (kbdRecBtn) { startShortcutCapture(kbdRecBtn.dataset.kbdRecord); return; }
  const kbdCancelBtn = e.target.closest("[data-kbd-cancel]");
  if (kbdCancelBtn) { cancelShortcutCapture(); return; }
  const kbdResetBtn = e.target.closest("[data-kbd-reset]");
  if (kbdResetBtn) { clearShortcutOverride(kbdResetBtn.dataset.kbdReset); return; }

  // Support links
  const openUrlBtn = e.target.closest("[data-open-url]");
  if (openUrlBtn) { openUrl(openUrlBtn.dataset.openUrl); return; }

  // Snapshot timeline shortcut from settings
  if (e.target.closest("#btn-snap-timeline")) { showSnapshotTimeline(); return; }

  // Settings actions
  if (e.target.closest("#btn-export-settings")) { exportSettings(); return; }
  if (e.target.closest("#btn-import-settings")) { importSettings(); return; }
  if (e.target.closest("#btn-pick-export-css")) { pickExportCssPath(); return; }
  if (e.target.closest("#btn-clear-export-css")) {
    state.settings.exportCssPath = "";
    __exportCssCache = null;
    saveSettings();
    renderSettings();
    return;
  }
  if (e.target.closest("#btn-reset-settings")) {
    if (confirm("Reset all settings to defaults? Custom fonts will be removed.")) {
      state.settings = { ...TWEAK_DEFAULTS };
      saveSettings();
      applySettings();
      renderAll();
    }
    return;
  }

  // Density / radio
  const radioBtn = e.target.closest(".tweak-radio button");
  if (radioBtn) {
    const k = radioBtn.parentElement.dataset.tk;
    setTweak(k, radioBtn.dataset.val);
    return;
  }
  // Boolean toggle (entire row)
  const toggle = e.target.closest("[data-toggle]");
  if (toggle) { setTweak(toggle.dataset.tk, !state.settings[toggle.dataset.tk]); }
});

// Font file upload — change event fires on the hidden file input.
els.settingsBody.addEventListener("change", async (e) => {
  if (e.target.id !== "font-file") return;
  const file = e.target.files && e.target.files[0];
  if (!file) return;
  const entry = await addCustomFont(file);
  if (entry) {
    applySettings();
    renderSettings();
  }
  e.target.value = "";
});

// Empty state buttons (re-bound on each renderContent)
els.content.addEventListener("click", (e) => {
  if (e.target.closest("#empty-open")) openFileDialog();
  if (e.target.closest("#empty-open-folder")) openFolderDialog();
  if (e.target.closest("#empty-new")) createBlank();
});

// CriticMarkup per-change accept/reject action bars in the preview.
// Delegated on els.content so it survives re-renders.
els.content.addEventListener("mouseover", (e) => {
  if (state.criticMode !== "markup") return;
  const el = e.target.closest("[data-cm-id]");
  if (!el || el.querySelector(".cm-action-bar")) return;
  const id = parseInt(el.dataset.cmId, 10);
  const info = _cmTokenMap.get(id);
  if (!info || info.type === "hl") return;
  const bar = document.createElement("span");
  bar.className = "cm-action-bar";
  bar.innerHTML = `<button class="cm-accept-btn" title="Accept">&#10003;</button><button class="cm-reject-btn" title="Reject">&#10007;</button>`;
  bar.querySelector(".cm-accept-btn").addEventListener("click", (ev) => { ev.stopPropagation(); acceptChange(id); });
  bar.querySelector(".cm-reject-btn").addEventListener("click", (ev) => { ev.stopPropagation(); rejectChange(id); });
  el.appendChild(bar);
});
els.content.addEventListener("mouseout", (e) => {
  const el = e.target.closest("[data-cm-id]");
  if (!el) return;
  if (!el.contains(e.relatedTarget)) {
    const bar = el.querySelector(".cm-action-bar");
    if (bar) bar.remove();
  }
});

wireAnnotationsPanel();

// Editor input — preserve focus, only update preview + outline + status.
els.content.addEventListener("input", (e) => {
  if (e.target.id !== "editor-area") return;
  // Suppress processing during IME composition (CJK, Korean, Arabic etc.).
  // The compositionend event fires after the final committed text, which
  // re-triggers this handler with isComposing === false.
  if (e.isComposing) return;
  const a = activeFile();
  if (!a) return;
  a.content = e.target.value;
  a.dirty = true;
  scheduleHighlight(); // rAF-coalesced: at most one highlight pass per frame
  onAfterEdit();
  fmAcRefresh();
  pushSessionEdit(a);
});

// Lens-mode input — debounced re-serialization of the segmented DOM back
// to a single markdown string. Fires for prose edits and for in-place
// edits inside peeled HTML segments. Also rescans peeled segments so the
// gutter glyph reflects mid-edit health: ◐ healthy, ⚠ broken.
let _lensSaveTimer = null;
els.content.addEventListener("input", (e) => {
  if (!e.target.closest || !e.target.closest("#lens-area")) return;
  const a = activeFile();
  if (!a) return;
  const peeledSeg = e.target.closest(".lens-html[data-peeled]");
  if (peeledSeg) _lensRescanPeeled(peeledSeg);
  clearTimeout(_lensSaveTimer);
  _lensSaveTimer = setTimeout(() => {
    const serialized = serializeLensDom();
    if (serialized != null && serialized !== a.content) {
      a.content = serialized;
      a.dirty = true;
      onAfterEdit();
    }
  }, 100);
});

// Inspect a peeled segment's current text. If it still parses as a single
// block of raw HTML, state stays healthy (◐). Otherwise (mid-tag, broken
// nesting, or content drifted into prose) mark broken (⚠) so the
// selectionchange auto-refold won't fire on this segment.
function _lensRescanPeeled(seg) {
  if (!seg) return;
  const state = seg.dataset.peeled;
  if (!state || state === "pin") return;
  const pre = seg.querySelector(".lens-peel-source");
  if (!pre) return;
  const src = pre.innerText.replace(/\r\n/g, "\n").replace(/\n$/, "");
  const segs = parseLensSegments(src);
  const ok = segs.length === 1 && (segs[0].type === "html" || segs[0].type === "code" || segs[0].type === "math");
  const next = ok ? "1" : "broken";
  if (state !== next) {
    seg.dataset.peeled = next;
    const g = seg.querySelector(".lens-glyph");
    if (g) g.innerHTML = _lensGlyph(next);
  }
  seg.dataset.source = JSON.stringify(src);
}

// Lens-mode click: peel an inert html segment so the user can edit raw
// HTML. Alt-click peeks without moving the caret. Capture phase so we
// beat anchor navigation inside the rendered HTML — this is a source
// editor, not a runtime preview.
els.content.addEventListener("click", (e) => {
  if (state.mode !== "lens") return;
  const seg = e.target.closest("#lens-area .lens-html");
  if (!seg) return;
  if (e.altKey) {
    e.preventDefault();
    if (seg.dataset.peeled) refoldSegment(seg, { force: true });
    else peelSegment(seg, { moveCaret: false });
    return;
  }
  if (!seg.dataset.peeled) {
    e.preventDefault();
    peelSegment(seg);
  }
}, true);

// Cmd-. while caret is inside a peeled html segment → pin / unpin it.
// Pinned segments stay peeled even when the caret leaves.
document.addEventListener("keydown", (e) => {
  if (state.mode !== "lens") return;
  const isPin = (e.metaKey || e.ctrlKey) && e.key === ".";
  if (!isPin) return;
  const sel = window.getSelection();
  if (!sel || !sel.anchorNode) return;
  const node = sel.anchorNode;
  const seg = (node.nodeType === 1 ? node : node.parentElement)?.closest?.(".lens-html");
  if (!seg) return;
  e.preventDefault();
  const g = seg.querySelector(".lens-glyph");
  if (seg.dataset.peeled === "pin") {
    seg.dataset.peeled = "1";
    if (g) g.innerHTML = _lensGlyph("1");
  } else if (seg.dataset.peeled) {
    seg.dataset.peeled = "pin";
    if (g) g.innerHTML = _lensGlyph("pin");
  } else {
    peelSegment(seg, { pin: true });
  }
});

// Caret moved → re-fold any transient-peeled segments the caret has left.
// Pinned segments stay peeled. Cheap because we only touch peeled segs.
document.addEventListener("selectionchange", () => {
  if (state.mode !== "lens") return;
  const lens = document.getElementById("lens-area");
  if (!lens) return;
  const sel = window.getSelection();
  let currentSeg = null;
  if (sel && sel.anchorNode) {
    const n = sel.anchorNode;
    currentSeg = (n.nodeType === 1 ? n : n.parentElement)?.closest?.(".lens-html");
  }
  for (const seg of lens.querySelectorAll('.lens-html[data-peeled="1"]')) {
    if (seg !== currentSeg) refoldSegment(seg);
  }
});

// Caret-only motion inside the editor textarea (arrow keys, click, programmatic
// setSelectionRange). Input is already covered via onAfterEdit.
document.addEventListener("selectionchange", () => {
  if (state.mode !== "edit" && state.mode !== "split") return;
  const active = document.activeElement;
  if (!active || active.id !== "editor-area") return;
  if (state.mode === "edit") scheduleMermaidLiveProbe();
  scheduleBracketMatch();
});
els.content.addEventListener("click", (e) => {
  if (e.target && e.target.id === "editor-area") scheduleMermaidLiveProbe();
});
els.content.addEventListener("keyup", (e) => {
  if (e.target && e.target.id === "editor-area") scheduleMermaidLiveProbe();
});
// Frontmatter autocomplete keys must run before list-continuation so Tab/Enter
// commit the suggestion.
els.content.addEventListener("keydown", (e) => {
  if (e.target.id !== "editor-area") return;
  if (!__fmAcEl || !__fmAcItems.length) return;
  if (e.key === "ArrowDown") { __fmAcIdx = (__fmAcIdx + 1) % __fmAcItems.length; fmAcRefresh(); e.preventDefault(); return; }
  if (e.key === "ArrowUp")   { __fmAcIdx = (__fmAcIdx - 1 + __fmAcItems.length) % __fmAcItems.length; fmAcRefresh(); e.preventDefault(); return; }
  if (e.key === "Enter" || e.key === "Tab") { if (fmAcAccept()) e.preventDefault(); return; }
  if (e.key === "Escape") { fmAcHide(); e.preventDefault(); return; }
});

// Clicking on a row in the popover should also accept it.
document.addEventListener("mousedown", (e) => {
  const row = e.target.closest && e.target.closest(".fm-ac-row");
  if (!row || !__fmAcEl) return;
  __fmAcIdx = +row.dataset.fmAc;
  e.preventDefault(); // don't blur the editor
  fmAcAccept();
});

// Enter key: continue lists / task lists / blockquotes / numbered lists.
// Runs before the autopair keydown so it can short-circuit when applicable.
els.content.addEventListener("keydown", (e) => {
  if (e.target.id !== "editor-area") return;
  if (e.key !== "Enter" || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) return;
  const ta = e.target;
  if (ta.selectionStart !== ta.selectionEnd) return; // selection — fall through

  const value = ta.value;
  const pos = ta.selectionStart;
  const lineStart = value.lastIndexOf("\n", pos - 1) + 1;
  const line = value.slice(lineStart, pos);

  // Don't auto-continue inside a fenced code block — preserve plain Enter.
  let fenceDepth = 0;
  for (const ln of value.slice(0, lineStart).split("\n")) {
    if (/^\s*```/.test(ln)) fenceDepth++;
  }
  if (fenceDepth % 2 === 1) return;

  // Match: leading indent, optional `>` blockquote prefix, optional list marker.
  // Captures: (1) indent, (2) blockquote+space, (3) bullet or number marker, (4) task box, (5) trailing space, (6) rest.
  const m = line.match(/^([ \t]*)((?:>\s?)*)(?:([-*+])|(\d+)\.)\s+(\[[ xX]\]\s+)?(.*)$/);
  const bq = line.match(/^([ \t]*)((?:>\s?)+)(.*)$/);

  if (m) {
    const indent = m[1];
    const quote  = m[2] || "";
    const bullet = m[3];
    const number = m[4];
    const task   = m[5] || "";
    const rest   = m[6];
    const isEmpty = rest.length === 0;

    if (isEmpty) {
      // Empty list item → exit the list (delete the marker, keep indent).
      e.preventDefault();
      const lineEnd = lineStart + line.length;
      ta.setSelectionRange(lineStart, lineEnd);
      document.execCommand("insertText", false, indent);
      flushEdit(ta);
      return;
    }

    const nextMarker = bullet
      ? bullet + " "
      : (parseInt(number, 10) + 1) + ". ";
    const nextTask = task ? "[ ] " : "";
    e.preventDefault();
    document.execCommand("insertText", false, "\n" + indent + quote + nextMarker + nextTask);
    flushEdit(ta);
    return;
  }

  if (bq) {
    const indent = bq[1];
    const quote  = bq[2];
    const rest   = bq[3];
    if (!rest.length) {
      // Empty blockquote line → exit the quote.
      e.preventDefault();
      const lineEnd = lineStart + line.length;
      ta.setSelectionRange(lineStart, lineEnd);
      document.execCommand("insertText", false, indent);
      flushEdit(ta);
      return;
    }
    e.preventDefault();
    document.execCommand("insertText", false, "\n" + indent + quote);
    flushEdit(ta);
    return;
  }

  // Plain line: preserve leading indent so continuation lines line up.
  const indentMatch = line.match(/^([ \t]+)/);
  if (indentMatch) {
    e.preventDefault();
    document.execCommand("insertText", false, "\n" + indentMatch[1]);
    flushEdit(ta);
  }
});

els.content.addEventListener("keydown", (e) => {
  if (e.target.id !== "editor-area") return;
  if (!state.settings.autopair) return;
  const ta = e.target;
  const start = ta.selectionStart;
  const end = ta.selectionEnd;
  const hasSelection = start !== end;
  const after = ta.value[end] || "";
  const before = ta.value[start - 1] || "";

  const PAIRS = { "[": "]", "(": ")", "{": "}", "`": "`", "*": "*", "_": "_", "~": "~", '"': '"', "'": "'", "$": "$" };
  const CLOSE_SKIP = new Set([")", "`", "}", "]", '"', "'"]);
  // Keys that only wrap an existing selection; no bare autopair when caret is alone.
  const SELECTION_ONLY = new Set(["$"]);

  if (e.key === "Backspace" && !hasSelection) {
    const ch = ta.value[start - 1];
    const nxt = ta.value[start];
    if (ch && PAIRS[ch] && nxt === PAIRS[ch]) {
      e.preventDefault();
      ta.setSelectionRange(start - 1, start + 1);
      document.execCommand("insertText", false, "");
      flushEdit(ta);
      return;
    }
    if (ch === "~" && ta.value[start - 2] === "~" && nxt === "~" && ta.value[start + 1] === "~") {
      e.preventDefault();
      ta.setSelectionRange(start - 2, start + 2);
      document.execCommand("insertText", false, "");
      flushEdit(ta);
      return;
    }
    return;
  }

  // Triple-backtick at line start: expand to fenced code block with caret on
  // the language line. Triggered only when the previous two chars are already
  // backticks (so this fires on the *third* backtick keystroke).
  if (e.key === "`" && !hasSelection &&
      ta.value[start - 1] === "`" && ta.value[start - 2] === "`") {
    const lineStart = ta.value.lastIndexOf("\n", start - 3) + 1;
    if (lineStart === start - 2) {
      e.preventDefault();
      ta.setSelectionRange(start - 2, start);
      document.execCommand("insertText", false, "```\n\n```");
      // Caret on the empty body line.
      const caret = lineStart + 4; // "```\n" then position 0 on body line
      ta.setSelectionRange(caret, caret);
      flushEdit(ta);
      return;
    }
  }

  const close = PAIRS[e.key];
  if (!close) return;

  // Type-through: if the next char already matches the same closer, skip past it.
  if (CLOSE_SKIP.has(e.key) && !hasSelection && after === e.key) {
    e.preventDefault();
    ta.setSelectionRange(end + 1, end + 1);
    return;
  }

  // Suppress autopair where it's almost always wrong:
  // - Apostrophes inside or right after a word ("don't", "Jack's").
  // - Quotes/braces when the next char is alphanumeric (would orphan the closer).
  // - `_` between word chars (most snake_case typing breaks otherwise).
  if (!hasSelection) {
    const isWordL = /[A-Za-z0-9]/.test(before);
    const isWordR = /[A-Za-z0-9]/.test(after);
    if (e.key === "'" && (isWordL || isWordR)) return;
    if (e.key === '"' && isWordR) return;
    if (e.key === "_" && isWordL && isWordR) return;
    if ((e.key === "{" || e.key === "[" || e.key === "(") && isWordR && !/[\s\.,;:!?]/.test(after)) {
      // Allow pairing before whitespace / punctuation; suppress when butting against text.
      return;
    }
  }

  if (SELECTION_ONLY.has(e.key) && !hasSelection) return;

  e.preventDefault();
  if (hasSelection) {
    const sel = ta.value.slice(start, end);
    const wrapped = e.key + sel + close;
    document.execCommand("insertText", false, wrapped);
    ta.setSelectionRange(start + 1, start + 1 + sel.length);
  } else {
    document.execCommand("insertText", false, e.key + close);
    ta.setSelectionRange(start + 1, start + 1);
  }
  flushEdit(ta);
});

// Table keyboard navigation: Tab between cells, Enter to add a row.
els.content.addEventListener("keydown", (e) => {
  if (e.target.id !== "editor-area") return;
  if (e.key !== "Tab" && e.key !== "Enter") return;
  const ta = e.target;
  const val = ta.value;
  const pos = ta.selectionStart;
  const lineStart = val.lastIndexOf("\n", pos - 1) + 1;
  const lineEndIdx = val.indexOf("\n", pos);
  const lineEnd = lineEndIdx === -1 ? val.length : lineEndIdx;
  const line = val.slice(lineStart, lineEnd);
  if (!/^\s*\|/.test(line)) return;

  if (e.key === "Tab") {
    e.preventDefault();
    const rel = pos - lineStart;
    if (!e.shiftKey) {
      const next = line.indexOf("|", rel + 1);
      if (next !== -1 && line.indexOf("|", next + 1) !== -1) {
        let p = lineStart + next + 1;
        if (val[p] === " ") p++;
        ta.setSelectionRange(p, p);
      } else {
        _tableAddRow(ta, val, lineEnd, line);
      }
    } else {
      const prev = line.lastIndexOf("|", rel - 1);
      if (prev > 0) {
        const pp = line.lastIndexOf("|", prev - 1);
        if (pp !== -1) {
          let p = lineStart + pp + 1;
          if (val[p] === " ") p++;
          ta.setSelectionRange(p, p);
        }
      }
    }
    return;
  }

  if (e.key === "Enter" && !e.shiftKey && !e.ctrlKey && !e.metaKey) {
    if (/^\s*\|[\s\-|:]+$/.test(line)) return; // skip separator rows
    e.preventDefault();
    _tableAddRow(ta, val, lineEnd, line);
  }
});

function _tableAddRow(ta, val, lineEnd, currentLine) {
  const cols = Math.max(1, (currentLine.match(/\|/g) || []).length - 1);
  const newRow = "\n" + "| ".repeat(cols) + "|";
  ta.value = val.slice(0, lineEnd) + newRow + val.slice(lineEnd);
  let p = lineEnd + 2; // after \n and first |
  if (ta.value[p] === " ") p++;
  ta.setSelectionRange(p, p);
  flushEdit(ta);
}

// List item indent / outdent: Tab / Shift+Tab on a list line (outside tables).
els.content.addEventListener("keydown", (e) => {
  if (e.target.id !== "editor-area") return;
  if (e.key !== "Tab") return;
  const ta = e.target;
  const val = ta.value;
  const pos = ta.selectionStart;
  const lineStart = val.lastIndexOf("\n", pos - 1) + 1;
  const lineEndIdx = val.indexOf("\n", pos);
  const lineEnd = lineEndIdx === -1 ? val.length : lineEndIdx;
  const line = val.slice(lineStart, lineEnd);
  if (/^\s*\|/.test(line)) return; // table handler owns this
  if (!/^\s*([-*+]|\d+\.) /.test(line)) return;
  e.preventDefault();
  if (!e.shiftKey) {
    ta.value = val.slice(0, lineStart) + "  " + line + val.slice(lineEnd);
    ta.setSelectionRange(pos + 2, pos + 2);
  } else {
    const stripped = line.replace(/^ {1,2}/, "");
    const removed = line.length - stripped.length;
    if (!removed) return;
    ta.value = val.slice(0, lineStart) + stripped + val.slice(lineEnd);
    ta.setSelectionRange(Math.max(lineStart, pos - removed), Math.max(lineStart, pos - removed));
  }
  flushEdit(ta);
});

// Ctrl+D: duplicate the current line below.
els.content.addEventListener("keydown", (e) => {
  if (e.target.id !== "editor-area") return;
  if (!(e.ctrlKey || e.metaKey) || e.key.toUpperCase() !== "D" || e.shiftKey || e.altKey) return;
  e.preventDefault();
  const ta = e.target;
  const val = ta.value;
  const pos = ta.selectionStart;
  const lineStart = val.lastIndexOf("\n", pos - 1) + 1;
  const lineEndIdx = val.indexOf("\n", pos);
  const lineEnd = lineEndIdx === -1 ? val.length : lineEndIdx;
  const line = val.slice(lineStart, lineEnd);
  const insert = "\n" + line;
  ta.value = val.slice(0, lineEnd) + insert + val.slice(lineEnd);
  ta.setSelectionRange(pos + insert.length, pos + insert.length);
  flushEdit(ta);
});

// Alt+Up / Alt+Down: move current line up or down one position.
els.content.addEventListener("keydown", (e) => {
  if (e.target.id !== "editor-area") return;
  if (!e.altKey || e.ctrlKey || e.metaKey || (e.key !== "ArrowUp" && e.key !== "ArrowDown")) return;
  e.preventDefault();
  const ta = e.target;
  const val = ta.value;
  const pos = ta.selectionStart;
  const lineStart = val.lastIndexOf("\n", pos - 1) + 1;
  const lineEndIdx = val.indexOf("\n", pos);
  const lineEnd = lineEndIdx === -1 ? val.length : lineEndIdx;
  const curOff = pos - lineStart;
  if (e.key === "ArrowUp") {
    if (lineStart === 0) return;
    const prevEnd = lineStart - 1;
    const prevStart = val.lastIndexOf("\n", prevEnd - 1) + 1;
    const curLine = val.slice(lineStart, lineEnd);
    const prevLine = val.slice(prevStart, prevEnd);
    ta.value = val.slice(0, prevStart) + curLine + "\n" + prevLine + val.slice(lineEnd);
    ta.setSelectionRange(prevStart + curOff, prevStart + curOff);
  } else {
    if (lineEnd >= val.length) return;
    const nextStart = lineEnd + 1;
    const nextEndIdx = val.indexOf("\n", nextStart);
    const nextEnd = nextEndIdx === -1 ? val.length : nextEndIdx;
    const curLine = val.slice(lineStart, lineEnd);
    const nextLine = val.slice(nextStart, nextEnd);
    ta.value = val.slice(0, lineStart) + nextLine + "\n" + curLine + val.slice(nextEnd);
    const newLineStart = lineStart + nextLine.length + 1;
    ta.setSelectionRange(newLineStart + curOff, newLineStart + curOff);
  }
  flushEdit(ta);
});

// List auto-continuation: Enter on a list line continues the list;
// Enter on an empty list item exits the list.
els.content.addEventListener("keydown", (e) => {
  if (e.target.id !== "editor-area") return;
  if (e.key !== "Enter" || e.shiftKey || e.ctrlKey || e.metaKey) return;
  const ta = e.target;
  if (ta.selectionStart !== ta.selectionEnd) return;
  const val = ta.value;
  const pos = ta.selectionStart;
  const lineStart = val.lastIndexOf("\n", pos - 1) + 1;
  const lineEndIdx = val.indexOf("\n", pos);
  const lineEnd = lineEndIdx === -1 ? val.length : lineEndIdx;
  const line = val.slice(lineStart, lineEnd);

  const ulM = line.match(/^([-*+] )/);
  const olM = !ulM && line.match(/^(\d+)\. /);
  if (!ulM && !olM) return;

  e.preventDefault();
  const prefix = ulM ? ulM[1] : olM[1] + ". ";
  const content = line.slice(prefix.length);

  if (!content.trim()) {
    // Empty item — strip the prefix and exit the list
    ta.value = val.slice(0, lineStart) + val.slice(lineEnd);
    ta.setSelectionRange(lineStart, lineStart);
  } else {
    const nextPrefix = olM
      ? (parseInt(olM[1]) + 1) + ". "
      : prefix;
    const after = val.slice(pos, lineEnd);
    const insert = "\n" + nextPrefix + after;
    ta.value = val.slice(0, pos) + insert + val.slice(lineEnd);
    const newPos = pos + 1 + nextPrefix.length;
    ta.setSelectionRange(newPos, newPos);
  }
  flushEdit(ta);
});

// Tab inserts 2 spaces on non-list, non-table lines; Shift+Tab outdents.
// Press Escape first to let the next Tab move focus out (WCAG 2.1.2).
let _tabEscaped = false;

els.content.addEventListener("keydown", (e) => {
  if (e.target.id !== "editor-area") return;
  // Escape arms "tab-pass-through" mode for one subsequent Tab press.
  if (e.key === "Escape" && !e.ctrlKey && !e.metaKey && !e.altKey) {
    _tabEscaped = true;
    _announceStatus("Tab will now move focus. Press Tab to leave the editor, or any other key to resume editing.");
    return;
  }
  if (e.key !== "Tab") {
    if (_tabEscaped && !["Shift", "Control", "Alt", "Meta"].includes(e.key)) _tabEscaped = false;
    return;
  }
  // If Escape was just pressed, let Tab propagate naturally so focus moves out.
  if (_tabEscaped) { _tabEscaped = false; return; }

  const ta = e.target;
  const val = ta.value;
  const pos = ta.selectionStart;
  const lineStart = val.lastIndexOf("\n", pos - 1) + 1;
  const lineEndIdx = val.indexOf("\n", pos);
  const lineEnd = lineEndIdx === -1 ? val.length : lineEndIdx;
  const line = val.slice(lineStart, lineEnd);
  if (/^\s*\|/.test(line)) return; // table handler owns this
  if (/^\s*([-*+]|\d+\.) /.test(line)) return; // list handler owns this
  e.preventDefault();
  if (!e.shiftKey) {
    document.execCommand("insertText", false, "  ");
    flushEdit(ta);
  } else {
    const stripped = line.replace(/^ {1,2}/, "");
    const removed = line.length - stripped.length;
    if (!removed) return;
    ta.value = val.slice(0, lineStart) + stripped + val.slice(lineEnd);
    ta.setSelectionRange(Math.max(lineStart, pos - removed), Math.max(lineStart, pos - removed));
    flushEdit(ta);
  }
});

// Auto-indent on Enter: preserve leading whitespace of the current line.
els.content.addEventListener("keydown", (e) => {
  if (e.target.id !== "editor-area") return;
  if (e.key !== "Enter" || e.shiftKey || e.ctrlKey || e.metaKey) return;
  const ta = e.target;
  if (ta.selectionStart !== ta.selectionEnd) return;
  const val = ta.value;
  const pos = ta.selectionStart;
  const lineStart = val.lastIndexOf("\n", pos - 1) + 1;
  const lineToPos = val.slice(lineStart, pos);
  // Skip if no leading indent, or if it's a list line (list handler covers those)
  const indentM = lineToPos.match(/^(\s+)/);
  if (!indentM) return;
  const indent = indentM[1];
  const lineContent = lineToPos.trimStart();
  if (/^([-*+]|\d+\.) /.test(lineContent)) return; // list handler owns this
  e.preventDefault();
  document.execCommand("insertText", false, "\n" + indent);
  flushEdit(ta);
});

els.content.addEventListener("input", (e) => {
  if (e.target.id !== "editor-area") return;
  if (!state.settings.smartPunctuation) return;
  if (e.inputType !== "insertText") return;
  const ta = e.target;
  const pos = ta.selectionStart;
  const before = ta.value.slice(0, pos);

  const replace = (deleteCount, insert) => {
    const newVal = ta.value.slice(0, pos - deleteCount) + insert + ta.value.slice(pos);
    ta.value = newVal;
    const newPos = pos - deleteCount + insert.length;
    ta.setSelectionRange(newPos, newPos);
    flushEdit(ta);
  };

  if (before.endsWith("...")) {
    replace(3, "…");
    return;
  }
  if (before.endsWith("--")) {
    replace(2, "—");
    return;
  }
  if (before.endsWith('"')) {
    const prev = before[before.length - 2] || "";
    const isOpen = /[\s\n]/.test(prev) || before.length === 1;
    replace(1, isOpen ? "“" : "”");
    return;
  }
  if (before.endsWith("'")) {
    const prev = before[before.length - 2] || "";
    const beforePrev = before.slice(0, -1);
    const isContraction = /[stSTdD]$/.test(beforePrev) || /re$|ve$|ll$/i.test(beforePrev);
    const isOpen = /[\s\n]/.test(prev) || before.length === 1;
    replace(1, (isOpen && !isContraction) ? "‘" : "’");
    return;
  }
});

// Snippet expansion: typing a trigger word then Space expands it.
els.content.addEventListener("keydown", (e) => {
  if (e.target.id !== "editor-area") return;
  if (e.key !== " ") return;
  const snips = state.settings.snippets;
  if (!snips || !snips.length) return;
  const ta = e.target;
  if (ta.selectionStart !== ta.selectionEnd) return;
  const pos = ta.selectionStart;
  const before = ta.value.slice(0, pos);
  const wordM = before.match(/(\S+)$/);
  if (!wordM) return;
  const trigger = wordM[1];
  const snip = snips.find(s => s.trigger === trigger);
  if (!snip) return;
  e.preventDefault();
  const wordStart = pos - trigger.length;
  ta.setSelectionRange(wordStart, pos);
  let expanded;
  try { expanded = interpolate(snip.body) + " "; } catch { return; }
  document.execCommand("insertText", false, expanded);
  flushEdit(ta);
});

// Paste image → save to assets/ next to the doc, insert markdown ref.
els.content.addEventListener("paste", async (e) => {
  if (e.target.id !== "editor-area") return;
  const a = activeFile();
  const cd = e.clipboardData;
  if (!cd) return;

  // 1. Image paste — save next to the doc and insert a relative ref.
  const items = cd.items || [];
  for (const item of items) {
    if (item.kind === "file" && item.type.startsWith("image/")) {
      e.preventDefault();
      const file = item.getAsFile();
      if (!file) return;
      if (!a || !a.path) {
        alert("Save this document first so I know where to put the image.");
        return;
      }
      const ext = (item.type.split("/")[1] || "png").replace(/[^a-z0-9]+/gi, "") || "png";
      const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
      const suggested = `image-${stamp}.${ext}`;
      try {
        const buf = await file.arrayBuffer();
        const dataB64 = bytesToBase64(buf);
        const rel = await invoke("save_asset_next_to", {
          docPath: a.path,
          suggestedName: suggested,
          dataB64,
        });
        insertAtCursor(`![](${rel})`);
      } catch (err) {
        alert("Failed to save pasted image: " + err);
      }
      return;
    }
  }

  const text = cd.getData("text/plain") || "";
  const html = cd.getData("text/html") || "";
  const ta = e.target;
  const hasSelection = ta.selectionStart !== ta.selectionEnd;
  const selected = hasSelection ? ta.value.slice(ta.selectionStart, ta.selectionEnd) : "";

  // 2. URL over selected text → markdown link.
  const urlOnly = text.trim();
  const isUrl = /^https?:\/\/\S+$/i.test(urlOnly) && !/\s/.test(urlOnly);
  if (isUrl && hasSelection && !selected.includes("\n")) {
    e.preventDefault();
    document.execCommand("insertText", false, `[${selected}](${urlOnly})`);
    flushEdit(ta);
    return;
  }

  // 3. TSV (Excel / Sheets) → markdown table.
  // Heuristic: text contains tab characters AND ≥2 lines AND every non-empty
  // line has the same number of cells.
  if (text.includes("\t") && /\n/.test(text)) {
    const rows = text.replace(/\r\n?/g, "\n").replace(/\n+$/, "").split("\n").map(r => r.split("\t"));
    const cols = rows[0].length;
    if (cols >= 2 && rows.every(r => r.length === cols)) {
      const cell = c => String(c).replace(/\|/g, "\\|").replace(/\n/g, " ");
      const header = "| " + rows[0].map(cell).join(" | ") + " |";
      const sep    = "| " + rows[0].map(() => "---").join(" | ") + " |";
      const body   = rows.slice(1).map(r => "| " + r.map(cell).join(" | ") + " |").join("\n");
      e.preventDefault();
      const md = body ? `${header}\n${sep}\n${body}\n` : `${header}\n${sep}\n`;
      document.execCommand("insertText", false, md);
      flushEdit(ta);
      return;
    }
  }

  // 4. HTML → Markdown. Prefer HTML when it carries structure (links, lists,
  // emphasis) that would be lost if we just dropped the plain-text version.
  if (html && /<(a|h[1-6]|ul|ol|li|strong|em|code|pre|blockquote|table|tr|td|th|img|br|p|hr|b|i)\b/i.test(html)) {
    const md = htmlToMarkdown(html);
    // Fall through to plain paste if conversion collapsed to ≈ plain text only.
    if (md && md.replace(/\s+/g, " ").trim() !== text.replace(/\s+/g, " ").trim()) {
      e.preventDefault();
      document.execCommand("insertText", false, md);
      flushEdit(ta);
      return;
    }
  }
  // Else: let the browser handle plain-text paste natively.
});

function syncFormatBarState() {
  const ta = document.getElementById("editor-area");
  if (!ta) return;
  const val = ta.value;
  const pos = ta.selectionStart;
  const lineStart = val.lastIndexOf("\n", pos - 1) + 1;
  const lineEnd = val.indexOf("\n", pos);
  const line = val.slice(lineStart, lineEnd === -1 ? undefined : lineEnd);
  const headingM = line.match(/^(#{1,6})\s/);
  const headingLevel = headingM ? headingM[1].length : 0;
  const isUl    = /^[-*+] /.test(line);
  const isOl    = /^\d+\. /.test(line);
  const isQuote = /^> /.test(line);

  const tblCtx = _getTableContext(ta);
  const tblSep = els.formatbar.querySelector(".fmt-table-sep");
  const tblCtxEl = els.formatbar.querySelector(".fmt-table-ctx");
  if (tblSep) tblSep.hidden = !tblCtx;
  if (tblCtxEl) tblCtxEl.hidden = !tblCtx;

  // Detect alignment of cursor column in separator row
  let curAlign = "";
  if (tblCtx && tblCtx.sepRowIdx >= 0) {
    const sepCell = (tblCtx.rows[tblCtx.sepRowIdx] || [])[tblCtx.curColIdx] || "";
    if (/^:-+:$/.test(sepCell.trim())) curAlign = "center";
    else if (/^:-+$/.test(sepCell.trim())) curAlign = "left";
    else if (/^-+:$/.test(sepCell.trim())) curAlign = "right";
  }

  for (const btn of els.formatbar.querySelectorAll("[data-fmt]")) {
    const f = btn.dataset.fmt;
    btn.classList.toggle("active",
      (f === "h1" && headingLevel === 1) ||
      (f === "h2" && headingLevel === 2) ||
      (f === "h3" && headingLevel === 3) ||
      (f === "ul" && isUl) ||
      (f === "ol" && isOl) ||
      (f === "quote" && isQuote) ||
      (f === "tbl-align-l" && curAlign === "left") ||
      (f === "tbl-align-c" && curAlign === "center") ||
      (f === "tbl-align-r" && curAlign === "right")
    );
  }
}

// Minimal HTML → Markdown converter. Targets the structure browsers / Word /
// Google Docs / VS Code emit on copy; not a full GFM serializer.
function htmlToMarkdown(html) {
  const doc = new DOMParser().parseFromString(html, "text/html");
  // Strip Office/Word/Google Docs metadata wrappers.
  doc.querySelectorAll("style, meta, link, script, head").forEach(n => n.remove());

  const walk = (node, ctx = {}) => {
    if (node.nodeType === 3) return node.nodeValue.replace(/\s+/g, " ");
    if (node.nodeType !== 1) return "";
    const tag = node.tagName.toLowerCase();
    const inner = () => Array.from(node.childNodes).map(c => walk(c, ctx)).join("");

    switch (tag) {
      case "br":      return "\n";
      case "hr":      return "\n\n---\n\n";
      case "p":       return "\n\n" + inner().trim() + "\n\n";
      case "h1": case "h2": case "h3": case "h4": case "h5": case "h6":
        return "\n\n" + "#".repeat(+tag[1]) + " " + inner().trim() + "\n\n";
      case "strong": case "b":
        return "**" + inner().trim() + "**";
      case "em": case "i":
        return "*" + inner().trim() + "*";
      case "del": case "s": case "strike":
        return "~~" + inner().trim() + "~~";
      case "code":
        if (ctx.inPre) return inner();
        return "`" + inner().replace(/`/g, "\\`") + "`";
      case "pre": {
        const codeEl = node.querySelector("code");
        const langMatch = codeEl && (codeEl.className || "").match(/language-([\w+-]+)/i);
        const lang = langMatch ? langMatch[1] : "";
        const body = (codeEl ? codeEl.textContent : node.textContent || "").replace(/\n$/, "");
        return "\n\n```" + lang + "\n" + body + "\n```\n\n";
      }
      case "a": {
        const href = node.getAttribute("href") || "";
        const label = inner().trim();
        if (!href) return label;
        if (!label || label === href) return `<${href}>`;
        return `[${label}](${href})`;
      }
      case "img": {
        const src = node.getAttribute("src") || "";
        const alt = node.getAttribute("alt") || "";
        return `![${alt}](${src})`;
      }
      case "blockquote": {
        const body = inner().trim().split("\n").map(l => "> " + l).join("\n");
        return "\n\n" + body + "\n\n";
      }
      case "ul": case "ol": {
        const ordered = tag === "ol";
        let n = 1;
        const items = Array.from(node.children)
          .filter(c => c.tagName.toLowerCase() === "li")
          .map(li => {
            const txt = walk(li, ctx).trim();
            const marker = ordered ? (n++ + ". ") : "- ";
            // Indent nested lines.
            return marker + txt.replace(/\n/g, "\n  ");
          });
        return "\n" + items.join("\n") + "\n";
      }
      case "li": return inner().trim();
      case "table": {
        const rows = Array.from(node.querySelectorAll("tr")).map(tr =>
          Array.from(tr.children).map(td => walk(td, ctx).trim().replace(/\|/g, "\\|").replace(/\n/g, " ")));
        if (!rows.length) return "";
        const cols = rows[0].length;
        const header = "| " + rows[0].join(" | ") + " |";
        const sep    = "| " + Array.from({ length: cols }, () => "---").join(" | ") + " |";
        const body   = rows.slice(1).map(r => "| " + r.join(" | ") + " |").join("\n");
        return "\n\n" + header + "\n" + sep + (body ? "\n" + body : "") + "\n\n";
      }
      case "th": case "td": case "tr": case "thead": case "tbody": case "tfoot":
        return inner();
      case "span": case "div": case "section": case "article": case "header": case "footer": case "main": case "nav":
        return inner();
      default:
        return inner();
    }
  };

  const out = Array.from(doc.body.childNodes).map(n => walk(n)).join("");
  // Tidy: collapse 3+ blank lines, trim, decode entities the parser missed.
  return out
    .replace(/\n{3,}/g, "\n\n")
    .replace(/^[ \t]+\n/gm, "\n")
    .trim();
}

// Typewriter scroll + status-bar caret update on caret movement.
let __statusRafPending = false;
function refreshStatusSoon() {
  if (__statusRafPending) return;
  __statusRafPending = true;
  requestAnimationFrame(() => {
    __statusRafPending = false;
    renderStatus();
  });
}
els.content.addEventListener("keyup", (e) => {
  if (e.target.id !== "editor-area") return;
  if (state.settings.typewriter) applyTypewriter();
  applyFocusMode();
  syncFormatBarState();
  refreshStatusSoon();
});
els.content.addEventListener("click", (e) => {
  if (e.target.id === "editor-area") {
    if (state.settings.typewriter) applyTypewriter();
    applyFocusMode();
    syncFormatBarState();
    refreshStatusSoon();
  }

  // Wikilink navigation in preview
  const wl = e.target.closest(".wikilink");
  if (wl) {
    e.preventDefault();
    const target = wl.dataset.target;
    const match = resolveWikilink(target);
    if (!match) { showWlToast(`"${target}" not found`); return; }
    const existing = state.files.find(f => f.path === match.path);
    if (existing) {
      setActive(existing.id);
    } else if (invoke) {
      invoke("open_file_at", { path: match.path })
        .then(file => adoptOpenedFile(file))
        .catch(() => showWlToast(`Could not open "${target}"`));
    }
    return;
  }

  // Copy code block content.
  const copyBtn = e.target.closest(".code-copy");
  if (copyBtn) {
    e.preventDefault();
    try {
      const raw = decodeURIComponent(copyBtn.dataset.copy || "");
      navigator.clipboard.writeText(raw).then(() => {
        copyBtn.classList.add("copied");
        copyBtn.textContent = "✓";
        setTimeout(() => { copyBtn.classList.remove("copied"); copyBtn.textContent = "⧉"; }, 1100);
      });
    } catch (_) {}
    return;
  }

  // Copy link to heading.
  const ha = e.target.closest(".heading-anchor");
  if (ha) {
    e.preventDefault();
    const a = activeFile();
    const id = ha.dataset.headingLink;
    const txt = a && a.path ? `${a.path}#${id}` : `#${id}`;
    navigator.clipboard.writeText(txt).then(() => {
      ha.classList.add("copied");
      setTimeout(() => ha.classList.remove("copied"), 900);
    }).catch(()=>{});
    return;
  }

  // External link routing: open http(s):// and mailto: outside the app; let
  // anchors with our heading-anchor scroll normally.
  const link = e.target.closest("a[href]");
  if (link && !link.classList.contains("heading-anchor") && !link.classList.contains("wikilink")) {
    const href = link.getAttribute("href") || "";
    if (/^(https?:|mailto:)/i.test(href)) {
      e.preventDefault();
      openUrl(href);
      return;
    }
    // In-document anchor (#slug) — push to nav history then default scroll happens.
    if (href.startsWith("#")) {
      pushNavHistory();
      return;
    }
    // Relative file path — try to open in the editor.
    if (!/^[a-z]+:/i.test(href) && link.closest(".reader-inner")) {
      const a = activeFile();
      if (a && a.path && invoke) {
        e.preventDefault();
        const base = a.path.replace(/[^\/\\]+$/, "");
        const candidate = (href.startsWith("/") ? href : base + href).replace(/\\/g, "/");
        invoke("open_file_at", { path: candidate })
          .then(file => adoptOpenedFile(file))
          .catch(() => showWlToast(`Could not open "${href}"`));
        return;
      }
    }
  }

  // Interactive task-list checkboxes: toggle in the source document
  const cb = e.target.closest('input[data-task-idx]');
  if (cb && cb.type === "checkbox") {
    e.preventDefault();
    const idx = parseInt(cb.dataset.taskIdx, 10);
    const a = activeFile();
    if (!a) return;
    let count = 0;
    const toggled = a.content.replace(/^(\s*[-*+] )\[([ xX])\]/gm, (m, prefix, state) => {
      if (count++ === idx) return prefix + (state.trim() === "" ? "[x]" : "[ ]");
      return m;
    });
    if (toggled === a.content) return;
    snapshotBefore(a);
    a.content = toggled;
    a.dirty = true;
    pushHistory(a, { force: true });
    const ta = document.getElementById("editor-area");
    if (ta) ta.value = toggled;
    scheduleHighlight();
    onAfterEdit();
  }
});

// Toggle the task-list status of the source line under the caret. Works both
// on already-task lines (flips `[ ]` ↔ `[x]`) and on bullet items (turns the
// `- foo` into `- [ ] foo`). Bound to Ctrl+Enter from the SHORTCUTS table.
function toggleTaskOnCurrentLine() {
  const ta = document.getElementById("editor-area");
  if (!ta) return;
  const a = activeFile();
  if (!a) return;
  const value = ta.value;
  const lineStart = value.lastIndexOf("\n", ta.selectionStart - 1) + 1;
  const lineEndRaw = value.indexOf("\n", ta.selectionStart);
  const lineEnd = lineEndRaw === -1 ? value.length : lineEndRaw;
  const line = value.slice(lineStart, lineEnd);
  // Already a task → flip.
  const m1 = line.match(/^(\s*[-*+]\s+)\[([ xX])\](\s+.*)$/);
  if (m1) {
    const next = m1[1] + "[" + (m1[2] === " " ? "x" : " ") + "]" + m1[3];
    ta.setSelectionRange(lineStart, lineEnd);
    document.execCommand("insertText", false, next);
    flushEdit(ta);
    return;
  }
  // Plain bullet → promote to task.
  const m2 = line.match(/^(\s*[-*+]\s+)(.*)$/);
  if (m2) {
    const next = m2[1] + "[ ] " + m2[2];
    ta.setSelectionRange(lineStart, lineEnd);
    document.execCommand("insertText", false, next);
    flushEdit(ta);
    return;
  }
  // Otherwise prepend a fresh task at the line's indent.
  const indent = (line.match(/^\s*/) || [""])[0];
  ta.setSelectionRange(lineStart, lineEnd);
  document.execCommand("insertText", false, indent + "- [ ] " + line.slice(indent.length));
  flushEdit(ta);
}

function moveCompletedTasksToBottom() {
  const a = activeFile();
  if (!a) return;
  const lines = a.content.split("\n");
  const completed = [];
  const remaining = [];
  let inFence = false;
  for (const ln of lines) {
    if (/^```/.test(ln)) { inFence = !inFence; remaining.push(ln); continue; }
    if (!inFence && /^\s*[-*+]\s+\[[xX]\]\s/.test(ln)) completed.push(ln);
    else remaining.push(ln);
  }
  if (!completed.length) { showWlToast("No completed tasks."); return; }
  const sep = remaining[remaining.length - 1] === "" ? "" : "\n";
  snapshotBefore(a);
  a.content = remaining.join("\n") + sep + "\n## Done\n\n" + completed.join("\n") + "\n";
  a.dirty = true;
  const ta = document.getElementById("editor-area");
  if (ta) ta.value = a.content;
  scheduleHighlight();
  schedulePreviewRender();
  showWlToast(`Moved ${completed.length} completed task${completed.length === 1 ? "" : "s"} to "## Done".`);
}

// Find citation references in the source. Matches `@key`, `[@key]`, and
// `[@key1; @key2]`. Skips fenced code, raw HTML, and email-like patterns.
function citationReferencesIn(src) {
  const out = [];
  let inFence = false;
  const lines = src.split("\n");
  let offset = 0;
  for (const ln of lines) {
    if (/^```/.test(ln)) { inFence = !inFence; offset += ln.length + 1; continue; }
    if (!inFence) {
      const re = /(^|[^A-Za-z0-9_])@([A-Za-z][A-Za-z0-9_:\-]*)/g;
      let m;
      while ((m = re.exec(ln))) {
        out.push({ key: m[2], lineIdx: offset, lineNo: lines.indexOf(ln) + 1 /* approximate */ });
      }
    }
    offset += ln.length + 1;
  }
  return out;
}

function countCitations(src) {
  const refs = citationReferencesIn(src);
  let unknown = 0;
  const seen = new Set();
  for (const r of refs) {
    if (!__bibByKey.has(r.key)) unknown++;
    seen.add(r.key);
  }
  return { total: refs.length, unique: seen.size, unknown };
}

function countTasks(src) {
  let total = 0, done = 0;
  let inFence = false;
  for (const ln of src.split("\n")) {
    if (/^```/.test(ln)) { inFence = !inFence; continue; }
    if (inFence) continue;
    const m = ln.match(/^\s*[-*+]\s+\[([ xX])\]/);
    if (!m) continue;
    total++;
    if (m[1].toLowerCase() === "x") done++;
  }
  return { total, done };
}

// Toggle a preview-rendered task-list checkbox by editing the matching source line.
function handleTaskCheckboxClick(cb) {
  const a = activeFile();
  if (!a) return;
  // Find this checkbox's index among all preview task-list checkboxes.
  const all = Array.from(document.querySelectorAll('.reader-inner input[type="checkbox"]'));
  const idx = all.indexOf(cb);
  if (idx === -1) return;
  // Walk the source for the same N-th task-list line.
  const lines = a.content.split("\n");
  let seen = 0;
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/^(\s*[-*+]\s+)\[([ xX])\](\s+.*)$/);
    if (!m) continue;
    if (seen === idx) {
      const next = m[2] === " " ? "x" : " ";
      snapshotBefore(a);
      lines[i] = m[1] + "[" + next + "]" + m[3];
      a.content = lines.join("\n");
      a.dirty = true;
      const ta = document.getElementById("editor-area");
      if (ta) ta.value = a.content;
      scheduleHighlight();
      schedulePreviewRender();
      onAfterEdit();
      return;
    }
    seen++;
  }
}

// ---------- Navigation history (heading clicks / palette jumps) ----------
function pushNavHistory(entry) {
  const a = activeFile();
  if (!a) return;
  const reader = document.querySelector(".reader");
  const e = entry || {
    fileId: a.id,
    path: a.path,
    mode: state.mode,
    scroll: reader ? reader.scrollTop : 0,
  };
  state.navHistory.push(e);
  if (state.navHistory.length > 50) state.navHistory.shift();
  state.navFuture = [];
}
function navBack() {
  if (!state.navHistory.length) return;
  const cur = {
    fileId: state.activeId,
    path: activeFile() && activeFile().path,
    mode: state.mode,
    scroll: (document.querySelector(".reader") || {}).scrollTop || 0,
  };
  state.navFuture.push(cur);
  const prev = state.navHistory.pop();
  applyNavEntry(prev);
}
function navForward() {
  if (!state.navFuture.length) return;
  const cur = {
    fileId: state.activeId,
    path: activeFile() && activeFile().path,
    mode: state.mode,
    scroll: (document.querySelector(".reader") || {}).scrollTop || 0,
  };
  state.navHistory.push(cur);
  const next = state.navFuture.pop();
  applyNavEntry(next);
}
function applyNavEntry(entry) {
  if (!entry) return;
  const f = state.files.find(x => x.id === entry.fileId)
        || (entry.path && state.files.find(x => x.path === entry.path));
  if (f) setActive(f.id);
  if (entry.mode) setMode(entry.mode);
  requestAnimationFrame(() => {
    const reader = document.querySelector(".reader");
    if (reader && typeof entry.scroll === "number") reader.scrollTop = entry.scroll;
  });
}

// Find bar
let __findHighlightTimer = null;
els.findInput.addEventListener("input", (e) => {
  state.findText = e.target.value;
  autoResizeFindTextarea(e.target);
  clearTimeout(__findHighlightTimer);
  __findHighlightTimer = setTimeout(highlightFind, 50);
  saveSessionThrottled();
});

// Keyboard
// =====================================================================
// KEYBOARD SHORTCUTS
// =====================================================================
//
// `Mod` = Ctrl on Linux/Windows, Cmd on macOS.
// Single source of truth: the SHORTCUTS table — handler reads it, the
// palette renders the chip from the same row.
// =====================================================================

const IS_MAC = /Mac|iPod|iPhone|iPad/.test(navigator.platform || "");
const MOD_LABEL = IS_MAC ? "⌘" : "Ctrl";

const SHORTCUTS = [
  { combo: "Mod+Z",         cmdId: "undo",           label: "Undo",                   run: () => undo() },
  { combo: "Mod+Shift+Z",   cmdId: "redo",           label: "Redo",                   run: () => redo() },
  { combo: "Mod+Y",         cmdId: "redo",           label: "Redo",                   run: () => redo() },
  { combo: "Mod+1",         cmdId: "view",           label: "Mode: View",             run: () => setMode("view") },
  { combo: "Mod+2",         cmdId: "split",          label: "Mode: Split",            run: () => setMode("split") },
  { combo: "Mod+3",         cmdId: "edit",           label: "Mode: Edit",             run: () => setMode("edit") },
  { combo: "Mod+4",         cmdId: "lens",           label: "Mode: Lens",             run: () => setMode("lens") },
  { combo: "Mod+5",         cmdId: "review-mode",    label: "Mode: Review",           run: () => setMode("review") },
  { combo: "Mod+B",         cmdId: "fmt-bold",       label: "Bold",                   run: () => wrapSelection("**", "**") },
  { combo: "Mod+Shift+B",   cmdId: "tog-sidebar",    label: "Toggle sidebar",         run: () => setTweak("showSidebar", !state.settings.showSidebar) },
  { combo: "Mod+\\",        cmdId: "tog-outline",    label: "Toggle outline",         run: () => setTweak("showOutline", !state.settings.showOutline) },
  { combo: "Mod+/",         cmdId: "tog-chrome",     label: "Toggle chrome",          run: () => setTweak("showChrome",  !state.settings.showChrome) },
  { combo: "Mod+Shift+F",  cmdId: "tog-focus",      label: "Toggle focus mode",      run: () => setTweak("focusMode", !state.settings.focusMode) },
  { combo: "Mod+F",         cmdId: "find",           label: "Find",                   run: () => toggleFind() },
  { combo: "Mod+O",         cmdId: "open",           label: "Open file",              run: () => openFileDialog() },
  { combo: "Mod+Shift+O",   cmdId: "open-folder",    label: "Open folder",            run: () => openFolderDialog() },
  { combo: "Mod+S",         cmdId: "save",           label: "Save",                   run: () => saveActive() },
  { combo: "Mod+Shift+S",   cmdId: "save-as",        label: "Save As",                run: () => saveAs() },
  { combo: "Mod+N",         cmdId: "new",            label: "New file",               run: () => createBlank() },
  { combo: "Mod+W",         cmdId: "close",          label: "Close tab",              run: () => state.activeId && closeTab(state.activeId) },
  { combo: "Mod+Shift+T",   cmdId: "reopen-closed",  label: "Reopen closed tab",      run: () => reopenClosedTab() },
  { combo: "Alt+Left",      cmdId: "nav-back",       label: "Navigate back",          run: () => navBack() },
  { combo: "Alt+Right",     cmdId: "nav-forward",    label: "Navigate forward",       run: () => navForward() },
  { combo: "Mod+Enter",     cmdId: "toggle-task",    label: "Toggle task on current line", run: () => toggleTaskOnCurrentLine() },
  { combo: "Mod+,",         cmdId: "settings",         label: "Settings panel",           run: () => toggleSettings() },
  { combo: "Mod+P",         cmdId: "print",          label: "Print / Export PDF",     run: () => printDocument() },
  { combo: "Mod+Shift+P",   cmdId: "palette",        label: "Command palette",        run: () => togglePalette() },
  { combo: "Mod+.",         cmdId: "palette-dot",    label: "Command palette",        run: () => togglePalette() },
  { combo: "Mod+Shift+E",   cmdId: "switcher",       label: "Quick file switcher",    run: () => toggleSwitcher() },
  { combo: "Mod+Shift+L",   cmdId: "lint",           label: "Lint panel",             run: () => toggleLintPanel() },
  { combo: "Mod+Shift+G",   cmdId: "gsearch",        label: "Folder search",          run: () => toggleGSearch() },
  { combo: "Mod+=",         cmdId: "size-up",        label: "Increase body size",     run: () => setTweak("bodySize", Math.min(22, state.settings.bodySize + 1)) },
  { combo: "Mod++",         cmdId: "size-up",        label: "Increase body size",     run: () => setTweak("bodySize", Math.min(22, state.settings.bodySize + 1)) },
  { combo: "Mod+-",         cmdId: "size-down",      label: "Decrease body size",     run: () => setTweak("bodySize", Math.max(13, state.settings.bodySize - 1)) },
  { combo: "Mod+0",         cmdId: "size-reset",     label: "Reset body size (16px)", run: () => setTweak("bodySize", 16) },
  { combo: "Mod+Tab",       cmdId: "tab-next",       label: "Next tab",               run: () => cycleTab(+1) },
  { combo: "Mod+Shift+Tab", cmdId: "tab-prev",       label: "Previous tab",           run: () => cycleTab(-1) },
  { combo: "Mod+I",         cmdId: "fmt-italic",     label: "Italic",                 run: () => wrapSelection("*", "*") },
  { combo: "Mod+Shift+D",   cmdId: "daily-note",     label: "Open daily note",        run: () => openDailyNote() },
  { combo: "Alt+F",         cmdId: "focus-formatbar",    label: "Focus formatting toolbar",    run: () => focusFormatbar() },
  { combo: "Mod+Shift+M",   cmdId: "critic-toggle",      label: "Toggle markup/clean view",    run: () => toggleCriticMode() },
  { combo: "Ctrl+Shift+/",  cmdId: "critic-comment",     label: "Insert review comment",       run: () => insertCriticComment() },
  { combo: "Mod+Shift+A",   cmdId: "tog-annotations",    label: "Toggle annotations panel",    run: () => setTweak("showAnnotations", !state.settings.showAnnotations) },
];

function shortcutFor(cmdId) {
  const combo = effectiveComboFor(cmdId);
  return combo ? formatCombo(combo) : "";
}

// Resolve the active combo for a cmdId: override (if any) wins, otherwise the
// first SHORTCUTS row that names this cmdId. Returns "" when nothing matches.
function effectiveComboFor(cmdId) {
  const over = state.settings && state.settings.shortcutOverrides;
  if (over && Object.prototype.hasOwnProperty.call(over, cmdId) && over[cmdId]) {
    return over[cmdId];
  }
  const s = SHORTCUTS.find(x => x.cmdId === cmdId);
  return s ? s.combo : "";
}

// List of unique cmdIds, in SHORTCUTS-declaration order. Used by the Settings
// UI to render one row per cmdId (collapsing aliases like Mod+P / Mod+Shift+P).
function uniqueShortcutCmdIds() {
  const seen = new Set();
  const out = [];
  for (const s of SHORTCUTS) {
    if (seen.has(s.cmdId)) continue;
    seen.add(s.cmdId);
    out.push(s.cmdId);
  }
  return out;
}

// Find other cmdIds whose effective combo collides with `combo`. Excludes
// `selfCmdId`. Used to surface inline collision warnings in the Keyboard UI.
function collisionsFor(combo, selfCmdId) {
  if (!combo) return [];
  const hits = [];
  for (const cid of uniqueShortcutCmdIds()) {
    if (cid === selfCmdId) continue;
    if (effectiveComboFor(cid) === combo) hits.push(cid);
  }
  return hits;
}

// Human-readable label for a cmdId (first match in SHORTCUTS).
function labelForCmdId(cmdId) {
  const s = SHORTCUTS.find(x => x.cmdId === cmdId);
  return s ? s.label : cmdId;
}

function cycleTab(dir) {
  if (!state.openTabs.length) return;
  const idx = Math.max(0, state.openTabs.indexOf(state.activeId));
  const next = (idx + dir + state.openTabs.length) % state.openTabs.length;
  setActive(state.openTabs[next]);
}

// Parse a real keydown event into a normalised "Mod+...+key" string we can
// match against the SHORTCUTS table.
function shortcutKey(e) {
  const parts = [];
  if (e.metaKey || e.ctrlKey) parts.push("Mod");
  if (e.altKey) parts.push("Alt");
  if (e.shiftKey) parts.push("Shift");
  // Normalise printable keys: e.key is the layout-correct value; we lowercase
  // ASCII letters but keep punctuation as-is.
  let k = e.key;
  if (/^[a-zA-Z]$/.test(k)) k = k.toUpperCase();
  if (k === " ") k = "Space";
  parts.push(k);
  return parts.join("+");
}

function formatCombo(combo) {
  return combo.replace(/Mod/g, MOD_LABEL);
}

window.addEventListener("keydown", (e) => {
  // Escape closes overlays first.
  if (e.key === "Escape") {
    if (__swOpen)                { toggleSwitcher(false); return; }
    if (__gsOpen)                { toggleGSearch(false); return; }
    if (__palOpen)               { togglePalette(false); return; }
    if (state.settingsOpen)      { toggleSettings(false); return; }
    if (state.shareOpen)         { toggleShare(false); return; }
    if (state.findOpen)          { toggleFind(false); return; }
    return;
  }

  const mod = e.metaKey || e.ctrlKey;
  if (!mod) return;

  if (__swOpen) {
    if ((e.key === "e" || e.key === "E") && mod && e.shiftKey) {
      toggleSwitcher(false);
      e.preventDefault();
    }
    return;
  }

  if (__gsOpen) {
    if ((e.key === "g" || e.key === "G") && mod && e.shiftKey) {
      toggleGSearch(false);
      e.preventDefault();
    }
    return;
  }

  // When the command palette is open, only Mod+Shift+P closes it.
  // Everything else is suppressed so the user can search freely.
  if (__palOpen) {
    if ((e.key === "p" || e.key === "P") && mod && e.shiftKey) {
      togglePalette(false);
      e.preventDefault();
    }
    return;
  }

  const key = shortcutKey(e);
  const over = state.settings && state.settings.shortcutOverrides || {};
  for (const s of SHORTCUTS) {
    // If this cmdId has an override, its default combos are inert; the
    // override matches once (on the first SHORTCUTS row that declares it).
    if (Object.prototype.hasOwnProperty.call(over, s.cmdId) && over[s.cmdId]) {
      if (over[s.cmdId] === key && SHORTCUTS.find(x => x.cmdId === s.cmdId) === s) {
        e.preventDefault();
        s.run();
        return;
      }
      continue;
    }
    if (s.combo === key) {
      e.preventDefault();
      s.run();
      return;
    }
  }
});

// Palette wiring
(function wirePalette() {
  const ov = document.getElementById("palette-overlay");
  const inp = document.getElementById("palette-input");
  const list = document.getElementById("palette-list");
  ov.addEventListener("click", (e) => {
    if (e.target === ov) togglePalette(false);
  });
  inp.addEventListener("input", () => renderPalette(inp.value));
  inp.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown") { e.preventDefault(); __palIndex = Math.min(__palFiltered.length - 1, __palIndex + 1); renderPalette(inp.value); }
    else if (e.key === "ArrowUp") { e.preventDefault(); __palIndex = Math.max(0, __palIndex - 1); renderPalette(inp.value); }
    else if (e.key === "Enter") {
      e.preventDefault();
      const cmd = __palFiltered[__palIndex];
      if (!cmd || cmd._disabled) return;
      togglePalette(false);
      runPaletteCommand(cmd);
    } else if (e.key === "Escape") {
      togglePalette(false);
    }
  });
  list.addEventListener("click", (e) => {
    const row = e.target.closest("[data-pal]");
    if (!row) return;
    const cmd = __palFiltered[+row.dataset.pal];
    if (!cmd || cmd._disabled) return;
    togglePalette(false);
    runPaletteCommand(cmd);
  });
})();

function runPaletteCommand(cmd) {
  try { cmd.run(); }
  finally {
    // Track MRU: move to front, cap to 12.
    const r = (state.settings.paletteRecent || []).filter(id => id !== cmd.id);
    r.unshift(cmd.id);
    state.settings.paletteRecent = r.slice(0, 12);
    state.settings.paletteRecentQuery = (els.paletteInput && els.paletteInput.value) || "";
    saveSettings();
  }
}

// ---------- Actions ----------
function setMode(m) {
  if (state.mode === m) return;
  saveScrollPos();
  if (m !== "edit") hideMermaidLivePanel();
  state.mode = m;
  // Review mode forces markup view and opens the annotations panel.
  if (m === "review") {
    state.criticMode = "markup";
    if (!state.settings.showAnnotations) setTweak("showAnnotations", true);
  }
  const a = activeFile();
  if (a && a.path) writeTabState(a, { mode: m });
  renderContent();
  renderTabs();
  renderAnnotations();
  applySettings();
  attachScrollSync();
  applyTypewriter();
  applyFocusMode();
  restoreScrollPos();
  // Replace controls only make sense when there's a textarea.
  if (state.findOpen) toggleFind(true);
  saveSessionThrottled();
}

function setActive(id) {
  if (state.activeId === id) return;
  saveScrollPos();
  state.activeId = id;
  if (!state.openTabs.includes(id)) state.openTabs.push(id);
  state.activeHeading = null;
  resetSessionState();
  // Apply per-file mode override (only when explicitly saved for that file).
  const f = activeFile();
  if (f && f.path) {
    const st = readTabState(f);
    if (st && st.mode && st.mode !== state.mode &&
        (st.mode === "view" || st.mode === "split" || st.mode === "edit")) {
      state.mode = st.mode;
    }
  }
  // If the newly active file contains CriticMarkup and the setting is on,
  // default to markup view.
  if (f && state.settings.criticAutoMarkup && hasCriticMarkup(f.content)) {
    state.criticMode = "markup";
  }
  renderAll();
  watchActive();
  attachScrollSync();
  restoreScrollPos();
  saveSessionThrottled();
}

async function closeTab(id) {
  const f = state.files.find(x => x.id === id);
  if (f && f.pinned) return;
  if (f && f.dirty && !f.ephemeral) {
    const choice = await showDialog(
      `<strong>"${escapeHtml(f.name)}"</strong> has unsaved changes. What would you like to do?`,
      ["Save", "Discard", "Cancel"]
    );
    if (choice === 2 || choice === null) return; // Cancel
    if (choice === 0) { // Save
      await saveActive();
      if (f.dirty) return; // user cancelled the save dialog
    }
    // choice === 1: Discard — fall through
  }
  state.openTabs = state.openTabs.filter(t => t !== id);
  if (state.activeId === id) {
    state.activeId = state.openTabs[state.openTabs.length - 1] || null;
  }
  // Remember the closed path so "Reopen Closed Tab" (batch 4) can pop it back.
  if (f && f.path) {
    state.closedTabStack.push({ path: f.path, name: f.name });
    if (state.closedTabStack.length > 20) state.closedTabStack.shift();
  }
  // Drop unsaved-without-path files when closed.
  if (f && !state.openTabs.includes(id) && !f.path) {
    state.files = state.files.filter(x => x.id !== id);
  }
  renderAll();
  saveSessionThrottled();
}

function createBlank() {
  const f = newFile({ name: "Untitled.md", content: "" });
  state.files.push(f);
  state.openTabs.push(f.id);
  state.activeId = f.id;
  state.mode = "edit";
  resetSessionState();
  renderAll();
  const ta = document.getElementById("editor-area");
  if (ta) ta.focus();
}

function toggleSettings(force) {
  const wasOpen = state.settingsOpen;
  state.settingsOpen = (typeof force === "boolean") ? force : !state.settingsOpen;
  if (state.settingsOpen && !wasOpen) {
    _settingsOpener = document.activeElement;
    renderSettings();
    if (_settingsTrapCleanup) _settingsTrapCleanup();
    _settingsTrapCleanup = _trapFocus(els.settingsPanel);
    _openPanel(els.settingsPanel, _settingsOpener);
  } else if (!state.settingsOpen && wasOpen) {
    if (_settingsTrapCleanup) { _settingsTrapCleanup(); _settingsTrapCleanup = null; }
    // Drop any in-progress shortcut capture so it doesn't leak across sessions.
    state._shortcutCapture = null;
    _closePanel(els.settingsPanel, _settingsOpener);
    renderSettings();
  } else {
    renderSettings();
  }
}

// ---------- Share panel ----------

let _shareTrapCleanup = null;
let _shareOpener = null;

function toggleShare(force) {
  const wasOpen = state.shareOpen;
  state.shareOpen = (typeof force === "boolean") ? force : !state.shareOpen;
  if (state.shareOpen && state.settingsOpen) toggleSettings(false);
  if (state.shareOpen && !wasOpen) {
    _shareOpener = document.activeElement;
    renderSharePanel();
    if (_shareTrapCleanup) _shareTrapCleanup();
    _shareTrapCleanup = _trapFocus(els.sharePanel);
    _openPanel(els.sharePanel, _shareOpener);
    startLocalPeerPolling();
  } else if (!state.shareOpen && wasOpen) {
    if (_shareTrapCleanup) { _shareTrapCleanup(); _shareTrapCleanup = null; }
    _closePanel(els.sharePanel, _shareOpener);
    stopLocalPeerPolling();
    renderSharePanel();
  } else {
    renderSharePanel();
  }
}

// Poll the Rust side for mDNS-discovered LAN peers while the share panel is
// visible. Refreshes the rendered list in place; only re-renders the panel
// when the set of peers changes to avoid clobbering input focus.
function startLocalPeerPolling() {
  if (!invoke) return;
  if (!state.sharing.enabled) return;
  if (state.sharing._localPeersTimer) return;
  const tick = async () => {
    try {
      const peers = await invoke("list_local_peers");
      const before = JSON.stringify(state.sharing.localPeers || []);
      const after  = JSON.stringify(peers || []);
      state.sharing.localPeers = peers || [];
      if (state.shareOpen && before !== after) {
        // Re-render just the local-peers section to preserve focus on
        // the ticket input / display name input.
        const root = document.getElementById("share-local-peers");
        if (root) {
          const lp = state.sharing.localPeers;
          root.innerHTML = (!lp || lp.length === 0)
            ? `<div style="font-size:11.5px;color:var(--t-fg-3)">Scanning the local network…</div>`
            : lp.map(p => `
                <div class="share-block-row" data-local-peer-id="${esc(p.node_id)}" title="Click to pre-fill the Receive field">
                  <span class="share-block-name">${esc(p.display_name || p.node_id.slice(0,8))}</span>
                  <span class="share-block-id">${esc(p.node_id.slice(0,8))}…</span>
                  <span style="font-size:11px;color:var(--t-fg-3)">${
                    (p.addresses && p.addresses.length) ? esc(p.addresses[0]) : ""
                  }</span>
                </div>
              `).join("");
        }
      }
    } catch (_) { /* ignore — feature may be off or transient mdns error */ }
  };
  tick();
  state.sharing._localPeersTimer = setInterval(tick, 3000);
}

function stopLocalPeerPolling() {
  if (state.sharing._localPeersTimer) {
    clearInterval(state.sharing._localPeersTimer);
    state.sharing._localPeersTimer = null;
  }
}

function renderSharePanel() {
  els.sharePanel.classList.toggle("open", state.shareOpen);
  els.shareOverlay.classList.toggle("open", state.shareOpen);
  if (!state.shareOpen) return;

  const { enabled, identity, sendStatus, isReceiving, receiveError, pendingRequest, blockList, localPeers } = state.sharing;

  if (!enabled) {
    els.shareBody.innerHTML = `<div class="share-disabled-note">
      Sharing is not enabled in this build.<br>
      Rebuild with <code>--features sharing</code> to activate P2P document transfer.
    </div>`;
    return;
  }

  const displayName = identity ? (identity.display_name || identity.pet_name) : "…";
  const petName     = identity ? identity.pet_name : "…";
  const fullId      = identity ? identity.endpoint_id : "";

  // ── Connection request banner ─────────────────────────────────────────────
  const connReqHtml = pendingRequest ? `
    <div class="share-conn-request">
      <div class="share-conn-request-title">${icon("share", 13)} Incoming connection</div>
      <div class="share-conn-request-peer">
        <span class="share-pet-name">${esc(pendingRequest.pet_name)}</span>
        <span class="share-id-text">${esc(pendingRequest.peer_id_short)}…</span>
      </div>
      <div style="font-size:11.5px;color:var(--t-fg-2);margin-bottom:10px">
        This peer wants to receive your document.
      </div>
      <div class="share-conn-request-actions">
        <button class="share-btn" id="btn-conn-accept">${icon("check", 13)} Accept</button>
        <button class="share-btn-cancel" id="btn-conn-deny">Deny</button>
        <button class="share-btn-block" id="btn-conn-block">${icon("x", 13)} Block</button>
      </div>
    </div>
  ` : "";

  // ── Send status ───────────────────────────────────────────────────────────
  const sendStatusHtml = (() => {
    if (!sendStatus) return "";
    const cls = `share-status-box status-${sendStatus.status}`;
    let inner = "";
    if (sendStatus.status === "waiting") {
      inner = `<div>Waiting for a receiver to connect…</div>
        <div class="share-ticket-row">
          <span class="share-ticket-mono">${esc(sendStatus.ticket)}</span>
          <button class="share-copy-btn" id="btn-copy-ticket">${icon("copy", 12)} Copy</button>
        </div>
        <div style="font-size:11px;color:var(--t-fg-3)">Give this ID to the recipient — they paste it in the Receive field.</div>`;
    } else if (sendStatus.status === "connecting") {
      inner = `<div>Peer connecting…</div>`;
    } else if (sendStatus.status === "transferring") {
      inner = `<div>Sending document…</div>`;
    } else if (sendStatus.status === "done") {
      inner = `<div>${icon("check", 13)} Document sent successfully.</div>`;
    } else if (sendStatus.status === "error") {
      inner = `<div>Error: ${esc(sendStatus.message || "unknown error")}</div>`;
    } else if (sendStatus.status === "cancelled") {
      inner = `<div>Share cancelled.</div>`;
    }
    return `<div class="${cls}">${inner}</div>`;
  })();

  const isSending = sendStatus && ["waiting","connecting","transferring"].includes(sendStatus.status);

  // ── Receive status ────────────────────────────────────────────────────────
  const receiveStatusHtml = isReceiving
    ? `<div class="share-status-box status-waiting"><div>Waiting for sender to accept…</div></div>`
    : receiveError
      ? `<div class="share-status-box status-error"><div>${esc(receiveError)}</div></div>`
      : "";

  // ── Block list ────────────────────────────────────────────────────────────
  const blockListHtml = (() => {
    if (!blockList || blockList.length === 0) {
      return `<div style="font-size:11.5px;color:var(--t-fg-3)">No blocked peers.</div>`;
    }
    return blockList.map(p => `
      <div class="share-block-row" data-peer-id="${esc(p.peer_id)}">
        <span class="share-block-name">${esc(p.peer_name)}</span>
        <span class="share-block-id">${esc(p.peer_id.slice(0,8))}…</span>
        <button class="share-copy-btn" data-unblock="${esc(p.peer_id)}">Unblock</button>
      </div>
    `).join("");
  })();

  els.shareBody.innerHTML = `
    ${connReqHtml}

    <div class="share-section">
      <div class="share-section-title">Your Identity</div>
      <div class="share-identity-card">
        <div class="share-name-row">
          <span class="share-pet-name">${esc(displayName)}</span>
        </div>
        <input class="share-display-name-input" id="share-display-name"
          type="text"
          value="${esc(identity ? (identity.display_name || "") : "")}"
          placeholder="Display name (default: ${esc(petName)})" />
        <div class="share-id-row">
          <span class="share-id-text" title="${esc(fullId)}">${esc(fullId)}</span>
          <button class="share-copy-btn" id="btn-copy-id">${icon("copy", 12)} Copy ID</button>
        </div>
      </div>
    </div>

    <div class="share-section">
      <div class="share-section-title">Send Current Document</div>
      <div class="share-send-area">
        ${sendStatusHtml}
        ${isSending
          ? `<button class="share-btn-cancel" id="btn-share-cancel">Cancel</button>`
          : `<button class="share-btn" id="btn-share-send">${icon("send", 13)} Share Document</button>`
        }
      </div>
    </div>

    <div class="share-section">
      <div class="share-section-title">Receive a Document</div>
      <div class="share-receive-row">
        <input class="share-ticket-input" id="share-ticket-input"
          type="text" placeholder="Paste sender ID here…"
          value="${esc(state.sharing._pendingTicket || "")}" />
        <button class="share-btn" id="btn-share-receive" ${isReceiving ? "disabled" : ""}>${icon("download", 13)} Connect</button>
      </div>
      ${receiveStatusHtml}
    </div>

    <div class="share-section">
      <div class="share-section-title">Local Peers</div>
      <div id="share-local-peers">${
        (!localPeers || localPeers.length === 0)
          ? `<div style="font-size:11.5px;color:var(--t-fg-3)">Scanning the local network…</div>`
          : localPeers.map(p => `
              <div class="share-block-row" data-local-peer-id="${esc(p.node_id)}" title="Click to pre-fill the Receive field">
                <span class="share-block-name">${esc(p.display_name || p.node_id.slice(0,8))}</span>
                <span class="share-block-id">${esc(p.node_id.slice(0,8))}…</span>
                <span style="font-size:11px;color:var(--t-fg-3)">${
                  (p.addresses && p.addresses.length) ? esc(p.addresses[0]) : ""
                }</span>
              </div>
            `).join("")
      }</div>
    </div>

    <div class="share-section">
      <div class="share-section-title">Blocked Peers</div>
      <div id="share-block-list">${blockListHtml}</div>
    </div>
  `;

  // ── Wire events ───────────────────────────────────────────────────────────

  // Connection request
  document.getElementById("btn-conn-accept")?.addEventListener("click", async () => {
    if (!invoke || !pendingRequest) return;
    try { await invoke("accept_connection", { peerId: pendingRequest.peer_id }); } catch (_) {}
    state.sharing.pendingRequest = null;
    renderSharePanel();
  });
  document.getElementById("btn-conn-deny")?.addEventListener("click", async () => {
    if (!invoke || !pendingRequest) return;
    try { await invoke("deny_connection", { peerId: pendingRequest.peer_id, andBlock: false }); } catch (_) {}
    state.sharing.pendingRequest = null;
    renderSharePanel();
  });
  document.getElementById("btn-conn-block")?.addEventListener("click", async () => {
    if (!invoke || !pendingRequest) return;
    try { await invoke("deny_connection", { peerId: pendingRequest.peer_id, andBlock: true }); } catch (_) {}
    state.sharing.pendingRequest = null;
    await refreshBlockList();
    renderSharePanel();
  });

  // Identity
  document.getElementById("share-display-name").addEventListener("change", async (e) => {
    if (!invoke) return;
    const name = e.target.value.trim();
    try {
      await invoke("set_display_name", { name });
      if (state.sharing.identity) state.sharing.identity.display_name = name || null;
      renderSharePanel();
    } catch (err) { console.error("set_display_name failed:", err); }
  });

  document.getElementById("btn-copy-id").addEventListener("click", () => {
    navigator.clipboard.writeText(fullId).then(() => {
      const btn = document.getElementById("btn-copy-id");
      if (btn) { btn.classList.add("copied"); btn.innerHTML = `${icon("check", 12)} Copied!`; }
      setTimeout(() => { const b = document.getElementById("btn-copy-id"); if (b) { b.classList.remove("copied"); b.innerHTML = `${icon("copy", 12)} Copy ID`; } }, 1800);
    });
  });

  document.getElementById("btn-copy-ticket")?.addEventListener("click", () => {
    const ticket = sendStatus && sendStatus.ticket ? sendStatus.ticket : "";
    navigator.clipboard.writeText(ticket).then(() => {
      const btn = document.getElementById("btn-copy-ticket");
      if (btn) { btn.classList.add("copied"); btn.innerHTML = `${icon("check", 12)} Copied!`; }
      setTimeout(() => { const b = document.getElementById("btn-copy-ticket"); if (b) { b.classList.remove("copied"); b.innerHTML = `${icon("copy", 12)} Copy`; } }, 1800);
    });
  });

  // Send
  document.getElementById("btn-share-send")?.addEventListener("click", async () => {
    if (!invoke) return;
    const af = activeFile();
    if (!af) return;
    try {
      const ticket = await invoke("share_document_start", { content: af.content, filename: af.name });
      state.sharing.sendStatus = { status: "waiting", ticket, message: null };
      renderSharePanel();
    } catch (err) {
      state.sharing.sendStatus = { status: "error", ticket: null, message: String(err) };
      renderSharePanel();
    }
  });

  document.getElementById("btn-share-cancel")?.addEventListener("click", async () => {
    if (!invoke) return;
    try { await invoke("cancel_share"); } catch (_) {}
  });

  // Receive
  document.getElementById("share-ticket-input").addEventListener("input", (e) => {
    state.sharing._pendingTicket = e.target.value;
  });

  document.getElementById("btn-share-receive").addEventListener("click", async () => {
    if (!invoke) return;
    const ticket = document.getElementById("share-ticket-input").value.trim();
    if (!ticket) return;
    state.sharing.isReceiving = true;
    state.sharing.receiveError = null;
    renderSharePanel();
    try {
      const doc = await invoke("receive_document", { ticket });
      state.sharing.isReceiving = false;
      state.sharing._pendingTicket = "";
      const f = newFile({ name: doc.filename || "received.md", content: doc.content });
      state.files.push(f);
      state.openTabs.push(f.id);
      state.activeId = f.id;
      // Bind the live CRDT session to the new file. The share-session-started
      // event may arrive before or after this — we cover both cases by
      // pre-seeding here and updating in the listener.
      if (doc.session_id) {
        state.sharing.activeSession = {
          sessionId: doc.session_id,
          peerId: doc.sender_id,
          peerName: doc.sender_name,
          role: "receiver",
          fileId: f.id,
        };
      }
      toggleShare(false);
      renderAll();
    } catch (err) {
      state.sharing.isReceiving = false;
      state.sharing.receiveError = String(err);
      renderSharePanel();
    }
  });

  // Local peers — clicking a row pre-fills the Receive ticket.
  document.getElementById("share-local-peers")?.addEventListener("click", (e) => {
    const row = e.target.closest("[data-local-peer-id]");
    if (!row) return;
    const peerId = row.dataset.localPeerId;
    const input = document.getElementById("share-ticket-input");
    if (input) {
      input.value = peerId;
      input.focus();
      state.sharing._pendingTicket = peerId;
    }
  });

  // Block list — unblock buttons
  document.getElementById("share-block-list")?.addEventListener("click", async (e) => {
    const btn = e.target.closest("[data-unblock]");
    if (!btn || !invoke) return;
    const peerId = btn.dataset.unblock;
    try {
      await invoke("unblock_peer", { peerId });
      await refreshBlockList();
      renderSharePanel();
    } catch (err) { console.error("unblock_peer failed:", err); }
  });
}

async function refreshBlockList() {
  if (!invoke) return;
  try {
    state.sharing.blockList = await invoke("get_block_list");
  } catch (_) {}
}

// ---------- Live CRDT session helpers ----------
//
// MVP: one session at a time, attached to one open file. The session is
// established automatically after a successful share_document_start (sender)
// or receive_document (receiver) and torn down when the connection drops.
// No reconnect, no presence, no caret sync.
//
// `pushSessionEdit` is called on every editor input event. If the active
// file is the one bound to the live session, we send the full content over
// to Rust; Rust computes the diff against its last-known state and broadcasts
// CRDT ops. The `applyingRemote` flag short-circuits this during inbound
// edits so we don't echo the same change back.

function pushSessionEdit(file) {
  const s = state.sharing.activeSession;
  if (!s || !invoke) return;
  if (state.sharing.applyingRemote) return;
  if (file.id !== s.fileId) return;
  // Fire-and-forget — diff + broadcast happens in Rust.
  invoke("push_local_change", { sessionId: s.sessionId, newContent: file.content })
    .catch(err => console.warn("push_local_change failed:", err));
}

function applyRemoteEdit(sessionId, content) {
  const s = state.sharing.activeSession;
  if (!s || s.sessionId !== sessionId) return;
  const f = state.files.find(x => x.id === s.fileId);
  if (!f) return;
  if (f.content === content) return;

  state.sharing.applyingRemote = true;
  try {
    // Best-effort caret preservation: keep numeric offset within new length.
    let caret = null;
    const ta = document.getElementById("editor-area");
    if (ta && f.id === state.activeId) {
      caret = Math.min(ta.selectionStart, content.length);
    }
    f.content = content;
    f.dirty = true;
    if (f.id === state.activeId && ta) {
      ta.value = content;
      if (caret != null) {
        try { ta.setSelectionRange(caret, caret); } catch (_) {}
      }
      scheduleHighlight();
      onAfterEdit();
    }
  } finally {
    state.sharing.applyingRemote = false;
  }
}

async function endActiveSession() {
  const s = state.sharing.activeSession;
  if (!s || !invoke) return;
  try { await invoke("end_session", { sessionId: s.sessionId }); } catch (_) {}
  state.sharing.activeSession = null;
}

async function initSharing() {
  if (!invoke) return;
  try {
    const enabled = await invoke("sharing_enabled");
    state.sharing.enabled = enabled;
    const btn = document.getElementById("btn-share");
    if (btn) btn.style.display = enabled ? "" : "none";
    if (enabled) {
      const [identity, blockList] = await Promise.all([
        invoke("get_node_identity"),
        invoke("get_block_list"),
      ]);
      state.sharing.identity  = identity;
      state.sharing.blockList = blockList;
    }
  } catch (_) {
    state.sharing.enabled = false;
  }
}

// Probe for Pandoc once at boot. The Rust side caches the result, so this
// resolves to the same value for the lifetime of the process.
async function initPandoc() {
  if (!invoke) return;
  try {
    const v = await invoke("pandoc_check");
    state.pandocVersion = v || null;
  } catch (_) {
    state.pandocVersion = null;
  }
  // Re-render settings if the panel is already open so the row shows the
  // detected version instead of "checking…".
  if (state.settingsOpen) renderSettings();
}

// Pandoc-backed exports. Each one prompts for a save path, then shells out
// via the export_via_pandoc Rust command. CSS preferences only flow through
// for PDF (where pandoc can pass them to wkhtmltopdf); docx/odt use
// reference-doc patterns which we don't expose here.
async function exportViaPandoc(format) {
  if (!invoke) return;
  if (!state.pandocVersion) {
    showWlToast("Pandoc not detected on PATH. Install pandoc to enable this export.");
    return;
  }
  const a = activeFile();
  if (!a) { showWlToast("Open a document first"); return; }
  const baseName = (a.name || "document").replace(/\.md$/i, "");
  const ext = format === "pdf" ? "pdf" : format === "docx" ? "docx" : "odt";
  try {
    const path = await invoke("pick_save_path", { defaultName: baseName + "." + ext });
    if (!path) return;

    const extraArgs = [];
    if (format === "pdf") {
      const userCss = await resolveExportCss();
      if (userCss && userCss.trim()) {
        // Write the user CSS to a sibling temp file so pandoc can --css it.
        // Pandoc only honours --css when emitting HTML-backed PDFs
        // (wkhtmltopdf); xelatex ignores it, which is fine.
        try {
          const cssTmp = path + ".simplemark.css";
          await invoke("save_file", { path: cssTmp, content: userCss });
          extraArgs.push("--css", cssTmp);
        } catch (_) { /* non-fatal: export without CSS */ }
      }
    }

    await invoke("export_via_pandoc", {
      inputMarkdown: a.content || "",
      outputPath: path,
      format,
      extraArgs,
    });
    showWlToast("Exported to " + path.split(/[\\/]/).pop());
  } catch (err) {
    showWlToast("Pandoc export failed: " + err);
  }
}

function toggleFind(force) {
  state.findOpen = (typeof force === "boolean") ? force : !state.findOpen;
  els.findbar.style.display = state.findOpen ? "flex" : "none";
  // Only show replace controls when there's a textarea to operate on.
  const hasEditor = state.mode === "edit" || state.mode === "split";
  els.findbar.classList.toggle("with-replace", state.findOpen && hasEditor);
  renderTabs();
  if (state.findOpen) {
    // Prefill from selection if any, else fall back to last query.
    const ta = document.getElementById("editor-area");
    if (ta && ta.selectionStart !== ta.selectionEnd) {
      const sel = ta.value.slice(ta.selectionStart, ta.selectionEnd);
      if (sel && !sel.includes("\n")) state.findText = sel;
    }
    els.findInput.value = state.findText || "";
    autoResizeFindTextarea(els.findInput);
    els.findInput.focus();
    els.findInput.select();
    const _syncFindBtn = (id, val) => { const el = document.getElementById(id); if (el) { el.classList.toggle("active", val); el.setAttribute("aria-pressed", String(val)); } };
    _syncFindBtn("btn-find-regex", state.findRegex);
    _syncFindBtn("btn-find-case",  state.findCase);
    _syncFindBtn("btn-find-whole", state.findWhole);
    els.findbar.classList.toggle("regex-mode", state.findRegex);
    if (state.findText) highlightFind();
  }
  else {
    clearFindHighlights();
    els.findCount.textContent = "—";
    // Return focus to the editor so typing continues naturally.
    const ta = document.getElementById("editor-area");
    if (ta) {
      try { ta.focus({ preventScroll: true }); } catch (_) { ta.focus(); }
    }
  }
  saveSessionThrottled();
}

// ---------- Find / Replace in edit-mode textarea ----------
function buildFindRegex() {
  const needle = state.findText;
  if (!needle) return null;
  try {
    let pattern = state.findRegex
      ? needle
      : needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    if (state.findWhole && !state.findRegex) pattern = "\\b" + pattern + "\\b";
    const flags = state.findCase ? "g" : "gi";
    const re = new RegExp(pattern, flags);
    els.findbar.classList.remove("regex-invalid");
    return re;
  } catch (_) {
    els.findbar.classList.add("regex-invalid");
    return null;
  }
}

function autoResizeFindTextarea(ta) {
  ta.style.height = "auto";
  ta.style.height = Math.min(ta.scrollHeight, 80) + "px";
}

// Collect all regex matches in text as an array of {index, end, text}.
function collectMatches(text, re) {
  re.lastIndex = 0;
  const matches = [];
  let m;
  while ((m = re.exec(text)) !== null) {
    matches.push({ index: m.index, end: m.index + m[0].length, text: m[0] });
    if (m[0].length === 0) re.lastIndex++; // prevent infinite loop on zero-width match
  }
  return matches;
}

// Build the find highlight overlay inside the editor textarea's .hl-wrap.
function updateEditorFindLayer(matches, activeIdx) {
  const layer = document.getElementById("find-highlight-layer");
  if (!layer) return;
  const ta = document.getElementById("editor-area");
  if (!ta) { layer.innerHTML = ""; return; }
  if (!matches || matches.length === 0) { layer.innerHTML = ""; return; }

  const text = ta.value;
  const frag = document.createDocumentFragment();
  let last = 0;

  matches.forEach((match, idx) => {
    if (match.index > last) {
      frag.appendChild(document.createTextNode(text.slice(last, match.index)));
    }
    const span = document.createElement("span");
    span.className = idx === activeIdx ? "find-hit find-active" : "find-hit";
    span.textContent = match.text;
    frag.appendChild(span);
    last = match.end;
  });

  if (last < text.length) {
    frag.appendChild(document.createTextNode(text.slice(last)));
  }

  layer.innerHTML = "";
  layer.appendChild(frag);

  // Mirror word-wrap mode from textarea.
  layer.style.whiteSpace = ta.style.whiteSpace || "pre-wrap";
}

function findNext(reverse = false) {
  const ta = document.getElementById("editor-area");

  // View mode: navigate through highlighted marks in the reader.
  if (!ta) {
    const hits = Array.from(document.querySelectorAll("mark.__find_hit"));
    if (!hits.length) return;
    const curIdx = hits.findIndex(h => h.classList.contains("__find_active"));
    let next;
    if (curIdx === -1) {
      next = reverse ? hits.length - 1 : 0;
    } else {
      next = reverse
        ? (curIdx - 1 + hits.length) % hits.length
        : (curIdx + 1) % hits.length;
    }
    hits.forEach(h => h.classList.remove("__find_active"));
    const target = hits[next];
    target.classList.add("__find_active");
    target.scrollIntoView({ block: "center", behavior: "smooth" });
    els.findCount.textContent = `${next + 1} / ${hits.length}`;
    return;
  }

  // Edit / split mode: collect all matches, then jump to adjacent one.
  const re = buildFindRegex();
  if (!re) return;
  const text = ta.value;
  const allMatches = collectMatches(text, re);
  if (!allMatches.length) { els.findCount.textContent = "0"; return; }

  // Find which match to jump to.
  let nextIdx;
  if (reverse) {
    // Last match ending before current selection start.
    nextIdx = -1;
    for (let i = allMatches.length - 1; i >= 0; i--) {
      if (allMatches[i].end <= ta.selectionStart) { nextIdx = i; break; }
    }
    if (nextIdx === -1) nextIdx = allMatches.length - 1; // wrap
  } else {
    // First match starting at or after current selection end.
    nextIdx = -1;
    for (let i = 0; i < allMatches.length; i++) {
      if (allMatches[i].index >= ta.selectionEnd) { nextIdx = i; break; }
    }
    if (nextIdx === -1) nextIdx = 0; // wrap
  }

  const hit = allMatches[nextIdx];
  ta.focus();
  ta.setSelectionRange(hit.index, hit.end);

  // Scroll editor pane to the match.
  const before = text.slice(0, hit.index);
  const lh = parseFloat(getComputedStyle(ta).lineHeight) || 20;
  const line = (before.match(/\n/g) || []).length;
  const editor = ta.closest(".editor");
  if (editor) editor.scrollTo({ top: Math.max(0, ta.offsetTop + line * lh - editor.clientHeight / 2) });

  // Update highlight layer and counter.
  updateEditorFindLayer(allMatches, nextIdx);
  els.findCount.textContent = `${nextIdx + 1} / ${allMatches.length}`;
}

function replaceOnce() {
  const ta = document.getElementById("editor-area");
  const a = activeFile();
  if (!ta || !a) return;
  const repl = els.replaceInput.value;
  const selected = ta.value.slice(ta.selectionStart, ta.selectionEnd);
  const needle = state.findText;
  if (!needle) return;
  // If the current selection IS the active match, replace it; otherwise find next.
  const re = buildFindRegex();
  const selMatchesNeedle = re && selected && new RegExp(`^(?:${re.source})$`, "i").test(selected);
  if (selMatchesNeedle || (!state.findRegex && selected && selected.toLowerCase() === needle.toLowerCase())) {
    snapshotBefore(a);
    const before = ta.value.slice(0, ta.selectionStart);
    const after = ta.value.slice(ta.selectionEnd);
    const next = before + repl + after;
    ta.value = next;
    a.content = next;
    a.dirty = true;
    const caret = before.length + repl.length;
    ta.setSelectionRange(caret, caret);
    scheduleHighlight();
    onAfterEdit();
  }
  findNext();
}

function replaceAll() {
  const ta = document.getElementById("editor-area");
  const a = activeFile();
  if (!ta || !a) return;
  if (!state.findText) return;
  const repl = els.replaceInput.value;
  const re = buildFindRegex();
  if (!re) return;
  const before = ta.value;
  const after = before.replace(re, repl);
  if (before === after) return;
  snapshotBefore(a);
  ta.value = after;
  a.content = after;
  a.dirty = true;
  scheduleHighlight();
  onAfterEdit();
  highlightFind();
}

function onAfterEdit() {
  // Centralised post-edit refresh: preview + outline + status + auto-save + history.
  tickSession();
  const a = activeFile();
  if (!a) return;
  if (a.ephemeral) a.ephemeral = false; // user has invested in it now
  // Cheap synchronous updates — these are fast DOM label writes.
  renderTitle();
  renderTabs();
  renderStatus();
  // Expensive re-renders (full markdown parse + outline scan) are debounced
  // so rapid keystrokes collapse into a single render pass.
  schedulePreviewRender();
  scheduleLint();
  saveDraftsThrottled();
  scheduleAutoSave();
  scheduleHistorySnapshot();
  maybeAutoSnapshot();
  if (typeof scheduleProseCheck === "function") scheduleProseCheck();
  scheduleMermaidLiveProbe();
  scheduleBracketMatch();
}

function highlightFind() {
  clearFindHighlights();
  if (!state.findText) { els.findCount.textContent = "—"; return; }
  const re = buildFindRegex();
  if (!re) { els.findCount.textContent = "invalid"; return; }

  // Edit / split mode: paint all matches in the overlay layer.
  // Do NOT call ta.focus() here — stealing focus from a setTimeout breaks
  // WebKitGTK event routing and locks up tabs/buttons.
  const ta = document.getElementById("editor-area");
  if (ta) {
    const allMatches = collectMatches(ta.value, re);
    if (allMatches.length === 0) {
      els.findCount.textContent = "0";
      updateEditorFindLayer([], -1);
      return;
    }
    updateEditorFindLayer(allMatches, -1);
    els.findCount.textContent = String(allMatches.length);
    return;
  }

  // View mode: highlight matches inside .reader-inner with <mark> elements.
  // Use re.exec loop so the offset is always correct even with capture groups.
  const reader = document.querySelector(".reader-inner");
  if (!reader) { els.findCount.textContent = "—"; return; }
  let count = 0;
  const walk = (node) => {
    if (node.nodeType === 3) {
      const text = node.textContent;
      re.lastIndex = 0;
      if (!re.test(text)) return;
      re.lastIndex = 0;
      const frag = document.createDocumentFragment();
      let last = 0, m;
      while ((m = re.exec(text)) !== null) {
        frag.appendChild(document.createTextNode(text.slice(last, m.index)));
        const mk = document.createElement("mark");
        mk.className = "__find_hit";
        mk.textContent = m[0];
        frag.appendChild(mk);
        last = m.index + m[0].length;
        count++;
        if (m[0].length === 0) re.lastIndex++;
      }
      frag.appendChild(document.createTextNode(text.slice(last)));
      node.parentNode.replaceChild(frag, node);
    } else if (node.nodeType === 1 && node.childNodes && !node.classList?.contains("__find_hit")) {
      Array.from(node.childNodes).forEach(walk);
    }
  };
  walk(reader);
  if (count === 0) { els.findCount.textContent = "0"; return; }
  const hits = document.querySelectorAll("mark.__find_hit");
  hits[0].classList.add("__find_active");
  hits[0].scrollIntoView({ block: "center", behavior: "smooth" });
  els.findCount.textContent = `1 / ${count}`;
}

function clearFindHighlights() {
  // Clear view-mode marks.
  document.querySelectorAll("mark.__find_hit").forEach(m => {
    const t = document.createTextNode(m.textContent);
    m.parentNode.replaceChild(t, m);
  });
  // Clear editor overlay.
  const layer = document.getElementById("find-highlight-layer");
  if (layer) layer.innerHTML = "";
  els.findbar.classList.remove("regex-invalid");
}

function jumpToHeading(id) {
  pushNavHistory();

  if (state.mode === "lens") {
    const a = activeFile();
    if (!a) return;
    const headings = extractHeadings(a.content);
    const h = headings.find(x => x.id === id);
    if (!h) return;
    const lensArea = document.getElementById("lens-area");
    if (!lensArea) return;
    for (const seg of lensArea.children) {
      const start = +seg.dataset.start;
      const end = +seg.dataset.end;
      if (h.line >= start && h.line <= end) {
        seg.scrollIntoView({ block: "center", behavior: "smooth" });
        break;
      }
    }
    state.activeHeading = id;
    renderOutline();
    return;
  }

  const el = document.querySelector(`.reader-inner [id="${cssEscape(id)}"]`);
  if (!el) {
    // No preview element (e.g. pure edit mode) — scroll editor to heading line.
    const a = activeFile();
    if (a) {
      const headings = extractHeadings(a.content);
      const h = headings.find(x => x.id === id);
      if (h) jumpToLine(h.line + 1);
    }
    return;
  }
  const reader = el.closest(".reader");
  if (!reader) return;
  const readerRect = reader.getBoundingClientRect();
  const elRect = el.getBoundingClientRect();
  const scrollTarget = reader.scrollTop + elRect.top - readerRect.top - 48;
  const prefersReduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  reader.scrollTo({ top: Math.max(0, scrollTarget), behavior: prefersReduced ? "auto" : "smooth" });
  state.activeHeading = id;
  renderOutline();
}

async function openFileDialog() {
  if (!invoke) { console.warn("Tauri not available"); return; }
  try {
    const file = await invoke("pick_and_open");
    if (!file) return;
    state.mode = "view";
    adoptOpenedFile(file);
  } catch (err) {
    console.error("open failed", err);
  }
}

function _announceStatus(msg) {
  const el = document.getElementById("sr-status");
  if (!el) return;
  el.textContent = "";
  requestAnimationFrame(() => { el.textContent = msg; });
}

async function saveActive(opts) {
  const silent = opts && opts.silent;
  const a = activeFile();
  if (!a || !invoke) return;
  a._saveState = "saving";
  a._saveError = null;
  renderStatus();
  try {
    let path = a.path;
    if (!path) {
      if (silent) { a._saveState = "idle"; renderStatus(); return; }
      path = await invoke("pick_save_path", { defaultName: a.name });
      if (!path) { a._saveState = "idle"; renderStatus(); return; }
      a.path = path;
      a.name = path.split(/[\\/]/).pop();
    }
    muteExternalChange();
    await invoke("save_file", { path, content: a.content, eol: a.eol || "lf", bom: !!a.bom });
    a.dirty = false;
    _lastSaveTime = Date.now();
    a._saveState = "saved";
    a._savedAt = Date.now();
    _announceStatus("Saved");
    pushRecent(a.path, a.name);
    watchActive();
    saveSessionThrottled();
    renderTitle(); renderTabs(); renderStatus(); renderSidebar();
  } catch (err) {
    console.error("save failed", err);
    a._saveState = "failed";
    _announceStatus("Save failed");
    a._saveError = classifySaveError(err);
    renderTitle(); renderTabs(); renderStatus();
    if (!silent) showSaveErrorDialog(a, err);
  }
}

function classifySaveError(err) {
  const msg = String(err && err.message ? err.message : err).toLowerCase();
  if (msg.includes("permission denied") || msg.includes("eacces")) return "permission";
  if (msg.includes("no such file") || msg.includes("not found") || msg.includes("enoent")) return "missing";
  if (msg.includes("read-only") || msg.includes("erofs")) return "readonly";
  if (msg.includes("no space") || msg.includes("enospc")) return "disk-full";
  return "other";
}

function showSaveErrorDialog(file, err) {
  const reason = file._saveError || "other";
  const help = {
    "permission": "The OS denied write access. Check that the file isn't read-only and you own the directory.",
    "missing":    "The file or its parent directory no longer exists — it may have been moved or deleted.",
    "readonly":   "The file system is mounted read-only.",
    "disk-full":  "There's no free disk space on this volume.",
    "other":      "An unexpected error occurred while saving.",
  }[reason];
  const details = String(err && err.message ? err.message : err);
  document.querySelector(".save-error-overlay")?.remove();
  const ov = document.createElement("div");
  ov.className = "save-error-overlay";
  ov.innerHTML = `
    <div class="save-error-box" role="alertdialog" aria-label="Save failed">
      <div class="save-error-head">
        <h3>Save failed</h3>
      </div>
      <div class="save-error-msg">${escapeHtml(help)}</div>
      <pre class="save-error-details">${escapeHtml(details)}</pre>
      <div class="save-error-actions">
        <button class="btn" data-act="retry">Retry</button>
        <button class="btn ghost" data-act="save-as">Save As…</button>
        <button class="btn ghost" data-act="reveal">Reveal folder</button>
        <button class="btn ghost" data-act="copy">Copy error</button>
        <button class="btn ghost" data-act="cancel">Cancel</button>
      </div>
    </div>`;
  document.body.append(ov);
  const close = () => ov.remove();
  ov.addEventListener("click", async (e) => {
    if (e.target === ov) return close();
    const a = e.target.closest("[data-act]");
    if (!a) return;
    switch (a.dataset.act) {
      case "retry":    close(); saveActive(); break;
      case "save-as":  close(); saveAs(); break;
      case "reveal":
        if (invoke && file.path) await invoke("reveal_in_os", { path: file.path }).catch(()=>{});
        close(); break;
      case "copy":     navigator.clipboard.writeText(details).catch(()=>{}); close(); break;
      case "cancel":   close(); break;
    }
  });
  const onKey = (e) => { if (e.key === "Escape") { close(); document.removeEventListener("keydown", onKey); } };
  document.addEventListener("keydown", onKey);
}

// ---------- Helpers ----------
function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[c]);
}
function cssEscape(s) {
  return (window.CSS && CSS.escape) ? CSS.escape(s) : s.replace(/"/g, '\\"');
}

// =====================================================================
// COMMAND PALETTE
// =====================================================================
//
// Built-in commands cover everything the toolbar and settings panel do.
// Users add their own commands via the Settings panel (kind = "snippet" |
// "wrap"). Both kinds support placeholders: ${date}, ${time}, ${file.name},
// ${file.path}, ${selection}.
// =====================================================================

// Static commands built once at module load. run() closures read state lazily
// at call time, so hoisting them here is safe.
const _STATIC_CMDS = [
  // File
  { id: "open",     label: "File: Open…",         kw: "open file load", run: () => openFileDialog() },
  { id: "save",     label: "File: Save",          kw: "save write disk", run: () => saveActive() },
  { id: "save-as",  label: "File: Save As…",      kw: "save as new path", run: () => saveAs() },
  { id: "new",      label: "File: New",           kw: "new untitled blank", run: () => createBlank() },
  { id: "close",    label: "File: Close tab",     kw: "close", run: () => state.activeId && closeTab(state.activeId) },
  { id: "close-others", label: "File: Close other tabs",       kw: "close others", run: () => state.activeId && closeOtherTabs(state.activeId) },
  { id: "close-right",  label: "File: Close tabs to the right", kw: "close right", run: () => state.activeId && closeTabsToRight(state.activeId) },
  { id: "reopen-closed", label: "File: Reopen closed tab",     kw: "reopen closed undo", run: () => reopenClosedTab() },
  { id: "nav-back",      label: "Navigate: Back",              kw: "back navigation history", run: () => navBack() },
  { id: "nav-forward",   label: "Navigate: Forward",           kw: "forward navigation history", run: () => navForward() },
  { id: "cite-refresh",  label: "Citations: Refresh from .bib", kw: "citation bib refresh keys",
    run: () => refreshBibIndex().then(() => showWlToast(`Loaded ${__bibIndex.length} citation key${__bibIndex.length === 1 ? "" : "s"}.`)) },
  { id: "toggle-task",   label: "Tasks: Toggle on current line", kw: "task toggle check checkbox", run: () => toggleTaskOnCurrentLine() },
  { id: "move-done",     label: "Tasks: Move completed to bottom", kw: "tasks completed done move sort", run: () => moveCompletedTasksToBottom() },
  { id: "copy-md-link",  label: "Copy: Markdown link to current file", kw: "copy link markdown current",
    run: () => {
      const a = activeFile();
      if (!a) return;
      const stem = a.name.replace(/\.[^.]+$/, "");
      const target = a.path || a.name;
      navigator.clipboard.writeText(`[${stem}](${target})`).then(() => showWlToast("Copied markdown link"));
    } },
  { id: "copy-wikilink", label: "Copy: Wikilink to current file",      kw: "copy wikilink current",
    run: () => {
      const a = activeFile();
      if (!a) return;
      const stem = a.name.replace(/\.[^.]+$/, "");
      navigator.clipboard.writeText(`[[${stem}]]`).then(() => showWlToast("Copied wikilink"));
    } },
  { id: "clear-recents", label: "Recent: Clear list",          kw: "clear recents history", run: () => clearRecents() },
  { id: "prune-recents", label: "Recent: Remove missing files",  kw: "prune recents missing", run: () => {
      const n = pruneMissingRecents();
      showWlToast(n ? `Removed ${n} missing file${n === 1 ? "" : "s"}.` : "No missing files in recents.");
    } },
  { id: "reveal-current",label: "File: Reveal current in sidebar", kw: "reveal sidebar locate", run: () => {
      const a = activeFile();
      if (!a || !a.path || !state.folder) return;
      const dirs = a.path.replace(/[^\/\\]+$/, "").split(/[\/\\]/).filter(Boolean);
      let acc = "";
      for (const d of dirs) {
        acc = acc ? acc + "/" + d : "/" + d;
        if (state.folder.expanded) state.folder.expanded.add(acc);
      }
      // Path on Windows may not start with "/" — fall back to expanding by prefix match.
      if (state.folder.expanded) state.folder.expanded.add(state.folder.path);
      renderSidebar();
      const row = els.sidebar.querySelector(`[data-open-path="${cssEscape(a.path)}"]`);
      if (row) row.scrollIntoView({ block: "center" });
    } },
  { id: "tab-next", label: "File: Next tab",      kw: "next tab", run: () => cycleTab(+1) },
  { id: "tab-prev", label: "File: Previous tab",  kw: "previous tab", run: () => cycleTab(-1) },
  { id: "open-folder", label: "File: Open folder…", kw: "folder directory open",
    run: () => openFolderDialog() },
  { id: "undo",        label: "Edit: Undo",          kw: "undo", run: () => undo() },
  { id: "redo",        label: "Edit: Redo",          kw: "redo", run: () => redo() },
  { id: "reload",   label: "File: Reload from disk", kw: "reload revert refresh",
    run: () => { const a = activeFile(); if (a && a.path) onExternalChange(a.path); } },

  // Modes
  { id: "view",        label: "Mode: View (Ctrl+1)",         kw: "view read reader",          run: () => setMode("view") },
  { id: "split",       label: "Mode: Split (Ctrl+2)",        kw: "split side",                run: () => setMode("split") },
  { id: "edit",        label: "Mode: Edit (Ctrl+3)",         kw: "edit write",                run: () => setMode("edit") },
  { id: "lens",        label: "Mode: Lens (Ctrl+4)",         kw: "lens inline rendered html", run: () => setMode("lens") },
  { id: "review-mode", label: "Mode: Review (Ctrl+5)",       kw: "review markup track changes annotations", run: () => setMode("review") },

  // Panels
  { id: "tog-sidebar",   label: "Toggle: Sidebar (Ctrl+Shift+B)", kw: "sidebar files", run: () => setTweak("showSidebar", !state.settings.showSidebar) },
  { id: "tog-outline",   label: "Toggle: Outline (Ctrl+\\)", kw: "outline headings", run: () => setTweak("showOutline", !state.settings.showOutline) },
  { id: "tog-chrome",    label: "Toggle: Chrome (distraction-free)", kw: "chrome focus zen distraction-free", run: () => setTweak("showChrome", !state.settings.showChrome) },
  { id: "tog-gutter",    label: "Toggle: Editor line numbers", kw: "gutter lines numbers", run: () => setTweak("showGutter", !state.settings.showGutter) },
  { id: "tog-typewriter",label: "Toggle: Typewriter mode", kw: "typewriter center caret", run: () => setTweak("typewriter", !state.settings.typewriter) },
  { id: "tog-focus",    label: "Toggle: Focus mode (Ctrl+Shift+F)", kw: "focus dim spotlight concentration", run: () => setTweak("focusMode", !state.settings.focusMode) },
  { id: "tog-autosave",  label: "Toggle: Auto-save", kw: "autosave save automatic", run: () => setTweak("autoSave", !state.settings.autoSave) },
  { id: "tog-scrollsync",label: "Toggle: Scroll sync (split)", kw: "scroll sync split", run: () => setTweak("scrollSync", !state.settings.scrollSync) },
  { id: "tog-sortable-tables", label: "Toggle: Sortable tables (preview)", kw: "table sort header column", run: () => setTweak("sortableTables", state.settings.sortableTables === false) },
  { id: "tog-inline-mermaid", label: "Toggle: Inline mermaid preview", kw: "mermaid diagram preview live caret", run: () => setTweak("inlineMermaidPreview", state.settings.inlineMermaidPreview === false) },
  { id: "tog-block-reorder", label: "Toggle: Drag-to-reorder preview blocks", kw: "block reorder drag handle move section", run: () => setTweak("blockReorder", state.settings.blockReorder === false) },

  // Find / palette / settings
  { id: "find",     label: "Find (Ctrl+F)",       kw: "find search", run: () => toggleFind(true) },
  { id: "settings",   label: "Open Settings panel (Ctrl+,)", kw: "settings preferences settings", run: () => toggleSettings(true) },
  { id: "share",    label: "Share: Open share panel", kw: "share send receive p2p transfer document", run: () => toggleShare(true) },
  { id: "palette",  label: "Show command palette (Ctrl+Shift+P)", kw: "command palette", run: () => togglePalette(true) },
  { id: "switcher", label: "File: Quick switcher", kw: "jump open file switch", run: () => toggleSwitcher() },
  { id: "lint",    label: "View: Lint issues (Ctrl+Shift+L)", kw: "lint issues errors warnings markdown", run: () => toggleLintPanel() },
  { id: "gsearch", label: "File: Search in folder (Ctrl+Shift+G)", kw: "search folder global grep find text", run: () => toggleGSearch() },
  { id: "tog-vim", label: "Toggle: Vim mode", kw: "vim modal normal insert visual keybindings", run: () => setTweak("vimMode", !state.settings.vimMode) },
  { id: "tog-spellcheck", label: "Toggle: Spell check", kw: "spell check spelling underline", run: () => setTweak("spellcheck", !state.settings.spellcheck) },
  { id: "set-word-goal", label: "Set word goal…", kw: "word goal target count progress",
    run: () => {
      const cur = state.settings.wordGoal || 0;
      const raw = prompt("Word goal (0 to disable):", cur);
      if (raw === null) return;
      setTweak("wordGoal", Math.max(0, parseInt(raw, 10) || 0));
    }
  },
  { id: "clear-word-goal", label: "Clear word goal", kw: "word goal remove disable", run: () => setTweak("wordGoal", 0) },

  // Typography quick steps
  { id: "size-up",    label: "Type: Increase body size", kw: "font size larger bigger", run: () => setTweak("bodySize", Math.min(22, state.settings.bodySize + 1)) },
  { id: "size-down",  label: "Type: Decrease body size", kw: "font size smaller", run: () => setTweak("bodySize", Math.max(13, state.settings.bodySize - 1)) },
  { id: "size-reset", label: "Type: Reset body size (16px)", kw: "font size reset", run: () => setTweak("bodySize", 16) },
  { id: "lh-up",     label: "Type: Looser line height", kw: "line height airy loose", run: () => setTweak("lineHeight", Math.min(2, +(state.settings.lineHeight + 0.05).toFixed(2))) },
  { id: "lh-down",   label: "Type: Tighter line height", kw: "line height tighter dense", run: () => setTweak("lineHeight", Math.max(1.3, +(state.settings.lineHeight - 0.05).toFixed(2))) },

  // Layout presets
  { id: "width-narrow",  label: "Width: Narrow (640px)",  run: () => setTweak("contentWidth", 640) },
  { id: "width-default", label: "Width: Default (760px)", run: () => setTweak("contentWidth", 760) },
  { id: "width-wide",    label: "Width: Wide (920px)",    run: () => setTweak("contentWidth", 920) },
  { id: "density-compact",  label: "Density: Compact",  run: () => setTweak("density", "compact") },
  { id: "density-cozy",     label: "Density: Cozy",     run: () => setTweak("density", "cozy") },
  { id: "density-spacious", label: "Density: Spacious", run: () => setTweak("density", "spacious") },

  // Settings
  { id: "export-settings", label: "Settings: Export…", kw: "export backup settings", run: () => exportSettings() },
  { id: "import-settings", label: "Settings: Import…", kw: "import restore settings", run: () => importSettings() },
  { id: "reset-settings",  label: "Settings: Reset all (with confirm)", kw: "reset defaults",
    run: () => { if (confirm("Reset all settings to defaults?")) { state.settings = { ...TWEAK_DEFAULTS }; saveSettings(); applySettings(); renderAll(); } } },

  // Markdown formatting (use built-ins because they're universally useful)
  { id: "fmt-bold",    label: "Format: Bold selection",    kw: "bold strong **", run: () => wrapSelection("**", "**") },
  { id: "fmt-italic",  label: "Format: Italic selection",  kw: "italic em *", run: () => wrapSelection("*", "*") },
  { id: "fmt-code",    label: "Format: Inline code",       kw: "code inline `", run: () => wrapSelection("`", "`") },
  { id: "fmt-strike",  label: "Format: Strikethrough",     kw: "strike strikethrough ~", run: () => wrapSelection("~~", "~~") },
  { id: "fmt-ul",      label: "Format: Bullet list item",  kw: "bullet list ul -", run: () => toggleLinePrefix("- ") },
  { id: "fmt-ol",      label: "Format: Numbered list item",kw: "ordered numbered list ol 1.", run: () => toggleLinePrefix("1. ") },
  { id: "fmt-quote",   label: "Format: Blockquote",        kw: "blockquote quote >", run: () => toggleLinePrefix("> ") },
  { id: "fmt-codeblock", label: "Format: Code block",      kw: "code fenced block ```", run: () => wrapCodeBlock() },
  { id: "ins-hr",      label: "Insert: Horizontal rule",   kw: "horizontal rule divider ---", run: () => insertAtCursor("\n\n---\n\n") },
  { id: "print",       label: "Export: Print / Export PDF (Ctrl+P)", kw: "print export pdf save", run: () => printDocument() },
  { id: "export-html", label: "Export: Save as HTML", kw: "export html save share", run: () => exportHtml() },
  { id: "export-pandoc-pdf",  label: "Export: PDF (Pandoc)",  kw: "export pdf pandoc print save", run: () => exportViaPandoc("pdf"),  needsPandoc: true },
  { id: "export-pandoc-docx", label: "Export: DOCX (Pandoc)", kw: "export docx word pandoc save",  run: () => exportViaPandoc("docx"), needsPandoc: true },
  { id: "export-pandoc-odt",  label: "Export: ODT (Pandoc)",  kw: "export odt libreoffice opendocument pandoc save", run: () => exportViaPandoc("odt"), needsPandoc: true },
  { id: "export-portable", label: "Export: Save as portable markdown", kw: "export portable commonmark vanilla strip share compatible plain", run: () => exportPortableMarkdown() },
  { id: "doc-stats",   label: "View: Document statistics", kw: "stats words sentences paragraphs readability flesch", run: () => showDocStats() },
  { id: "copy-rich",   label: "Edit: Copy document as rich text", kw: "copy clipboard html rich paste word email", run: () => copyAsRichText() },
  { id: "dup-line",    label: "Edit: Duplicate line (Ctrl+D)", kw: "duplicate copy line clone", run: () => {
    const ta = document.getElementById("editor-area"); if (!ta) return;
    ta.dispatchEvent(Object.assign(new KeyboardEvent("keydown", { key: "d", ctrlKey: true, bubbles: true }), {}));
  } },
  { id: "sort-lines",  label: "Edit: Sort selected lines",     kw: "sort lines alphabetical selection", run: () => sortSelectedLines() },
  { id: "strip-emoji", label: "Edit: Remove all emojis",       kw: "emoji remove strip clean delete", run: () => stripEmojis() },
  { id: "to-ascii",    label: "Edit: Convert to ASCII only",   kw: "ascii plain text unicode strip convert clean", run: () => toAscii() },
  { id: "daily-note",  label: "File: Open today's daily note", kw: "daily note today date journal", run: () => openDailyNote() },
  { id: "open-welcome", label: "Help: Open Welcome guide", kw: "welcome help guide tour intro readme", run: () => showWelcome() },
  { id: "fmt-table",   label: "Format: Align table columns",  kw: "table align format pretty", run: () => formatTable() },
  { id: "fmt-document", label: "Format: Document (Prettier)", kw: "format prettier document beautify html css markdown", run: () => formatDocument() },
  { id: "renumber-list", label: "Edit: Renumber ordered list", kw: "list renumber fix numbers ordered", run: () => renumberList() },
  { id: "ins-toc",    label: "Insert: Table of Contents",    kw: "toc contents headings index", run: () => generateToc() },
  { id: "snap-save",  label: "Snapshot: Save named snapshot…", kw: "snapshot save version history backup", run: () => saveSnapshot() },
  { id: "snap-restore", label: "Snapshot: Restore snapshot…", kw: "snapshot restore version history", run: () => showSnapshotTimeline() },
  { id: "snap-timeline", label: "Snapshots: timeline", kw: "snapshot timeline auto history versions browse", run: () => showSnapshotTimeline() },
  { id: "snap-compare", label: "Snapshot: Compare to snapshot…", kw: "snapshot diff compare changes", run: () => compareToSnapshot() },
  { id: "critic-toggle",      label: "Review: Toggle markup / clean view (Ctrl+Shift+M)", kw: "critic markup clean review track changes", run: () => toggleCriticMode() },
  { id: "critic-comment",     label: "Review: Insert comment token (Ctrl+Shift+/)",       kw: "critic comment annotate review insert", run: () => insertCriticComment() },
  { id: "tog-annotations",    label: "Review: Toggle annotations panel (Ctrl+Shift+A)",   kw: "annotations panel review comments tracked changes", run: () => setTweak("showAnnotations", !state.settings.showAnnotations) },
  { id: "critic-accept-all",  label: "Review: Accept all changes",                    kw: "critic accept all resolve markup", run: () => applyToActiveContent(criticAcceptAll) },
  { id: "critic-reject-all",  label: "Review: Reject all changes",                    kw: "critic reject all discard markup", run: () => applyToActiveContent(criticRejectAll) },
  { id: "critic-markup",      label: "Review: Markup view (show changes)",             kw: "markup show tracked changes review", run: () => { state.criticMode = "markup"; schedulePreviewRender(); renderAll(); } },
  { id: "critic-clean",       label: "Review: Clean view (accept all in preview)",     kw: "clean preview accepted view", run: () => { state.criticMode = "clean";  schedulePreviewRender(); renderAll(); } },
  { id: "export-clean",       label: "Export: Clean copy (accept all changes)",        kw: "export save clean accepted markup review", run: () => exportClean() },
  { id: "export-with-markup", label: "Export: Review copy (preserve markup tokens)",   kw: "export save markup review critic tokens", run: () => exportWithMarkup() },
  { id: "tog-wordwrap", label: "Toggle: Word wrap", kw: "word wrap line nowrap toggle", run: () => setTweak("wordWrap", !state.settings.wordWrap) },
  { id: "rename-file",  label: "File: Rename…", kw: "rename file move name",
    run: () => { if (state.activeId) renameFile(state.activeId); }
  },
  { id: "ins-link",    label: "Insert: Link",              kw: "link [", run: () => insertAtCursor("[${selection|text}](url)") },
  { id: "ins-image",   label: "Insert: Image",             kw: "image ![", run: () => insertAtCursor("![alt](url)") },
  { id: "ins-table",   label: "Insert: Table",             kw: "table grid", run: () => insertAtCursor("\n| Header | Header |\n| --- | --- |\n| Cell | Cell |\n") },
  { id: "ins-code",    label: "Insert: Fenced code block", kw: "code fenced ```",
    run: () => {
      const lang = (prompt("Language (e.g. javascript, python — leave blank for none):") || "").trim();
      insertAtCursor(`\n\`\`\`${lang}\n\${selection}\n\`\`\`\n`);
    }
  },
  { id: "ins-date",    label: "Insert: Today's date",      kw: "date today timestamp", run: () => insertAtCursor("${date}") },
  { id: "ins-time",    label: "Insert: Current time",      kw: "time clock now", run: () => insertAtCursor("${time}") },
  { id: "ins-h2-toc",  label: "Insert: ## Table of contents", kw: "toc table contents", run: () => insertAtCursor("\n## Table of contents\n\n") },
  { id: "ins-frontmatter", label: "Insert: YAML frontmatter", kw: "frontmatter yaml metadata",
    run: () => insertAtCursor("---\ntitle: ${file.name}\ndate: ${date}\n---\n\n") },

  // Themes (derived from the THEMES constant — never changes at runtime)
  ...THEMES.map(th => ({ id: "theme-" + th.id, label: `Theme: ${th.label}`, kw: "theme " + th.label.toLowerCase() + " " + th.mood.toLowerCase(),
    run: () => setTweak("theme", th.id) })),

  // Accents (derived from the ACCENTS constant — never changes at runtime)
  ...ACCENTS.map(ac => ({ id: "accent-" + ac.id, label: `Accent: ${ac.id[0].toUpperCase() + ac.id.slice(1)}`, kw: "accent " + ac.id,
    run: () => { state.settings.customAccent = ""; setTweak("accent", ac.id); } })),
];

function builtinCommands() {
  // Append dynamic entries (LLM actions, recent files) to the static list.
  // LLM commands only surface when the feature is compiled in (see llmCommands).
  return [
    ..._STATIC_CMDS,
    ...llmCommands(),
    ...state.settings.recents.map(r => ({
      id: "recent-" + r.path, label: `Open recent: ${r.name}`, kw: "open recent " + r.name + " " + r.path,
      run: () => openRecent(r.path),
    })),
  ];
}

function userCommands() {
  return (state.settings.commands || []).map(c => ({
    id: c.id,
    label: c.label || "(unnamed)",
    kw: (c.keywords || "") + " custom",
    custom: true,
    run: () => executeUserCommand(c),
  }));
}

function allCommands() {
  return [...userCommands(), ...builtinCommands()];
}

function executeUserCommand(c) {
  if (c.kind === "wrap") {
    let prefix, suffix;
    try { prefix = interpolate(c.prefix || ""); suffix = interpolate(c.suffix || ""); } catch { return; }
    wrapSelection(prefix, suffix);
  } else {
    // default: snippet
    insertAtCursor(c.text || "");
  }
}

// ---------- Command primitives ----------
function ensureEditorFocus() {
  let ta = document.getElementById("editor-area");
  if (!ta) {
    if (state.mode !== "edit" && state.mode !== "split") {
      setMode("edit");
      ta = document.getElementById("editor-area");
    }
  }
  if (ta) ta.focus();
  return ta;
}

function getEditorSelection() {
  const ta = document.getElementById("editor-area");
  if (!ta) return "";
  return ta.value.slice(ta.selectionStart, ta.selectionEnd);
}

function interpolate(s) {
  const a = activeFile();
  const now = new Date();
  const pad = n => String(n).padStart(2, "0");
  const sel = getEditorSelection();
  let result = String(s)
    .replace(/\$\{date\}/g, `${now.getFullYear()}-${pad(now.getMonth()+1)}-${pad(now.getDate())}`)
    .replace(/\$\{time\}/g, `${pad(now.getHours())}:${pad(now.getMinutes())}`)
    .replace(/\$\{file\.name\}/g, a ? a.name.replace(/\.\w+$/, "") : "")
    .replace(/\$\{file\.path\}/g, a ? (a.path || "") : "")
    .replace(/\$\{selection\}/g, sel)
    .replace(/\$\{selection\|([^}]*)\}/g, sel ? sel : "$1");
  // ${input} / ${input:label} — prompt user at run time.
  result = result.replace(/\$\{input(?::([^}]*))?\}/g, (_, label) => {
    const val = window.prompt(label || "Enter value:");
    if (val === null) throw new Error("cancelled");
    return val;
  });
  return result;
}

function insertAtCursor(textRaw) {
  const ta = ensureEditorFocus();
  if (!ta) return;
  let text;
  try { text = interpolate(textRaw); } catch { return; }
  // Deep-undo: capture pre-mutation snapshot so Ctrl+Z restores the
  // exact caret + content state from before the insert.
  snapshotBefore(activeFile());
  document.execCommand("insertText", false, text);
}

function wrapSelection(prefix, suffix) {
  const ta = ensureEditorFocus();
  if (!ta) return;
  snapshotBefore(activeFile());
  let start = ta.selectionStart, end = ta.selectionEnd;
  const value = ta.value;

  // 1. Toggle: if the selection is already wrapped on the inside, unwrap.
  if (end - start >= prefix.length + suffix.length) {
    const head = value.slice(start, start + prefix.length);
    const tail = value.slice(end - suffix.length, end);
    if (head === prefix && tail === suffix) {
      const inner = value.slice(start + prefix.length, end - suffix.length);
      ta.setSelectionRange(start, end);
      document.execCommand("insertText", false, inner);
      ta.setSelectionRange(start, start + inner.length);
      return;
    }
  }
  // 2. Toggle: if the selection is wrapped on the outside (markers just outside).
  if (start >= prefix.length && end + suffix.length <= value.length) {
    const head = value.slice(start - prefix.length, start);
    const tail = value.slice(end, end + suffix.length);
    if (head === prefix && tail === suffix) {
      const inner = value.slice(start, end);
      ta.setSelectionRange(start - prefix.length, end + suffix.length);
      document.execCommand("insertText", false, inner);
      ta.setSelectionRange(start - prefix.length, start - prefix.length + inner.length);
      return;
    }
  }

  // 3. Don't swallow surrounding whitespace — push markers inwards.
  let sel = value.slice(start, end);
  const leading = sel.match(/^\s+/);
  const trailing = sel.match(/\s+$/);
  if (leading) { start += leading[0].length; }
  if (trailing) { end -= trailing[0].length; }
  sel = value.slice(start, end);

  // 4. Empty selection: insert markers and place caret between them.
  if (start === end) {
    ta.setSelectionRange(start, end);
    document.execCommand("insertText", false, prefix + suffix);
    ta.setSelectionRange(start + prefix.length, start + prefix.length);
    return;
  }

  ta.setSelectionRange(start, end);
  document.execCommand("insertText", false, prefix + sel + suffix);
  ta.setSelectionRange(start + prefix.length, start + prefix.length + sel.length);
}

function toggleLinePrefix(prefix) {
  const ta = ensureEditorFocus();
  if (!ta) return;
  const start = ta.selectionStart;
  const val = ta.value;
  const lineStart = val.lastIndexOf("\n", start - 1) + 1;
  const lineEnd = val.indexOf("\n", start);
  const end = lineEnd === -1 ? val.length : lineEnd;
  const line = val.slice(lineStart, end);
  const newLine = line.startsWith(prefix) ? line.slice(prefix.length) : prefix + line;
  const diff = newLine.length - line.length;
  ta.value = val.slice(0, lineStart) + newLine + val.slice(end);
  ta.setSelectionRange(Math.max(lineStart, start + diff), Math.max(lineStart, start + diff));
  flushEdit(ta);
}

function wrapCodeBlock() {
  const ta = ensureEditorFocus();
  if (!ta) return;
  const start = ta.selectionStart, end = ta.selectionEnd;
  const sel = ta.value.slice(start, end);
  const out = "```\n" + (sel || "") + "\n```";
  ta.value = ta.value.slice(0, start) + out + ta.value.slice(end);
  const inner = start + 4;
  ta.setSelectionRange(inner, inner + (sel ? sel.length : 0));
  flushEdit(ta);
}

function toggleHeading(level) {
  const ta = ensureEditorFocus();
  if (!ta) return;
  const start = ta.selectionStart;
  const val = ta.value;
  const lineStart = val.lastIndexOf("\n", start - 1) + 1;
  const lineEnd = val.indexOf("\n", start);
  const end = lineEnd === -1 ? val.length : lineEnd;
  const line = val.slice(lineStart, end);
  const prefix = "#".repeat(level) + " ";
  const stripped = line.replace(/^#{1,6}\s*/, "");
  const newLine = line.startsWith(prefix) ? stripped : prefix + stripped;
  const diff = newLine.length - line.length;
  ta.value = val.slice(0, lineStart) + newLine + val.slice(end);
  ta.setSelectionRange(Math.max(lineStart, start + diff), Math.max(lineStart, start + diff));
  flushEdit(ta);
}

function wrapLink() {
  const ta = ensureEditorFocus();
  if (!ta) return;
  const start = ta.selectionStart, end = ta.selectionEnd;
  const sel = ta.value.slice(start, end);
  let out, selStart, selEnd;
  if (sel) {
    out = `[${sel}](url)`;
    selStart = start + sel.length + 3;
    selEnd = selStart + 3;
  } else {
    out = "[text](url)";
    selStart = start + 1;
    selEnd = start + 5;
  }
  ta.value = ta.value.slice(0, start) + out + ta.value.slice(end);
  ta.setSelectionRange(selStart, selEnd);
  flushEdit(ta);
}

function focusFormatbar() {
  if (els.formatbar.hidden) return;
  const first = els.formatbar.querySelector("button:not([disabled])");
  first?.focus();
}

els.formatbar.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    e.preventDefault();
    document.getElementById("editor-area")?.focus();
  }
});

els.formatbar.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-fmt]");
  if (!btn) return;
  switch (btn.dataset.fmt) {
    case "bold":   wrapSelection("**", "**"); break;
    case "italic": wrapSelection("*", "*"); break;
    case "strike": wrapSelection("~~", "~~"); break;
    case "code":   wrapSelection("`", "`"); break;
    case "h1":     toggleHeading(1); break;
    case "h2":     toggleHeading(2); break;
    case "h3":     toggleHeading(3); break;
    case "ul":        toggleLinePrefix("- "); break;
    case "ol":        toggleLinePrefix("1. "); break;
    case "quote":     toggleLinePrefix("> "); break;
    case "codeblock": wrapCodeBlock(); break;
    case "hr":        insertAtCursor("\n\n---\n\n"); break;
    case "link":   wrapLink(); break;
    case "table":  insertAtCursor("\n| Header | Header |\n| --- | --- |\n| Cell | Cell |\n"); break;
    case "tbl-ins-row": tableInsertRow(); break;
    case "tbl-del-row": tableDeleteRow(); break;
    case "tbl-ins-col": tableInsertCol(); break;
    case "tbl-del-col": tableDeleteCol(); break;
    case "tbl-align-l": tableAlignCol("left"); break;
    case "tbl-align-c": tableAlignCol("center"); break;
    case "tbl-align-r": tableAlignCol("right"); break;
  }
  syncFormatBarState();
});

function flushEdit(ta) {
  const a = activeFile();
  if (!a) return;
  // Snapshot the PRE-mutation content (still in a.content here, before we
  // overwrite from ta.value) so Ctrl+Z brings the user back to the state
  // they had before this programmatic edit.
  snapshotBefore(a);
  a.content = ta.value;
  a.dirty = true;
  // POST snapshot — gives redo a target and makes each command its own
  // undo step. Non-force so identical-content pushes coalesce.
  pushHistory(a);
  scheduleHighlight();
  onAfterEdit();
}

// =====================================================================
// UNDO / REDO  — per-file deep-undo stack.
//
// We keep an app-level history because the textarea is destroyed/recreated
// on mode + file changes (which would clear native undo), and because
// programmatic edits (insert / wrap / replace / paste-image) bypass the
// native undo stack anyway. Snapshots are taken when typing pauses for
// 600 ms, and forced before/after every programmatic edit.
//
// Stack lives on the file as `file.history` + `file.historyIndex`.
// Entries are `{ content, caret, selEnd, timestamp }`. Capped by the
// `deepUndoCap` setting (default 200, clamped 50–1000).
// =====================================================================

const HISTORY_CAP_DEFAULT = 200;
const HISTORY_CAP_MIN = 50;
const HISTORY_CAP_MAX = 1000;

function historyCap() {
  const raw = state.settings && state.settings.deepUndoCap;
  const n = (raw | 0) || HISTORY_CAP_DEFAULT;
  if (n < HISTORY_CAP_MIN) return HISTORY_CAP_MIN;
  if (n > HISTORY_CAP_MAX) return HISTORY_CAP_MAX;
  return n;
}

function deepUndoEnabled() {
  return !state.settings || state.settings.deepUndo !== false;
}

function pushHistory(file, opts) {
  opts = opts || {};
  if (!deepUndoEnabled() && !opts.bootstrap) return;
  if (!file.history) file.history = [];
  if (file.historyIndex == null) file.historyIndex = -1;
  const last = file.history[file.historyIndex];
  if (last && last.content === file.content && !opts.force) return;
  // Drop any "future" branch if user undid then diverged.
  if (file.historyIndex < file.history.length - 1) {
    file.history = file.history.slice(0, file.historyIndex + 1);
  }
  let caret = 0, selEnd = 0;
  if (state.activeId === file.id) {
    const ta = document.getElementById("editor-area");
    if (ta) { caret = ta.selectionStart; selEnd = ta.selectionEnd; }
  }
  file.history.push({ content: file.content, caret, selEnd, timestamp: Date.now() });
  const cap = historyCap();
  while (file.history.length > cap) file.history.shift();
  file.historyIndex = file.history.length - 1;
}

// Capture a snapshot of the file's CURRENT (pre-mutation) state. Call before
// any programmatic mutator that's about to rewrite the textarea, so that
// undo restores the user to before-the-command. No-op if the last snapshot
// already matches the current content.
function snapshotBefore(file) {
  if (!file || !deepUndoEnabled()) return;
  if (!file.history) file.history = [];
  const last = file.history[file.historyIndex];
  if (last && last.content === file.content) return;
  pushHistory(file, { force: true });
}

let __historyTimer = null;
function scheduleHistorySnapshot() {
  clearTimeout(__historyTimer);
  __historyTimer = setTimeout(() => {
    const a = activeFile();
    if (a) pushHistory(a);
  }, 600);
}

function undo() {
  if (!deepUndoEnabled()) {
    // Fall back to native textarea undo when the deep-undo stack is off.
    const ta = document.getElementById("editor-area");
    if (ta && document.activeElement === ta) {
      try { document.execCommand("undo"); } catch {}
    }
    return;
  }
  const a = activeFile();
  if (!a || !a.history || a.historyIndex <= 0) return;
  // If pending edits haven't been snapshotted yet, capture them first so
  // redo can return to the current state.
  if (a.history[a.historyIndex].content !== a.content) {
    pushHistory(a, { force: true });
  }
  a.historyIndex--;
  applySnapshot(a, a.history[a.historyIndex]);
}

function redo() {
  if (!deepUndoEnabled()) {
    const ta = document.getElementById("editor-area");
    if (ta && document.activeElement === ta) {
      try { document.execCommand("redo"); } catch {}
    }
    return;
  }
  const a = activeFile();
  if (!a || !a.history) return;
  if (a.historyIndex >= a.history.length - 1) return;
  a.historyIndex++;
  applySnapshot(a, a.history[a.historyIndex]);
}

function applySnapshot(file, snap) {
  file.content = snap.content;
  file.dirty = true;
  const ta = document.getElementById("editor-area");
  if (ta) {
    ta.value = snap.content;
    if (typeof snap.caret === "number") {
      const c = Math.min(snap.caret, snap.content.length);
      const e = Math.min(
        typeof snap.selEnd === "number" ? snap.selEnd : c,
        snap.content.length,
      );
      ta.setSelectionRange(Math.min(c, e), Math.max(c, e));
      ta.focus();
    }
  }
  // Re-render the preview / reader.
  const preview = document.getElementById("preview-inner");
  if (preview) preview.innerHTML = renderMarkdown(snap.content, file.path).html;
  if (state.mode === "view") {
    const inner = document.querySelector(".single .reader-inner");
    if (inner) inner.innerHTML = renderMarkdown(snap.content, file.path).html;
  }
  updateHighlight();
  renderTitle(); renderTabs(); renderOutline(); renderStatus();
  scheduleMermaid();
  saveDraftsThrottled();
  scheduleAutoSave();
}

async function saveAs() {
  const a = activeFile();
  if (!a || !invoke) return;
  const oldPath = a.path;
  a.path = null;
  await saveActive();
  if (!a.path) a.path = oldPath; // user cancelled
}

// ---------- Palette state + render ----------
let __palOpen = false;
let __palIndex = 0;
let __palFiltered = [];

function togglePalette(force) {
  __palOpen = (typeof force === "boolean") ? force : !__palOpen;
  const ov = document.getElementById("palette-overlay");
  ov.classList.toggle("open", __palOpen);
  if (__palOpen) {
    const inp = document.getElementById("palette-input");
    inp.value = "";
    __palIndex = 0;
    renderPalette("");
    setTimeout(() => inp.focus(), 0);
  }
}

let __swOpen = false;
let __swIndex = 0;
let __swFiltered = [];

function flattenTree(node, out) {
  if (!node.is_dir) {
    out.push({ path: node.path, name: node.name });
  } else if (node.children) {
    for (const child of node.children) flattenTree(child, out);
  }
}

function flattenFolderFiles() {
  const out = [];
  if (state.folder && state.folder.tree) flattenTree(state.folder.tree, out);
  return out;
}

function resolveWikilink(target) {
  const norm = s => s.toLowerCase().replace(/\.\w+$/, "");
  const t = norm(target);
  return flattenFolderFiles().find(f => norm(f.name) === t) || null;
}

let __wlToastTimer = null;
function showWlToast(msg) {
  let toast = document.getElementById("wl-toast");
  if (!toast) {
    toast = document.createElement("div");
    toast.id = "wl-toast";
    toast.className = "wl-toast";
    document.body.appendChild(toast);
  }
  toast.textContent = msg;
  toast.classList.add("visible");
  clearTimeout(__wlToastTimer);
  __wlToastTimer = setTimeout(() => toast.classList.remove("visible"), 2500);
}

function switcherFiles() {
  const result = [];
  const seen = new Set();

  for (const id of state.openTabs) {
    const f = state.files.find(x => x.id === id);
    if (f && f.path) {
      result.push({ path: f.path, name: f.name, open: true, dirty: f.dirty });
      seen.add(f.path);
    } else if (f && !f.path) {
      // Surface unsaved drafts too so the switcher can jump back to them.
      result.push({ path: null, name: f.name, open: true, dirty: f.dirty, id: f.id });
    }
  }

  if (state.folder && state.folder.tree) {
    const folderFiles = [];
    flattenTree(state.folder.tree, folderFiles);
    for (const f of folderFiles) {
      if (!seen.has(f.path)) {
        result.push({ path: f.path, name: f.name, open: false });
        seen.add(f.path);
      }
    }
  }

  for (const r of (state.settings.recents || [])) {
    if (!seen.has(r.path)) {
      result.push({ path: r.path, name: r.name, open: false });
      seen.add(r.path);
    }
  }

  return result;
}

function toggleSwitcher(force) {
  __swOpen = typeof force === "boolean" ? force : !__swOpen;
  els.switcher.classList.toggle("open", __swOpen);
  if (__swOpen) {
    els.switcherInput.value = "";
    __swIndex = 0;
    renderSwitcher("");
    els.switcherInput.focus();
  }
}

function renderSwitcher(query) {
  const all = switcherFiles();
  if (query.trim()) {
    __swFiltered = all
      .map(f => ({ ...f, score: fuzzyScore(query.toLowerCase(), f.name.toLowerCase()) }))
      .filter(f => f.score > 0)
      .sort((a, b) => b.score - a.score);
  } else {
    __swFiltered = all;
  }
  __swIndex = Math.min(__swIndex, Math.max(0, __swFiltered.length - 1));
  els.switcherList.innerHTML = __swFiltered.slice(0, 50).map((f, i) => `
    <div class="sw-item${i === __swIndex ? " active" : ""}" data-sw-idx="${i}">
      <span class="sw-name">${escapeHtml(f.name)}</span>
      ${f.dirty ? '<span class="sw-badge dirty" title="Unsaved">•</span>' : ''}
      ${f.open ? '<span class="sw-badge">open</span>' : ''}
      <span class="sw-path">${escapeHtml(f.path || "(unsaved)")}</span>
    </div>
  `).join("");
}

els.switcher.addEventListener("click", (e) => {
  if (e.target === els.switcher) toggleSwitcher(false);
});

// =====================================================================
// GLOBAL FOLDER SEARCH
// =====================================================================

let __gsOpen = false;
let __gsTimer = null;

function toggleGSearch(force) {
  __gsOpen = typeof force === "boolean" ? force : !__gsOpen;
  els.gsearch.classList.toggle("open", __gsOpen);
  if (__gsOpen) {
    els.gsearchInput.value = "";
    els.gsearchResults.innerHTML = "";
    els.gsearchInput.focus();
  }
}

async function runGSearch(query) {
  if (!invoke || !state.folder) {
    els.gsearchResults.innerHTML = `<div class="gs-empty">Open a folder first (${MOD_LABEL}+Shift+O).</div>`;
    return;
  }
  if (!query.trim()) { els.gsearchResults.innerHTML = ""; return; }
  const caseSensitive = document.getElementById("gsearch-case").checked;
  els.gsearchResults.innerHTML = `<div class="gs-empty">Searching…</div>`;
  try {
    const hits = await invoke("search_folder", { path: state.folder.path, query: query.trim(), caseSensitive });
    renderGSearchResults(hits, query.trim(), caseSensitive);
  } catch (err) {
    els.gsearchResults.innerHTML = `<div class="gs-empty">Search failed: ${escapeHtml(String(err))}</div>`;
  }
}

function renderGSearchResults(hits, query, caseSensitive) {
  if (!hits.length) {
    els.gsearchResults.innerHTML = `<div class="gs-empty">No results for "${escapeHtml(query)}".</div>`;
    return;
  }
  // Group by file path
  const groups = new Map();
  for (const h of hits) {
    if (!groups.has(h.path)) groups.set(h.path, { name: h.name, path: h.path, hits: [] });
    groups.get(h.path).hits.push(h);
  }
  const re = caseSensitive ? new RegExp(escapeRegex(query), "g") : new RegExp(escapeRegex(query), "gi");
  let html = "";
  for (const [, g] of groups) {
    const rows = g.hits.map(h => {
      const highlighted = escapeHtml(h.text).replace(
        re, m => `<mark class="gs-mark">${m}</mark>`
      );
      return `<div class="gs-row" data-gs-path="${escapeHtml(h.path)}" data-gs-line="${h.line}">
        <span class="gs-loc">L${h.line}</span>
        <span class="gs-text">${highlighted}</span>
      </div>`;
    }).join("");
    html += `<div class="gs-file"><div class="gs-file-name">${escapeHtml(g.name)}<span class="gs-file-path">${escapeHtml(g.path)}</span></div>${rows}</div>`;
  }
  html += `<div class="gs-footer">${hits.length} match${hits.length !== 1 ? "es" : ""} in ${groups.size} file${groups.size !== 1 ? "s" : ""}</div>`;
  els.gsearchResults.innerHTML = html;
}

function escapeRegex(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

els.gsearch.addEventListener("click", (e) => {
  if (e.target === els.gsearch) toggleGSearch(false);
});

document.getElementById("btn-gsearch-close").addEventListener("click", () => toggleGSearch(false));

els.gsearchInput.addEventListener("input", () => {
  clearTimeout(__gsTimer);
  __gsTimer = setTimeout(() => runGSearch(els.gsearchInput.value), 300);
});

document.getElementById("gsearch-case").addEventListener("change", () => {
  if (els.gsearchInput.value.trim()) runGSearch(els.gsearchInput.value);
});

els.gsearchInput.addEventListener("keydown", (e) => {
  if (e.key === "Escape") toggleGSearch(false);
});

els.gsearchResults.addEventListener("click", (e) => {
  const row = e.target.closest("[data-gs-path]");
  if (!row) return;
  const { gsPath, gsLine } = row.dataset;
  const existing = state.files.find(f => f.path === gsPath);
  const goToLine = () => { toggleGSearch(false); jumpToLine(+gsLine); };
  if (existing) {
    setActive(existing.id);
    goToLine();
  } else if (invoke) {
    invoke("open_file_at", { path: gsPath })
      .then(file => { adoptOpenedFile(file); goToLine(); })
      .catch(err => console.error("gsearch open failed", err));
  }
});

els.switcherInput.addEventListener("input", () => {
  __swIndex = 0;
  renderSwitcher(els.switcherInput.value);
});

els.switcherInput.addEventListener("keydown", (e) => {
  if (e.key === "Escape") { toggleSwitcher(false); return; }
  if (e.key === "ArrowDown") {
    e.preventDefault();
    __swIndex = Math.min(__swFiltered.length - 1, __swIndex + 1);
    renderSwitcher(els.switcherInput.value);
    return;
  }
  if (e.key === "ArrowUp") {
    e.preventDefault();
    __swIndex = Math.max(0, __swIndex - 1);
    renderSwitcher(els.switcherInput.value);
    return;
  }
  if (e.key === "Enter") {
    const f = __swFiltered[__swIndex];
    if (f) { switcherActivate(f); toggleSwitcher(false); }
    return;
  }
});

els.switcherList.addEventListener("click", (e) => {
  const item = e.target.closest("[data-sw-idx]");
  if (!item) return;
  const f = __swFiltered[parseInt(item.dataset.swIdx, 10)];
  if (f) { switcherActivate(f); toggleSwitcher(false); }
});

function switcherActivate(entry) {
  if (entry.id) {
    // Path-less draft already in the buffer — just switch to it.
    setActive(entry.id);
    return;
  }
  if (entry.open) {
    const f = state.files.find(x => x.path === entry.path);
    if (f) { setActive(f.id); return; }
  }
  openRecent(entry.path);
}

function renderPalette(query) {
  __palFiltered = filterCommands(query);
  if (__palIndex >= __palFiltered.length) __palIndex = Math.max(0, __palFiltered.length - 1);
  const list = document.getElementById("palette-list");
  if (!__palFiltered.length) {
    list.innerHTML = `<div class="palette-empty">No matching commands.</div>`;
    return;
  }
  list.innerHTML = __palFiltered.map((c, i) => {
    const sc = c.shortcut || shortcutFor(c.id);
    return `
      <div class="palette-row${i === __palIndex ? " active" : ""}${(c._disabled || c._dim) ? " disabled" : ""}" data-pal="${i}">
        <span class="palette-row-label">${escapeHtml(c.label)}</span>
        ${c.custom ? `<span class="palette-row-tag">custom</span>` : ""}
        ${sc ? `<span class="palette-row-kbd">${escapeHtml(sc)}</span>` : ""}
      </div>
    `;
  }).join("");
  // Scroll active row into view
  const active = list.querySelector(".palette-row.active");
  if (active) active.scrollIntoView({ block: "nearest" });
}

// Command synonyms — alternative search terms that pull related commands to
// the top. The text gets stitched into each match's haystack so fuzzyScore
// can hit them. Map key = a phrase (or word) the user might type, value = an
// array of substrings to match against command label/keywords.
const COMMAND_SYNONYMS = {
  "zen":         ["distraction", "chrome"],
  "focus":       ["distraction", "focus mode"],
  "toc":         ["table of contents"],
  "rename":      ["save as"],
  "preferences": ["settings"],
  "pref":        ["settings"],
  "config":      ["settings"],
  "format":      ["bold", "italic", "code", "strike"],
  "files":       ["sidebar", "folder"],
  "explorer":    ["sidebar"],
  "shortcut":    ["palette"],
  "wrap":        ["bold", "italic"],
  "trash":       ["delete", "close"],
  "indent":      ["gutter"],
};

function applySynonyms(needle) {
  const extras = [];
  for (const [k, vs] of Object.entries(COMMAND_SYNONYMS)) {
    if (needle.includes(k)) extras.push(...vs);
  }
  return extras;
}

function commandAvailable(c) {
  const a = activeFile();
  const hasPath = !!(a && a.path);
  switch (c.id) {
    case "save":          return !!a && (!!a.path || (a && a.dirty));
    case "save-as":       return !!a;
    case "close":
    case "close-others":
    case "close-right":   return !!a;
    case "reopen-closed": return state.closedTabStack.length > 0;
    case "reload":        return hasPath;
    case "open-folder":   return true;
    default:              return true;
  }
}

function filterCommands(q) {
  const all = allCommands();
  const needle = q.trim().toLowerCase();
  const recent = state.settings.paletteRecent || [];
  const recentIdx = new Map(recent.map((id, i) => [id, recent.length - i])); // higher = more recent

  if (!needle) {
    // Empty query: surface recents first (in MRU order), then the static list.
    const recentCmds = recent
      .map(id => all.find(c => c.id === id))
      .filter(Boolean);
    const rest = all.filter(c => !recentIdx.has(c.id));
    return [...recentCmds, ...rest].map(c => ({
      ...c,
      _disabled: !commandAvailable(c),
      _dim: c.needsPandoc && !state.pandocVersion,
    }));
  }

  const synExtras = applySynonyms(needle).join(" ");
  return all
    .map(c => {
      const hay = (c.label + " " + (c.kw || "") + " " + synExtras).toLowerCase();
      let score = fuzzyScore(needle, hay);
      // Recent bonus: give recently-run commands a leg up when they're tied.
      if (score !== -Infinity && recentIdx.has(c.id)) score += 5 + recentIdx.get(c.id);
      return { cmd: c, score };
    })
    .filter(x => x.score !== -Infinity)
    .sort((a, b) => b.score - a.score)
    .map(x => ({
      ...x.cmd,
      _disabled: !commandAvailable(x.cmd),
      _dim: x.cmd.needsPandoc && !state.pandocVersion,
    }));
}

// Subsequence fuzzy match: every char in `needle` must appear in `hay` in
// order. Score rewards consecutive runs and earlier matches.
function fuzzyScore(needle, hay) {
  let score = 0;
  let j = 0;
  let streak = 0;
  for (let i = 0; i < hay.length && j < needle.length; i++) {
    if (hay[i] === needle[j]) {
      streak++;
      score += 1 + streak * 2;
      if (i < 12) score += (12 - i); // earlier matches win
      j++;
    } else {
      streak = 0;
    }
  }
  if (j < needle.length) return -Infinity;
  return score;
}
const tauriEvent = window.__TAURI__ && window.__TAURI__.event;
if (tauriEvent) {
  tauriEvent.listen("file-changed", (e) => {
    const path = typeof e.payload === "string" ? e.payload : (e.payload && e.payload.path);
    if (path) onExternalChange(path);
  });
  // Tauri 2 emits one of these depending on platform/version; listen to both.
  const onDrop = async (e) => {
    const payload = e.payload || {};
    const paths = payload.paths || (Array.isArray(payload) ? payload : []);
    if (!paths || !paths.length) return;
    for (const p of paths) {
      if (!/\.(md|markdown|mdx|txt)$/i.test(p)) continue;
      try {
        const file = await invoke("open_file_at", { path: p });
        adoptOpenedFile(file);
      } catch (err) {
        console.warn("drop open failed", p, err);
      }
    }
  };
  tauriEvent.listen("tauri://drag-drop", onDrop);
  tauriEvent.listen("tauri://file-drop", onDrop);

  tauriEvent.listen("share-status", (e) => {
    const ev = e.payload;
    if (!ev) return;
    if (ev.status === "waiting") {
      // peer_id on "waiting" is our own EndpointId — use it as the ticket for the send section
      const ticket = ev.peer_id || (state.sharing.sendStatus && state.sharing.sendStatus.ticket) || "";
      state.sharing.sendStatus = { status: "waiting", ticket, message: null };
      // Back to waiting means the pending request was resolved
      if (!ev.peer_id) state.sharing.pendingRequest = null;
    } else {
      state.sharing.sendStatus = {
        status: ev.status,
        ticket: (state.sharing.sendStatus && state.sharing.sendStatus.ticket) || "",
        message: ev.message || null,
      };
      if (["done","error","cancelled"].includes(ev.status)) {
        state.sharing.pendingRequest = null;
      }
    }
    if (state.shareOpen) renderSharePanel();
  });

  tauriEvent.listen("share-connection-request", (e) => {
    const ev = e.payload;
    if (!ev) return;
    state.sharing.pendingRequest = ev;
    // Auto-open the share panel so the user sees the request
    if (!state.shareOpen) toggleShare(true);
    else renderSharePanel();
  });

  tauriEvent.listen("share-auto-blocked", (e) => {
    const ev = e.payload;
    if (!ev) return;
    // Briefly show a toast-style note in the share status (non-intrusive)
    if (state.shareOpen) renderSharePanel();
  });

  tauriEvent.listen("block-list-changed", async () => {
    await refreshBlockList();
    if (state.shareOpen) renderSharePanel();
  });

  // Live session — emitted from Rust on both sides once the bi-di stream
  // is established. The sender side binds the session to whatever file was
  // active when `share_document_start` was invoked; the receiver side binds
  // it to the newly-opened file (the receive flow stores its id below).
  tauriEvent.listen("share-session-started", (e) => {
    const ev = e.payload;
    if (!ev) return;
    // If we don't have a pending binding (e.g. the receiver path filled it
    // in before this event fired) the session_id may already match.
    const current = state.sharing.activeSession;
    if (current && current.sessionId === ev.session_id) {
      current.peerId = ev.peer_id;
      current.peerName = ev.peer_name;
      current.role = ev.role;
      return;
    }
    // Sender role: bind to the currently active file.
    const fileId = (ev.role === "sender" && activeFile()) ? activeFile().id : null;
    state.sharing.activeSession = {
      sessionId: ev.session_id,
      peerId: ev.peer_id,
      peerName: ev.peer_name,
      role: ev.role,
      fileId,
    };
  });

  tauriEvent.listen("share-remote-edit", (e) => {
    const ev = e.payload;
    if (!ev) return;
    applyRemoteEdit(ev.session_id, ev.content);
  });

  tauriEvent.listen("share-session-ended", (e) => {
    const ev = e.payload;
    if (!ev) return;
    const s = state.sharing.activeSession;
    if (s && s.sessionId === ev.session_id) {
      state.sharing.activeSession = null;
    }
  });
}

// ---------- AI (providers, skills, + dedicated panel) ----------
//
// Philosophy (see project_llm_philosophy memory):
// - Purely responsive, never predictive. User must intentfully invoke.
// - All entry points (palette, status-bar chip, sparkles button) funnel
//   into runLlmAction(skillId) and the AI settings panel.
// - Full observability: every event lands in <app_log_dir>/llm.log
//   AND on the llm://stream Tauri channel; the panel surfaces counts + tok/s.
// - Provider abstraction: a "provider" is either the built-in curated list,
//   a user-added local GGUF, or an OpenAI-compatible HTTP endpoint. The
//   backend takes a ProviderConfig per call and is otherwise stateless.
// - Skill abstraction: prompts live in JS as data (BUILTIN_SKILLS + user
//   overrides/custom entries in state.settings.llmSkills). The Rust backend
//   receives (label, system, user) and is prompt-agnostic.

// Built-in skill definitions. Prompts intentionally verbose — local models
// benefit from explicit constraints. User overrides are merged in resolveSkills().
const BUILTIN_SKILLS = [
  {
    id: "grammar",
    label: "Grammar pass",
    kw: "grammar fix punctuation editor",
    builtIn: true,
    systemPrompt:
      "You are a careful copy editor. Fix grammar, punctuation, and minor style issues " +
      "while preserving the author's voice and all markdown formatting " +
      "(headings, lists, links, emphasis, code spans, citations). " +
      "Output ONLY the corrected text — no preamble, no explanation, no trailing commentary.",
    userPromptTemplate: "Correct the following:\n\n{{input}}",
  },
  {
    id: "enrich_html",
    label: "Enrich with HTML/CSS",
    kw: "enrich html css style passthrough",
    builtIn: true,
    systemPrompt:
      "You are an HTML formatter for a markdown editor. " +
      "Convert the given text into ONE self-contained HTML block using semantic elements: " +
      "<figure>, <figcaption>, <aside>, <details>/<summary>, <dl>/<dt>/<dd>, " +
      "<table>/<thead>/<tbody>/<tr>/<th>/<td>, <blockquote>, <ul>/<ol>/<li>, or <p>. " +
      "Add inline styles only when they materially improve readability. " +
      "Do NOT wrap in <html>, <body>, <head>, or any document-level tags. " +
      "Output ONLY the HTML fragment. Stop immediately after the final closing tag — " +
      "no explanation, no markdown fences, no text after the closing tag.",
    userPromptTemplate: "Convert the following to a single HTML block:\n\n{{input}}",
  },
  {
    id: "consistency",
    label: "Consistency pass",
    kw: "consistency acronym terminology capitalisation",
    builtIn: true,
    systemPrompt:
      "You are a copy editor focused on consistency. Normalise capitalisation of acronyms, " +
      "terminology, and proper nouns across the passage. Preserve meaning and all markdown " +
      "formatting. Make no other changes. " +
      "Output ONLY the corrected text — no preamble, no explanation.",
    userPromptTemplate: "Normalise the following:\n\n{{input}}",
  },
  {
    id: "skill_writer",
    label: "Write / refine a skill",
    kw: "skill write create refine prompt engineering assistant",
    builtIn: true,
    systemPrompt:
      "You are an expert prompt engineer for simple-mark, a markdown editor with an " +
      "LLM skill system. Each skill has a system prompt (role + hard constraints) and " +
      "a user template (the per-invocation message, with {{input}} where selected text goes). " +
      "The editor renders standard markdown plus inline HTML/CSS: semantic elements " +
      "(blockquote, figure, aside, details, dl, table) and inline styles are all permitted. " +
      "When writing prompts, be explicit about output format (e.g. 'return only …', " +
      "'no preamble', 'preserve all markdown formatting'). One skill = one clear task. " +
      "Output ONLY the following structure, no other text:\n\n" +
      "SYSTEM:\n<system prompt>\n\nUSER TEMPLATE:\n<user template using {{input}}>",
    userPromptTemplate:
      "Write or refine this skill description into a system prompt and user template:\n\n{{input}}",
  },
];

// Returns the live skill list: built-ins merged with any user overrides,
// followed by user-created custom skills.
function resolveSkills() {
  const saved = state.settings.llmSkills || [];
  const builtinIds = new Set(BUILTIN_SKILLS.map(b => b.id));
  const overrideMap = new Map(saved.filter(s => builtinIds.has(s.id)).map(s => [s.id, s]));
  const customs = saved.filter(s => !builtinIds.has(s.id));
  const builtIns = BUILTIN_SKILLS.map(b => {
    const ov = overrideMap.get(b.id) || {};
    return { ...b, ...ov, builtIn: true, modified: overrideMap.has(b.id) };
  });
  return [...builtIns, ...customs];
}

// Probed via `llm_status`. Shape:
//   { feature_enabled, backend, device, loaded_local_repo, loaded_local_file }
state.llm = state.llm || null;
state.llmCurated = state.llmCurated || [];          // built-in models from backend
state.llmSettingsOpen = false;                       // dedicated panel state
state.__llmEditing = null;                           // in-progress provider add/edit form
state.__llmEditingSkill = null;                      // in-progress skill edit state

const _llmActive = {
  streamId:     null,
  skill:        null,   // resolved skill object for the running action
  textarea:     null,
  selStart:     0,
  selEnd:       0,
  input:        "",
  output:       "",
  reasoning:    "",
  promptTokens: 0,
};

// ---- init + status ----

async function initLlm() {
  if (!invoke) return;
  try {
    const [status, curated] = await Promise.all([
      invoke("llm_status"),
      invoke("llm_curated_models"),
    ]);
    state.llm = status;
    state.llmCurated = curated || [];
  } catch (err) {
    console.warn("llm init failed", err);
    state.llm = { feature_enabled: false, backend: "n/a", device: "n/a", loaded_local_repo: null, loaded_local_file: null };
    state.llmCurated = [];
  }
  // Migrate old `llmModel` setting from earlier slices.
  if (state.settings.llmModel && !state.settings.llmActive) {
    state.settings.llmActive = { providerId: "curated", modelId: state.settings.llmModel };
    delete state.settings.llmModel;
    saveSettings();
  }
  // Surface sparkles button when feature is compiled in; remove it entirely when not.
  const btn = document.getElementById("btn-llm-settings");
  if (btn) {
    if (state.llm.feature_enabled) btn.hidden = false;
    else btn.remove();
  }
  renderStatus();
  if (state.llmSettingsOpen) renderLlmSettings();
}

// Compile-time + runtime gate.
function llmAvailable() {
  return !!(state.llm && state.llm.feature_enabled && state.settings.llmEnabled && getActive());
}

// ---- active provider / model resolution ----

function getActive() {
  return state.settings.llmActive || null;
}

function getActiveProviderEntry() {
  const a = getActive();
  if (!a) return null;
  if (a.providerId === "curated") {
    return { kind: "curated", modelId: a.modelId };
  }
  const p = (state.settings.llmProviders || []).find(x => x.id === a.providerId);
  return p ? { kind: p.kind, provider: p, modelId: a.modelId } : null;
}

function getActiveLabel() {
  const e = getActiveProviderEntry();
  if (!e) return "(none)";
  if (e.kind === "curated") {
    const m = state.llmCurated.find(x => x.id === e.modelId);
    return m ? m.label : e.modelId;
  }
  if (e.kind === "local-custom") return `${e.provider.label} (local)`;
  if (e.kind === "openai-compatible") return `${e.provider.label} · ${e.modelId}`;
  return "(unknown)";
}

// Build the JSON the backend expects on llm_run_action.
function buildProviderPayload() {
  const e = getActiveProviderEntry();
  if (!e) return null;
  if (e.kind === "curated") {
    return { kind: "local_curated", model_id: e.modelId };
  }
  if (e.kind === "local-custom") {
    return {
      kind: "local_custom",
      label: e.provider.label,
      repo:  e.provider.repo,
      file:  e.provider.file,
      tok_repo: e.provider.tokRepo,
    };
  }
  if (e.kind === "openai-compatible") {
    return {
      kind: "openai_compatible",
      label: e.provider.label,
      base_url: e.provider.baseUrl,
      api_key: e.provider.apiKey || null,
      model: e.modelId,
    };
  }
  return null;
}

function setActiveLlm(providerId, modelId) {
  state.settings.llmActive = { providerId, modelId };
  saveSettings();
  renderStatus();
  if (state.llmSettingsOpen) renderLlmSettings();
}

function addProvider(p) {
  const id = "p-" + Math.random().toString(36).slice(2, 10);
  const entry = { id, ...p };
  state.settings.llmProviders = [...(state.settings.llmProviders || []), entry];
  // Auto-select first model of the new provider so the user can use it immediately.
  const firstModel = entry.kind === "local-custom"
    ? entry.repo + "/" + entry.file
    : (entry.models && entry.models[0]) || entry.model || "";
  setActiveLlm(id, firstModel);
}

function removeProvider(id) {
  const list = (state.settings.llmProviders || []).filter(p => p.id !== id);
  state.settings.llmProviders = list;
  if (state.settings.llmActive && state.settings.llmActive.providerId === id) {
    state.settings.llmActive = { providerId: "curated", modelId: (state.llmCurated[0] && state.llmCurated[0].id) || "" };
  }
  saveSettings();
  renderStatus();
  if (state.llmSettingsOpen) renderLlmSettings();
}

// ---- palette + status chip ----

function llmCommands() {
  if (!state.llm || !state.llm.feature_enabled) return [];
  if (!state.settings.llmEnabled) {
    return [{
      id:    "ai-enable",
      label: "AI: Open AI settings (currently disabled)",
      kw:    "ai llm settings enable open",
      run:   () => toggleLlmSettings(true),
    }];
  }
  return [
    ...resolveSkills().map(s => ({
      id:    `ai-skill-${s.id}`,
      label: `AI: ${s.label}`,
      kw:    `ai llm ${s.kw}`,
      run:   () => runLlmAction(s.id),
    })),
    { id:    "ai-settings",
      label: "AI: Open AI settings",
      kw:    "ai llm settings provider model configure",
      run:   () => toggleLlmSettings(true) },
    { id:    "ai-skills",
      label: "AI: Manage skills",
      kw:    "ai llm skill prompt manage edit custom",
      run:   () => toggleLlmSettings(true) },
  ];
}

function llmStatusChipHtml() {
  const s = state.llm;
  if (!s || !s.feature_enabled) return "";
  if (!state.settings.llmEnabled) {
    return `<span class="group status-llm" data-status="llm" title="AI features are off. Click to open AI settings.">ai off</span>`;
  }
  const tip = `Active: ${getActiveLabel()} · ${s.device} · click for AI settings`;
  return `<span class="group status-llm loaded" data-status="llm" title="${escapeHtml(tip)}">${escapeHtml(s.device)}</span>`;
}

// ---- action invocation ----

async function runLlmAction(skillId) {
  if (!llmAvailable()) {
    if (state.llm && state.llm.feature_enabled) {
      showWlToast("Enable AI in the AI settings panel first.");
      toggleLlmSettings(true);
    } else {
      showWlToast("Local AI not compiled in. Rebuild with --features llm or add a remote provider.");
    }
    return;
  }
  const provider = buildProviderPayload();
  if (!provider) {
    showWlToast("No active model — pick one in AI settings.");
    toggleLlmSettings(true);
    return;
  }
  const skill = resolveSkills().find(s => s.id === skillId);
  if (!skill) { showWlToast("Unknown skill: " + skillId); return; }

  const ta = document.getElementById("editor-area");
  if (!ta) {
    showWlToast("Switch to edit mode first.");
    return;
  }
  const start = ta.selectionStart, end = ta.selectionEnd;
  const input = ta.value.slice(start, end);
  if (!input.trim()) {
    showWlToast("Select some text to send to the model.");
    return;
  }

  const userMsg = skill.userPromptTemplate.replace("{{input}}", input);
  // Budget: generous enough not to truncate, capped so small models don't run forever.
  const maxTokens = Math.min(2048, Math.max(512, input.length));

  _llmActive.skill        = skill;
  _llmActive.textarea     = ta;
  _llmActive.selStart     = start;
  _llmActive.selEnd       = end;
  _llmActive.input        = input;
  _llmActive.output       = "";
  _llmActive.reasoning    = "";
  _llmActive.promptTokens = 0;
  _llmActive.streamId     = null;

  openLlmPanel(skill);

  try {
    _llmActive.streamId = await invoke("llm_run_action", {
      args: { label: skill.label, system: skill.systemPrompt, user: userMsg, provider,
              maxTokens },
    });
  } catch (err) {
    setLlmPanelError(String(err));
  }
}

async function refineLlmAction(refineText) {
  if (!_llmActive.skill || !_llmActive.output) return;
  const provider = buildProviderPayload();
  if (!provider) {
    showWlToast("No active model.");
    return;
  }
  const prior   = _llmActive.output;
  const skill   = _llmActive.skill;
  const input   = _llmActive.input || "";
  const userMsg = skill.userPromptTemplate.replace("{{input}}", input);

  _llmActive.output       = "";
  _llmActive.reasoning    = "";
  _llmActive.promptTokens = 0;
  _llmActive.streamId     = null;

  const out = document.getElementById("llm-output");
  out.textContent = "";
  out.classList.add("streaming");
  setReasoningText("");
  document.getElementById("llm-accept").disabled = true;
  document.getElementById("llm-refine").disabled = true;
  document.getElementById("llm-refine").value    = "";

  const maxTokens = Math.min(2048, Math.max(512, input.length));
  try {
    _llmActive.streamId = await invoke("llm_run_action", {
      args: { label: skill.label, system: skill.systemPrompt, user: userMsg, provider,
              priorAssistant: prior, refine: refineText, maxTokens },
    });
  } catch (err) {
    setLlmPanelError(String(err));
  }
}

// ---- action panel (slide-out, right side) ----

function openLlmPanel(skill) {
  const panel = document.getElementById("llm-panel");
  panel.hidden = false;
  requestAnimationFrame(() =>
    requestAnimationFrame(() => panel.classList.add("open"))
  );
  document.getElementById("llm-action-title").textContent = skill.label;
  document.getElementById("llm-output").textContent = "";
  document.getElementById("llm-output").classList.add("streaming");
  document.getElementById("llm-loading-state").hidden = true;
  setReasoningText("");
  document.getElementById("llm-accept").disabled = true;
  document.getElementById("llm-tokens").textContent = "— in · — out";
  document.getElementById("llm-tps").textContent    = "— tok/s";
  document.getElementById("llm-panel-device").textContent =
    (state.llm && state.llm.device) || "";
}

function closeLlmPanel() {
  const id = _llmActive.streamId;
  if (id && invoke) {
    invoke("llm_cancel", { streamId: id }).catch(() => {});
  }
  const panel = document.getElementById("llm-panel");
  panel.classList.remove("open");
  setTimeout(() => { panel.hidden = true; }, 220);
  _llmActive.streamId = null;
  _llmActive.textarea = null;
  _llmActive.output   = "";
  _llmActive.reasoning = "";
}

function setLlmPanelError(msg) {
  const out = document.getElementById("llm-output");
  out.classList.remove("streaming");
  out.textContent = "Error: " + msg;
  document.getElementById("llm-accept").disabled = true;
}

function setReasoningText(text) {
  const wrap = document.getElementById("llm-reasoning");
  const body = document.getElementById("llm-reasoning-body");
  if (!wrap || !body) return;
  if (!text) {
    wrap.hidden = true;
    body.textContent = "";
  } else {
    wrap.hidden = false;
    body.textContent = text;
    body.scrollTop = body.scrollHeight;
  }
}

function handleLlmEvent(ev) {
  // Loading events arrive before the invoke promise resolves (and before
  // _llmActive.streamId is set), so guard only on panel visibility for them.
  const loadingEl = document.getElementById("llm-loading-state");
  const loadingMsg = document.getElementById("llm-loading-msg");
  if (ev.kind === "loading") {
    if (!loadingEl) return;
    const msg = ev.message || "Loading model…";
    const isDownload = /download/i.test(msg) || /first use/i.test(msg);
    loadingMsg.textContent = isDownload
      ? msg + " This may take several minutes."
      : msg;
    loadingEl.hidden = false;
    return;
  }

  if (!_llmActive.streamId || ev.stream_id !== _llmActive.streamId) return;

  const out      = document.getElementById("llm-output");
  const toksEl   = document.getElementById("llm-tokens");
  const tpsEl    = document.getElementById("llm-tps");
  const acceptEl = document.getElementById("llm-accept");
  if (ev.kind === "request") {
    if (loadingEl) loadingEl.hidden = true;
    _llmActive.promptTokens = ev.prompt_tokens;
    toksEl.textContent = `${ev.prompt_tokens} in · 0 out`;
    out.textContent = "";
    if (state.llm && ev.model) {
      // Track newly-loaded local model on the status side.
      if (ev.backend && ev.backend.startsWith("local")) {
        state.llm.loaded_local_repo = ev.model;
      }
    }
  } else if (ev.kind === "token") {
    if (ev.token_kind === "reasoning") {
      _llmActive.reasoning += ev.text;
      setReasoningText(_llmActive.reasoning);
    } else {
      _llmActive.output += ev.text;
      out.textContent = _llmActive.output;
      out.scrollTop = out.scrollHeight;
    }
    toksEl.textContent = `${_llmActive.promptTokens} in · ${ev.index + 1} out`;
  } else if (ev.kind === "done") {
    out.classList.remove("streaming");
    toksEl.textContent = `${_llmActive.promptTokens} in · ${ev.completion_tokens} out`;
    tpsEl.textContent  = `${ev.tokens_per_sec.toFixed(1)} tok/s`;
    if (_llmActive.output) {
      acceptEl.disabled = false;
      const refineEl = document.getElementById("llm-refine");
      refineEl.disabled = false;
      refineEl.placeholder = "Refine: e.g. make it warmer";
    }
  } else if (ev.kind === "cancelled") {
    if (loadingEl) loadingEl.hidden = true;
    out.classList.remove("streaming");
    out.textContent = out.textContent + "\n\n[cancelled]";
    acceptEl.disabled = true;
  } else if (ev.kind === "error") {
    if (loadingEl) loadingEl.hidden = true;
    setLlmPanelError(`${ev.stage}: ${ev.message}`);
  }
}

function acceptLlmOutput() {
  const ta = _llmActive.textarea;
  if (!ta || !_llmActive.output) return;
  const v = ta.value;
  ta.value = v.slice(0, _llmActive.selStart) + _llmActive.output + v.slice(_llmActive.selEnd);
  const caret = _llmActive.selStart + _llmActive.output.length;
  ta.setSelectionRange(caret, caret);
  flushEdit(ta);
  closeLlmPanel();
}

// ---- dedicated AI settings panel ----

function toggleLlmSettings(force) {
  state.llmSettingsOpen = (typeof force === "boolean") ? force : !state.llmSettingsOpen;
  els.llmPanel.classList.toggle("open", state.llmSettingsOpen);
  els.llmOverlay.classList.toggle("open", state.llmSettingsOpen);
  if (state.llmSettingsOpen) renderLlmSettings();
}

function renderLlmSettings() {
  if (!els.llmBody) return;
  const t = state.settings;
  if (!state.llm) {
    els.llmBody.innerHTML = `<div class="hint">Probing AI subsystem…</div>`;
    return;
  }

  const featureBanner = state.llm.feature_enabled
    ? `<div class="hint">Local backend compiled in (mistral.rs · device: <strong>${esc(state.llm.device)}</strong>). Remote backends are always available.</div>`
    : `<div class="hint">Local backend <strong>not</strong> compiled in. To run models on this machine, rebuild with <code>cargo tauri dev -- --features llm</code> (or <code>llm-cuda</code> / <code>llm-metal</code>). You can still add remote providers below.</div>`;

  const enableToggle = `
    <div class="llm-row">
      <label class="llm-toggle">
        <input type="checkbox" id="llm-enable-toggle"${t.llmEnabled ? " checked" : ""}/>
        <span>Enable AI</span>
      </label>
      <div class="hint">Until this is on, no model loads and no AI palette entries appear. Off by default — the editor never reaches out unless you ask.</div>
    </div>
  `;

  return (els.llmBody.innerHTML = `
    ${featureBanner}
    ${enableToggle}
    ${renderLlmActiveSection()}
    ${renderLlmSkillsSection()}
    ${renderLlmCuratedSection()}
    ${renderLlmProvidersSection()}
    ${renderLlmAddProvider()}
  `, undefined);
}

// ---- skill management ----

const SKILL_GUIDE = `
Writing good skills comes down to two prompts:

**System prompt** — sets the model's role and hard constraints. Be specific about
what to return and what NOT to do. "Return only the corrected text" beats "improve
the text." Smaller local models need more explicit rules than large hosted ones.

**User template** — the message sent per invocation. Use \`{{input}}\` exactly where
the editor selection should appear. Everything around it is context and framing.

Tips:
- One skill = one clearly-defined task. Don't combine grammar + rewording.
- "Preserve all markdown formatting" is almost always worth saying.
- "Return only …" eliminates preamble noise from smaller models.
- The enrich_html skill needs awareness of what HTML the app can render —
  mention semantic elements (blockquote, figure, aside, details) and that
  inline CSS is permitted.
- The skill_writer skill can help you draft prompts — select a description
  of what you want, run it, and paste the output into a new skill.
`.trim();

function renderSkillGuideHtml() {
  // Render SKILL_GUIDE mini-markdown: bold, inline-code, bullet lines, paragraphs.
  const lines = SKILL_GUIDE.split("\n");
  let html = "";
  let inList = false;
  for (const raw of lines) {
    const line = escapeHtml(raw)
      .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
      .replace(/`([^`]+)`/g, "<code>$1</code>");  // backticks safe here (not in template literal)
    if (line.startsWith("- ")) {
      if (!inList) { html += "<ul>"; inList = true; }
      html += `<li>${line.slice(2)}</li>`;
    } else {
      if (inList) { html += "</ul>"; inList = false; }
      html += line === "" ? "<br>" : `<p>${line}</p>`;
    }
  }
  if (inList) html += "</ul>";
  return html;
}

function renderLlmSkillsSection() {
  if (!state.settings.llmEnabled) return "";
  const e = state.__llmEditingSkill;
  if (e) return renderLlmSkillEditor(e);

  const skills = resolveSkills();
  const rows = skills.map(s => {
    const modBadge = s.modified
      ? `<span class="llm-skill-badge modified" title="Prompt customised">edited</span>`
      : "";
    const builtBadge = `<span class="llm-skill-badge${s.builtIn ? "" : " custom"}">${s.builtIn ? "built-in" : "custom"}</span>`;
    const resetBtn = s.modified
      ? `<button class="llm-skill-btn" data-skill-reset="${esc(s.id)}" title="Reset to default prompt">reset</button>`
      : "";
    const deleteBtn = !s.builtIn
      ? `<button class="llm-skill-btn danger" data-skill-delete="${esc(s.id)}" title="Delete skill">${icon("trash", 12)}</button>`
      : "";
    return `
      <div class="llm-skill-row${s.modified ? " modified" : ""}">
        <span class="llm-skill-name">${escapeHtml(s.label)}</span>
        ${builtBadge}${modBadge}
        <div class="llm-skill-actions">
          ${resetBtn}
          <button class="llm-skill-btn" data-skill-edit="${esc(s.id)}" title="Edit skill">${icon("edit", 12)}</button>
          ${deleteBtn}
        </div>
      </div>`;
  }).join("");

  return `
    <div class="llm-section">
      <div class="llm-section-head">
        <span class="llm-section-title">Skills</span>
        <button class="llm-add-btn compact" id="llm-skill-new">${icon("plus", 11)} New skill</button>
      </div>
      <div class="llm-skill-list">${rows}</div>
      <details class="llm-skill-guide">
        <summary>How to write skills</summary>
        <div class="llm-skill-guide-body">${renderSkillGuideHtml()}</div>
      </details>
    </div>`;
}

function renderLlmSkillEditor(e) {
  const isNew = !e.id;
  const title = isNew ? "New skill" : (e.builtIn ? "Edit built-in skill" : "Edit skill");
  const canReset = !isNew && e.builtIn && e.modified;
  return `
    <div class="llm-section">
      <div class="llm-section-head">
        <span class="llm-section-title">${escapeHtml(title)}</span>
        <button class="llm-skill-btn" id="llm-skill-cancel" title="Back to list">${icon("x", 12)}</button>
      </div>
      <div class="llm-add-form">
        <label class="llm-field">
          <span>Label</span>
          <input id="llm-skill-label" value="${esc(e.label || "")}" placeholder="e.g. Reword for clarity"/>
        </label>
        <label class="llm-field">
          <span>Palette keywords <small>(space-separated, for search)</small></span>
          <input id="llm-skill-kw" value="${esc(e.kw || "")}" placeholder="e.g. reword rephrase clarity tone"/>
        </label>
        <div class="llm-prompt-field">
          <span class="llm-prompt-label">System prompt</span>
          <textarea id="llm-skill-system" class="llm-prompt-textarea system" rows="7" spellcheck="false">${escapeHtml(e.systemPrompt || "")}</textarea>
          <span class="llm-prompt-hint">Sets the model role and constraints — what to do and what not to do.</span>
        </div>
        <div class="llm-prompt-field">
          <span class="llm-prompt-label">User prompt template</span>
          <textarea id="llm-skill-user" class="llm-prompt-textarea template" rows="5" spellcheck="false">${escapeHtml(e.userPromptTemplate || "")}</textarea>
          <span class="llm-prompt-hint">Use <code>{{input}}</code> where the selected text should appear.</span>
        </div>
        <div class="llm-add-row">
          <button class="llm-action primary" id="llm-skill-save">Save</button>
          <button class="llm-action" id="llm-skill-cancel-foot">Cancel</button>
          ${canReset ? `<button class="llm-action" id="llm-skill-reset-inline" title="Discard edits and restore original prompts">Reset to default</button>` : ""}
        </div>
      </div>
    </div>`;
}

function startEditSkill(id) {
  const skill = resolveSkills().find(s => s.id === id);
  if (!skill) return;
  state.__llmEditingSkill = { ...skill };
  renderLlmSettings();
}

function startNewSkill() {
  state.__llmEditingSkill = {
    id: null,
    label: "",
    kw: "",
    builtIn: false,
    modified: false,
    systemPrompt: "",
    userPromptTemplate: "{{input}}",
  };
  renderLlmSettings();
}

function cancelEditSkill() {
  state.__llmEditingSkill = null;
  renderLlmSettings();
}

function commitEditSkill() {
  const e = state.__llmEditingSkill;
  if (!e) return;
  const get = id => (document.getElementById(id) || {}).value || "";
  const label = get("llm-skill-label").trim();
  const kw    = get("llm-skill-kw").trim();
  const sys   = get("llm-skill-system").trim();
  const tmpl  = get("llm-skill-user").trim();
  if (!label)             { showWlToast("Give the skill a label."); return; }
  if (!sys)               { showWlToast("System prompt is required."); return; }
  if (!tmpl)              { showWlToast("User template is required."); return; }
  if (!tmpl.includes("{{input}}")) { showWlToast("User template must contain {{input}}."); return; }

  const saved = [...(state.settings.llmSkills || [])];

  if (e.builtIn) {
    // Store only the override fields for built-ins.
    const idx = saved.findIndex(s => s.id === e.id);
    const override = { id: e.id, label, kw, systemPrompt: sys, userPromptTemplate: tmpl };
    if (idx >= 0) saved[idx] = override; else saved.push(override);
  } else if (e.id) {
    // Update existing custom skill.
    const idx = saved.findIndex(s => s.id === e.id);
    const updated = { id: e.id, label, kw, builtIn: false, systemPrompt: sys, userPromptTemplate: tmpl };
    if (idx >= 0) saved[idx] = updated; else saved.push(updated);
  } else {
    // New custom skill.
    const id = "skill-" + Math.random().toString(36).slice(2, 10);
    saved.push({ id, label, kw, builtIn: false, systemPrompt: sys, userPromptTemplate: tmpl });
  }

  state.settings.llmSkills = saved;
  saveSettings();
  state.__llmEditingSkill = null;
  renderLlmSettings();
}

function deleteSkill(id) {
  if (!confirm(`Delete skill "${resolveSkills().find(s => s.id === id)?.label || id}"?`)) return;
  state.settings.llmSkills = (state.settings.llmSkills || []).filter(s => s.id !== id);
  saveSettings();
  renderLlmSettings();
}

function resetSkill(id) {
  state.settings.llmSkills = (state.settings.llmSkills || []).filter(s => s.id !== id);
  saveSettings();
  renderLlmSettings();
}

function renderLlmActiveSection() {
  const t = state.settings;
  if (!t.llmEnabled) return "";
  const active = getActive();
  const options = [];

  if (state.llm && state.llm.feature_enabled) {
    options.push(`<optgroup label="Curated (local)">${
      state.llmCurated.map(m => {
        const sel = (active && active.providerId === "curated" && active.modelId === m.id) ? " selected" : "";
        return `<option value="curated::${esc(m.id)}"${sel}>${esc(m.label)} — ~${m.approx_mb} MB${m.gpu_recommended ? " · GPU" : ""}</option>`;
      }).join("")
    }</optgroup>`);
  }

  for (const p of (t.llmProviders || [])) {
    if (p.kind === "local-custom") {
      const id = p.repo + "/" + p.file;
      const sel = (active && active.providerId === p.id) ? " selected" : "";
      options.push(`<optgroup label="${esc(p.label)} (custom local)">
        <option value="${esc(p.id)}::${esc(id)}"${sel}>${esc(p.file)}</option>
      </optgroup>`);
    } else if (p.kind === "openai-compatible") {
      const models = (p.models && p.models.length ? p.models : (p.model ? [p.model] : []));
      options.push(`<optgroup label="${esc(p.label)} (remote)">${
        models.map(m => {
          const sel = (active && active.providerId === p.id && active.modelId === m) ? " selected" : "";
          return `<option value="${esc(p.id)}::${esc(m)}"${sel}>${esc(m)}</option>`;
        }).join("")
      }</optgroup>`);
    }
  }

  return `
    <div class="llm-section">
      <div class="llm-section-title">Active model</div>
      <select class="tweak-select" id="llm-active-select">
        ${options.join("") || "<option disabled>(no models available)</option>"}
      </select>
      <div class="hint">Current: <strong>${esc(getActiveLabel())}</strong></div>
    </div>
  `;
}

function renderLlmCuratedSection() {
  if (!state.llm || !state.llm.feature_enabled || !state.llmCurated.length) return "";
  return `
    <div class="llm-section">
      <div class="llm-section-title">Built-in models</div>
      <div class="hint">Curated GGUFs we know download cleanly via HuggingFace. First use of any model downloads ~its size from HF and caches it.</div>
      <ul class="llm-model-list">
        ${state.llmCurated.map(m => `
          <li>
            <strong>${esc(m.label)}</strong> <span class="llm-mb">~${m.approx_mb} MB${m.gpu_recommended ? " · GPU recommended" : ""}</span>
            <div class="hint">${esc(m.description)}</div>
          </li>
        `).join("")}
      </ul>
    </div>
  `;
}

function renderLlmProvidersSection() {
  const list = state.settings.llmProviders || [];
  if (!list.length) return "";
  return `
    <div class="llm-section">
      <div class="llm-section-title">Your providers</div>
      ${list.map(p => `
        <div class="llm-provider-card" data-pid="${esc(p.id)}">
          <div class="llm-provider-head">
            <strong>${esc(p.label)}</strong>
            <span class="llm-provider-kind">${p.kind === "local-custom" ? "local · custom GGUF" : "remote · OpenAI-compatible"}</span>
            <button class="llm-provider-remove" data-remove="${esc(p.id)}" title="Remove this provider">${icon("trash", 13)}</button>
          </div>
          ${p.kind === "local-custom"
            ? `<div class="hint"><code>${esc(p.repo)}</code> / <code>${esc(p.file)}</code></div>`
            : `<div class="hint"><code>${esc(p.baseUrl)}</code> · ${p.models && p.models.length ? p.models.length + " model" + (p.models.length === 1 ? "" : "s") : "(no models yet — edit to add)"}</div>`}
        </div>
      `).join("")}
    </div>
  `;
}

function renderLlmAddProvider() {
  const e = state.__llmEditing;
  if (!e) {
    return `
      <div class="llm-section">
        <button class="llm-add-btn" id="llm-add-btn">${icon("plus", 12)} Add a provider</button>
        <div class="hint">Add a custom local GGUF (anything mistral.rs can load) or any OpenAI-compatible HTTP endpoint (Ollama, llama-server, vLLM, hosted APIs).</div>
      </div>
    `;
  }
  const isLocal = e.kind === "local-custom";
  return `
    <div class="llm-section">
      <div class="llm-section-title">Add provider</div>
      <div class="llm-add-form">
        <label class="llm-field">
          <span>Kind</span>
          <select id="llm-add-kind">
            <option value="local-custom"${isLocal ? " selected" : ""}>Local — custom GGUF</option>
            <option value="openai-compatible"${!isLocal ? " selected" : ""}>Remote — OpenAI-compatible HTTP</option>
          </select>
        </label>
        <label class="llm-field">
          <span>Display name</span>
          <input id="llm-add-label" value="${esc(e.label || "")}" placeholder="${isLocal ? "e.g. My fine-tuned model" : "e.g. Local Ollama"}"/>
        </label>
        ${isLocal ? `
          <label class="llm-field">
            <span>HuggingFace repo</span>
            <input id="llm-add-repo" value="${esc(e.repo || "")}" placeholder="e.g. bartowski/Mistral-7B-Instruct-v0.3-GGUF"/>
          </label>
          <label class="llm-field">
            <span>GGUF filename</span>
            <input id="llm-add-file" value="${esc(e.file || "")}" placeholder="e.g. Mistral-7B-Instruct-v0.3-Q4_K_M.gguf"/>
          </label>
          <label class="llm-field">
            <span>Tokenizer repo</span>
            <input id="llm-add-tokrepo" value="${esc(e.tokRepo || "")}" placeholder="e.g. mistralai/Mistral-7B-Instruct-v0.3"/>
          </label>
        ` : `
          <label class="llm-field">
            <span>Base URL</span>
            <input id="llm-add-baseurl" value="${esc(e.baseUrl || "")}" placeholder="e.g. http://localhost:11434"/>
          </label>
          <label class="llm-field">
            <span>API key <small>(optional)</small></span>
            <input id="llm-add-apikey" type="password" value="${esc(e.apiKey || "")}" placeholder="leave blank for local endpoints"/>
          </label>
          <label class="llm-field">
            <span>Models <small>(comma-separated, or use Test connection)</small></span>
            <input id="llm-add-models" value="${esc((e.models || []).join(", "))}" placeholder="e.g. qwen2.5-coder:7b, llama3.3:70b"/>
          </label>
          <div class="llm-add-row">
            <button class="llm-test-btn" id="llm-add-test">Test connection</button>
            <span class="hint" id="llm-add-test-result">${esc(e.testResult || "")}</span>
          </div>
        `}
        <div class="llm-add-row">
          <button class="llm-action primary" id="llm-add-save">Save</button>
          <button class="llm-action" id="llm-add-cancel">Cancel</button>
        </div>
      </div>
    </div>
  `;
}

function startAddProvider(kind) {
  state.__llmEditing = { kind: kind || "local-custom" };
  renderLlmSettings();
}

function cancelAddProvider() {
  state.__llmEditing = null;
  renderLlmSettings();
}

function commitAddProvider() {
  const e = state.__llmEditing;
  if (!e) return;
  const $get = (id) => (document.getElementById(id) || {}).value || "";
  const label = $get("llm-add-label").trim();
  if (!label) { showWlToast("Give the provider a display name."); return; }

  if (e.kind === "local-custom") {
    const repo = $get("llm-add-repo").trim();
    const file = $get("llm-add-file").trim();
    const tokRepo = $get("llm-add-tokrepo").trim() || repo.replace(/-GGUF$/i, "");
    if (!repo || !file) { showWlToast("Repo + filename are required."); return; }
    addProvider({ kind: "local-custom", label, repo, file, tokRepo });
  } else {
    const baseUrl = $get("llm-add-baseurl").trim().replace(/\/+$/, "");
    const apiKey  = $get("llm-add-apikey");
    const modelsStr = $get("llm-add-models");
    const models = modelsStr.split(",").map(s => s.trim()).filter(Boolean);
    if (!baseUrl) { showWlToast("Base URL is required."); return; }
    if (!models.length) { showWlToast("List at least one model (or use Test connection to discover)."); return; }
    addProvider({ kind: "openai-compatible", label, baseUrl, apiKey, model: models[0], models });
  }
  state.__llmEditing = null;
  renderLlmSettings();
}

async function testProviderConnection() {
  const e = state.__llmEditing;
  if (!e || e.kind !== "openai-compatible") return;
  const baseUrl = (document.getElementById("llm-add-baseurl") || {}).value || "";
  const apiKey  = (document.getElementById("llm-add-apikey") || {}).value || "";
  const resultEl = document.getElementById("llm-add-test-result");
  if (resultEl) resultEl.textContent = "Testing…";
  try {
    const r = await invoke("llm_test_provider", { args: { baseUrl, apiKey } });
    if (r.ok) {
      e.testResult = `✓ ${r.models.length} model${r.models.length === 1 ? "" : "s"} discovered`;
      const modelsInput = document.getElementById("llm-add-models");
      if (modelsInput && !modelsInput.value.trim()) {
        modelsInput.value = r.models.join(", ");
      }
    } else {
      e.testResult = `✗ ${r.error || "failed"}`;
    }
  } catch (err) {
    e.testResult = "✗ " + err;
  }
  if (resultEl) resultEl.textContent = e.testResult;
}

// ---- one-time wiring ----

(function wireLlm() {
  document.getElementById("llm-close").onclick  = closeLlmPanel;
  document.getElementById("llm-reject").onclick = closeLlmPanel;
  document.getElementById("llm-accept").onclick = acceptLlmOutput;
  const refineEl = document.getElementById("llm-refine");
  refineEl.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" || refineEl.disabled) return;
    e.preventDefault();
    const txt = refineEl.value.trim();
    if (!txt) return;
    refineLlmAction(txt);
  });

  // Toolbar + close + overlay-click wire-up for the dedicated AI panel.
  document.getElementById("btn-llm-settings").onclick = () => toggleLlmSettings();
  document.getElementById("btn-llm-settings-close").onclick = () => toggleLlmSettings(false);
  els.llmOverlay.onclick = () => toggleLlmSettings(false);

  // Pointer from main settings → dedicated AI panel (event delegation since
  // settings body is re-rendered).
  els.settingsBody.addEventListener("click", (e) => {
    if (e.target.closest("#open-llm-from-settings")) {
      toggleSettings(false);
      toggleLlmSettings(true);
    }
  });

  // AI panel body: all controls handled via delegation since the body is
  // re-rendered every time the panel opens or state changes.
  els.llmBody.addEventListener("change", (e) => {
    if (e.target.id === "llm-enable-toggle") {
      state.settings.llmEnabled = e.target.checked;
      saveSettings();
      renderStatus();
      renderLlmSettings();
    } else if (e.target.id === "llm-active-select") {
      const [providerId, modelId] = e.target.value.split("::");
      setActiveLlm(providerId, modelId);
    } else if (e.target.id === "llm-add-kind") {
      state.__llmEditing = { ...(state.__llmEditing || {}), kind: e.target.value };
      renderLlmSettings();
    }
  });
  els.llmBody.addEventListener("click", (e) => {
    const remove = e.target.closest("[data-remove]");
    if (remove) { removeProvider(remove.dataset.remove); return; }
    if (e.target.closest("#llm-add-btn"))     { startAddProvider(); return; }
    if (e.target.closest("#llm-add-save"))    { commitAddProvider(); return; }
    if (e.target.closest("#llm-add-cancel"))  { cancelAddProvider(); return; }
    if (e.target.closest("#llm-add-test"))    { testProviderConnection(); return; }

    const skillEdit   = e.target.closest("[data-skill-edit]");
    const skillReset  = e.target.closest("[data-skill-reset]");
    const skillDelete = e.target.closest("[data-skill-delete]");
    if (skillEdit)   { startEditSkill(skillEdit.dataset.skillEdit); return; }
    if (skillReset)  { resetSkill(skillReset.dataset.skillReset); return; }
    if (skillDelete) { deleteSkill(skillDelete.dataset.skillDelete); return; }
    if (e.target.closest("#llm-skill-new"))         { startNewSkill(); return; }
    if (e.target.closest("#llm-skill-save"))        { commitEditSkill(); return; }
    if (e.target.closest("#llm-skill-cancel") ||
        e.target.closest("#llm-skill-cancel-foot")) { cancelEditSkill(); return; }
    if (e.target.closest("#llm-skill-reset-inline")) {
      const id = state.__llmEditingSkill && state.__llmEditingSkill.id;
      if (id) resetSkill(id);
      return;
    }
  });

  if (tauriEvent) {
    tauriEvent.listen("llm://stream", (e) => {
      if (e && e.payload) handleLlmEvent(e.payload);
    });
  }
  initLlm();
})();

// ---------- Prose (spell + rule-based style/grammar) ----------
//
// Non-AI infrastructure: nspell-backed spell-check + hand-rolled style
// rules. Separate from the AI subsystem on purpose — the user controls
// vocabulary via the terminology document, not by training a model.
// Engine lives in src/prose.js; this block is the integration:
// - parse terminology from frontmatter on doc switch
// - debounce a full-doc check on edit
// - paint markers as underlines in the overlay layer

state.prose = state.prose || { markers: [], enabled: true, ready: false };

let _proseTimer = null;
function scheduleProseCheck() {
  if (state.settings.proseEnabled === false) return;
  if (!state.prose.ready) return;
  clearTimeout(_proseTimer);
  _proseTimer = setTimeout(runProseCheck, 300);
}

function runProseCheck() {
  const ta = document.getElementById("editor-area");
  if (!ta || !window.Prose) return;
  // Gate spell markers on both sources being off — drop spell-kind findings
  // so no underlines paint when the user has disabled both controls.
  const checks = { ...(state.settings.proseChecks || {}) };
  const spellOff = state.settings.spellcheck === false && checks.spell === false;
  if (spellOff) checks.spell = false;
  let markers = window.Prose.check(ta.value, { enabled: checks });
  if (spellOff) markers = markers.filter(m => m.kind !== "spell");
  state.prose.markers = markers;
  paintProseMarkers(markers);
}

function paintProseMarkers(markers) {
  const layer = document.getElementById("prose-marker-layer");
  if (!layer) return;
  const ta = document.getElementById("editor-area");
  if (!ta) { layer.innerHTML = ""; return; }
  if (!markers || markers.length === 0) { layer.innerHTML = ""; return; }

  const text = ta.value;
  const frag = document.createDocumentFragment();
  let last = 0;
  for (const m of markers) {
    if (m.start > last) frag.appendChild(document.createTextNode(text.slice(last, m.start)));
    const span = document.createElement("span");
    span.className = `prose-mark prose-${m.severity} prose-kind-${m.kind}`;
    span.dataset.start = m.start;
    span.dataset.end = m.end;
    span.dataset.kind = m.kind;
    span.dataset.word = m.word;
    span.textContent = text.slice(m.start, m.end);
    frag.appendChild(span);
    last = m.end;
  }
  if (last < text.length) frag.appendChild(document.createTextNode(text.slice(last)));

  layer.innerHTML = "";
  layer.appendChild(frag);
  layer.style.whiteSpace = ta.style.whiteSpace || "pre-wrap";
}

// Parse the `terminology-*` keys from a document's frontmatter into the
// shape Prose.setTerminology expects. Flat CSV format for v1; a richer
// YAML sidecar can layer in later.
function extractTerminologyFromDoc(content) {
  if (!content || typeof content !== "string") return { vocabulary: [], banned: [] };
  const fm = parseFrontmatter(content) || {};
  const splitCsv = v => String(v || "")
    .split(",").map(s => s.trim()).filter(Boolean);
  return {
    vocabulary: splitCsv(fm["terminology-vocab"] || fm["terminology"]),
    banned:     splitCsv(fm["terminology-banned"]),
  };
}

function applyDocTerminology() {
  if (!window.Prose) return;
  const a = activeFile();
  const docTerms = a ? extractTerminologyFromDoc(a.content) : { vocabulary: [], banned: [] };
  // WHY: prose.setTerminology REPLACES the active sets, so we must merge the
  // user's settings-level custom dictionary with the per-doc frontmatter list
  // before handing it off — otherwise switching docs wipes the user list.
  const userWords = String(state.settings.spellcheckWords || "")
    .split("\n").map(w => w.trim()).filter(Boolean);
  const terms = {
    vocabulary: [...userWords, ...docTerms.vocabulary],
    banned:     docTerms.banned,
  };
  window.Prose.setTerminology(terms);
  // Recheck with the new vocabulary.
  scheduleProseCheck();
}

function findMarkerAtOffset(offset) {
  for (const m of state.prose.markers) {
    if (offset >= m.start && offset <= m.end) return m;
  }
  return null;
}

function showProseMenuAt(x, y, marker) {
  const existing = document.getElementById("prose-menu");
  if (existing) existing.remove();
  const suggestions = (marker.suggestions && marker.suggestions.length)
    ? marker.suggestions.slice(0, 5)
    : (window.Prose ? window.Prose.suggest(marker.word).slice(0, 5) : []);

  const menu = document.createElement("div");
  menu.id = "prose-menu";
  menu.className = "prose-menu";
  menu.style.left = `${x}px`;
  menu.style.top  = `${y}px`;

  const items = [];
  if (suggestions.length) {
    items.push(`<div class="prose-menu-head">${esc(marker.message || marker.word)}</div>`);
    for (const s of suggestions) {
      items.push(`<button class="prose-menu-item" data-replace="${esc(s)}">${esc(s)}</button>`);
    }
  } else {
    items.push(`<div class="prose-menu-head">${esc(marker.message || marker.word)}</div>`);
    items.push(`<div class="prose-menu-empty">No suggestions</div>`);
  }
  if (marker.kind === "spell") {
    items.push(`<div class="prose-menu-sep"></div>`);
    items.push(`<button class="prose-menu-item prose-menu-add" data-add-term>Add &ldquo;${esc(marker.word)}&rdquo; to terminology</button>`);
  }
  menu.innerHTML = items.join("");

  document.body.appendChild(menu);

  // Clamp to viewport (right/bottom edges).
  requestAnimationFrame(() => {
    const r = menu.getBoundingClientRect();
    if (r.right > window.innerWidth - 4)  menu.style.left = `${window.innerWidth - r.width - 4}px`;
    if (r.bottom > window.innerHeight - 4) menu.style.top  = `${window.innerHeight - r.height - 4}px`;
  });

  menu.addEventListener("click", (e) => {
    const rep = e.target.closest("[data-replace]");
    if (rep) {
      replaceMarkerWith(marker, rep.dataset.replace);
      menu.remove();
      return;
    }
    if (e.target.closest("[data-add-term]")) {
      addWordToTerminology(marker.word);
      menu.remove();
    }
  });

  // Dismiss on next outside click / escape.
  const dismiss = (ev) => {
    if (ev.type === "keydown" && ev.key !== "Escape") return;
    if (ev.type === "mousedown" && menu.contains(ev.target)) return;
    menu.remove();
    document.removeEventListener("mousedown", dismiss, true);
    document.removeEventListener("keydown", dismiss, true);
  };
  setTimeout(() => {
    document.addEventListener("mousedown", dismiss, true);
    document.addEventListener("keydown", dismiss, true);
  }, 0);
}

function replaceMarkerWith(marker, replacement) {
  const ta = document.getElementById("editor-area");
  if (!ta) return;
  const v = ta.value;
  ta.value = v.slice(0, marker.start) + replacement + v.slice(marker.end);
  const caret = marker.start + replacement.length;
  ta.setSelectionRange(caret, caret);
  flushEdit(ta);
}

// Insert into the document's frontmatter `terminology-vocab` list. If no
// frontmatter exists, prepend one. Project-level terminology (separate
// sidecar file) is a future addition.
function addWordToTerminology(word) {
  const ta = document.getElementById("editor-area");
  if (!ta) return;
  const v = ta.value;
  let next;
  if (v.startsWith("---\n")) {
    const end = v.indexOf("\n---\n", 4);
    if (end > 0) {
      const fm = v.slice(4, end);
      const re = /^terminology-vocab:\s*(.*)$/m;
      const match = fm.match(re);
      let newFm;
      if (match) {
        const cur = match[1].trim();
        const updated = cur ? `${cur}, ${word}` : word;
        newFm = fm.replace(re, `terminology-vocab: ${updated}`);
      } else {
        newFm = fm + `\nterminology-vocab: ${word}`;
      }
      next = "---\n" + newFm + v.slice(end);
    } else {
      next = `---\nterminology-vocab: ${word}\n---\n\n` + v;
    }
  } else {
    next = `---\nterminology-vocab: ${word}\n---\n\n` + v;
  }
  // Preserve cursor position roughly — shift by the length added.
  const caretWas = ta.selectionStart;
  const shift = next.length - v.length;
  ta.value = next;
  ta.setSelectionRange(caretWas + shift, caretWas + shift);
  flushEdit(ta);
  applyDocTerminology();
  if (typeof showWlToast === "function") showWlToast(`Added "${word}" to terminology`);
}

function approxCaretPixelPos(ta) {
  // Cheap caret position estimate — good enough to anchor a popover
  // without a hidden-mirror DOM. Off by a few px is fine.
  const text = ta.value.slice(0, ta.selectionStart);
  const line = (text.match(/\n/g) || []).length;
  const lh = parseFloat(getComputedStyle(ta).lineHeight) || 20;
  const rect = ta.getBoundingClientRect();
  return {
    x: rect.left + 24,
    y: rect.top + Math.max(0, (line + 1) * lh - (ta.scrollTop || 0)),
  };
  tauriEvent.listen("cli://open-file", async (e) => {
    const path = typeof e.payload === "string" ? e.payload : (e.payload && e.payload.path);
    if (!path) return;
    try {
      const file = await invoke("open_file_at", { path });
      adoptOpenedFile(file);
    } catch (err) {
      console.warn("cli open failed", path, err);
    }
  });
}

(function wireProse() {
  document.addEventListener("prose-ready", () => {
    state.prose.ready = true;
    applyDocTerminology();
    scheduleProseCheck();
  });

  // Settings: per-rule toggles + reactive re-paint when the master switch
  // changes. Delegation, since settings body is re-rendered.
  els.settingsBody.addEventListener("click", (e) => {
    // Master prose-enabled toggle is handled by the main setTweak path; we
    // just react after it runs.
    const main = e.target.closest('[data-tk="proseEnabled"]');
    if (main) {
      setTimeout(() => {
        if (state.settings.proseEnabled === false) {
          const layer = document.getElementById("prose-marker-layer");
          if (layer) layer.innerHTML = "";
          state.prose.markers = [];
        } else {
          runProseCheck();
        }
      }, 0);
      return;
    }
    // Per-rule toggle.
    const rule = e.target.closest("[data-prose-rule]");
    if (rule) {
      e.stopPropagation();
      e.preventDefault();
      const key = rule.dataset.proseRule;
      const checks = { ...(state.settings.proseChecks || {}) };
      checks[key] = !checks[key];
      state.settings.proseChecks = checks;
      saveSettings();
      renderSettings();
      runProseCheck();
    }
  }, true);  // capture so we run before the generic toggle handler

  // Right-click on a marker → custom menu. We let other right-clicks
  // through (browser default context menu).
  document.addEventListener("contextmenu", (e) => {
    const ta = e.target.closest("#editor-area");
    if (!ta) return;
    // Right-click in most browsers positions the caret at the click;
    // selectionStart is then the offset under the cursor.
    setTimeout(() => {
      const marker = findMarkerAtOffset(ta.selectionStart);
      if (!marker) return;
      showProseMenuAt(e.pageX, e.pageY, marker);
    }, 0);
    e.preventDefault();
  }, true);

  // Alt+Enter on a marker → suggestions popover at the caret.
  document.addEventListener("keydown", (e) => {
    if (!(e.altKey && e.key === "Enter")) return;
    const ta = e.target.closest("#editor-area");
    if (!ta) return;
    const marker = findMarkerAtOffset(ta.selectionStart);
    if (!marker) return;
    e.preventDefault();
    const pos = approxCaretPixelPos(ta);
    showProseMenuAt(pos.x, pos.y, marker);
  });
})();

// ---------- Confirm dialog ----------
// @param htmlMsg {string} Pre-sanitized HTML for the message body. All
//   user-controlled strings (filenames, paths) must be passed through
//   escapeHtml() before interpolation — this function sets innerHTML directly.
function showDialog(htmlMsg, buttons) {
  return new Promise((resolve) => {
    const overlay = document.getElementById("confirm-overlay");
    const msgEl   = document.getElementById("confirm-msg");
    const actEl   = document.getElementById("confirm-actions");
    msgEl.innerHTML = htmlMsg;
    actEl.innerHTML = buttons.map((label, i) =>
      `<button class="confirm-btn${i === 0 ? " primary" : ""}" data-di="${i}">${escapeHtml(label)}</button>`
    ).join("");
    overlay.classList.add("open");
    const close = (idx) => {
      overlay.classList.remove("open");
      resolve(idx);
    };
    actEl.querySelectorAll("[data-di]").forEach(btn => {
      btn.onclick = () => close(+btn.dataset.di);
    });
    overlay.onclick = (e) => { if (e.target === overlay) close(null); };
    // Focus last button (Cancel) by default.
    const btns = actEl.querySelectorAll("[data-di]");
    if (btns.length) btns[btns.length - 1].focus();
  });
}

// ---------- Editor markdown syntax highlight overlay ----------
function updateHighlight() {
  const pre = document.getElementById("editor-hl");
  const ta  = document.getElementById("editor-area");
  if (!pre || !ta) return;
  pre.innerHTML = highlightMd(ta.value) + "\n";
  // pre is position:absolute with no explicit height, so its scrollHeight
  // already equals the true content height without needing a height-collapse
  // trick. Using pre.scrollHeight avoids the write→read forced-layout pair
  // (ta.style.height = "1px" then ta.scrollHeight) that previously ran on
  // every typing frame.
  const newH = Math.max(pre.scrollHeight, window.innerHeight - 240);
  if (ta.style.height !== newH + "px") ta.style.height = newH + "px";
  // Sync gutter overlay: each div holds the actual line text (color:transparent)
  // so it wraps identically to the textarea. CSS counters show the numbers.
  const gutter = document.querySelector(".editor-gutter");
  if (gutter) {
    const lines = ta.value.split("\n");
    const n = lines.length;
    const cur = gutter.children.length;
    if (cur < n) {
      const frag = document.createDocumentFragment();
      for (let i = cur; i < n; i++) {
        frag.appendChild(document.createElement("div"));
      }
      gutter.appendChild(frag);
    } else if (cur > n) {
      while (gutter.children.length > n) gutter.lastElementChild.remove();
    }
    const divs = gutter.children;
    for (let i = 0; i < n; i++) {
      const txt = lines[i] || "​";
      if (divs[i].textContent !== txt) divs[i].textContent = txt;
    }
  }
}

function hlEsc(s) {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

// ---------- HTML bracket-match highlight overlay ----------
let _bmRaf = null;
function scheduleBracketMatch() {
  if (_bmRaf !== null) return;
  _bmRaf = requestAnimationFrame(() => { _bmRaf = null; updateBracketMatch(); });
}

function _htmlTagAtCursor(text, pos) {
  let lt = pos;
  while (lt > 0 && text[lt] !== '<' && text[lt] !== '\n') lt--;
  if (text[lt] !== '<') return null;
  let gt = lt + 1;
  let inQ = false, qCh = '';
  while (gt < text.length) {
    const c = text[gt];
    if (!inQ && (c === '"' || c === "'")) { inQ = true; qCh = c; }
    else if (inQ && c === qCh) { inQ = false; }
    else if (!inQ && c === '\n') return null;
    else if (!inQ && c === '>') { gt++; break; }
    gt++;
  }
  if (text[gt - 1] !== '>') return null;
  if (pos < lt || pos > gt) return null;
  const tag = text.slice(lt, gt);
  const m = tag.match(/^<(\/?)([a-zA-Z][a-zA-Z0-9-]*)(?:[\s\/>]|$)/);
  if (!m) return null;
  return { start: lt, end: gt, name: m[2].toLowerCase(), isClose: m[1] === '/', isSelfClose: /\/>$/.test(tag.trimEnd()) };
}

function _findMatchingBracket(text, info) {
  const { name, isClose, start, end } = info;
  const VOID = new Set(["area","base","br","col","embed","hr","img","input","link","meta","param","source","track","wbr"]);
  if (VOID.has(name)) return null;
  const tagRe = new RegExp(`<(\\/?)${name}(?=[\\s>\\/])`, "gi");
  if (!isClose) {
    tagRe.lastIndex = end;
    let depth = 1, m;
    while ((m = tagRe.exec(text))) {
      if (m[1] === "/") { if (--depth === 0) { const ce = text.indexOf(">", m.index) + 1; return { start: m.index, end: ce }; } }
      else depth++;
    }
  } else {
    tagRe.lastIndex = 0;
    const stack = [];
    let m;
    while ((m = tagRe.exec(text)) && m.index < start) {
      if (m[1] === "/") { if (stack.length > 0) stack.pop(); }
      else { const oe = text.indexOf(">", m.index) + 1; stack.push({ start: m.index, end: oe }); }
    }
    return stack.length > 0 ? stack[stack.length - 1] : null;
  }
  return null;
}

function updateBracketMatch() {
  const layer = document.getElementById("bracket-match-layer");
  if (!layer) return;
  const ta = document.getElementById("editor-area");
  if (!ta) { layer.innerHTML = ""; return; }
  if (ta.selectionStart !== ta.selectionEnd) { layer.innerHTML = ""; return; }
  const text = ta.value;
  const tag = _htmlTagAtCursor(text, ta.selectionStart);
  if (!tag || tag.isSelfClose) { layer.innerHTML = ""; return; }
  const match = _findMatchingBracket(text, tag);
  if (!match) { layer.innerHTML = ""; return; }
  const pairs = tag.start < match.start
    ? [{ s: tag.start, e: tag.end, cls: "bm-current" }, { s: match.start, e: match.end, cls: "bm-match" }]
    : [{ s: match.start, e: match.end, cls: "bm-match" }, { s: tag.start, e: tag.end, cls: "bm-current" }];
  const frag = document.createDocumentFragment();
  let last = 0;
  for (const { s, e, cls } of pairs) {
    if (s > last) frag.appendChild(document.createTextNode(text.slice(last, s)));
    const sp = document.createElement("span"); sp.className = cls; sp.textContent = text.slice(s, e);
    frag.appendChild(sp); last = e;
  }
  if (last < text.length) frag.appendChild(document.createTextNode(text.slice(last)));
  layer.innerHTML = ""; layer.appendChild(frag);
  layer.style.whiteSpace = ta.style.whiteSpace || "pre-wrap";
}

// Resolve common fence-language aliases to the names hljs actually registers.
const _hlLangAliases = {
  html: "xml", htm: "xml", svg: "xml",
  js: "javascript", jsx: "javascript",
  ts: "typescript", tsx: "typescript",
  sh: "bash", zsh: "bash",
  py: "python", py3: "python",
  rb: "ruby",
};
function hlResolve(lang) {
  const l = (lang || "").toLowerCase();
  return _hlLangAliases[l] || l;
}

// Highlight a single line with hljs; falls back to escaped plain text.
function hljsOneLine(line, lang) {
  const resolved = hlResolve(lang);
  if (!window.hljs || !resolved || !hljs.getLanguage(resolved)) return hlEsc(line);
  try { return hljs.highlight(line, { language: resolved, ignoreIllegals: true }).value; }
  catch (e) { return hlEsc(line); }
}

// Highlight a single prose markdown line (everything that isn't a fence or HTML block).
function hlMdLine(line) {
  const headM = line.match(/^(#{1,6})([ \t]+)(.*)/);
  if (headM) {
    const lvl = headM[1].length;
    return `<span class="sh-hashes">${hlEsc(headM[1])}</span>`
         + `<span class="sh-h${lvl}">${hlEsc(headM[2])}${hlInline(headM[3])}</span>`;
  }
  if (/^>/.test(line)) return `<span class="sh-bq">${hlEsc(line)}</span>`;
  if (/^(-{3,}|\*{3,}|_{3,})\s*$/.test(line)) return `<span class="sh-hr">${hlEsc(line)}</span>`;
  const ulM = line.match(/^(\s*)([-*+])([ \t]+)(.*)/);
  if (ulM) {
    return hlEsc(ulM[1])
      + `<span class="sh-list-marker">${hlEsc(ulM[2])}</span>`
      + hlEsc(ulM[3])
      + hlInline(ulM[4]);
  }
  const olM = line.match(/^(\s*)(\d+\.)([ \t]+)(.*)/);
  if (olM) {
    return hlEsc(olM[1])
      + `<span class="sh-list-marker">${hlEsc(olM[2])}</span>`
      + hlEsc(olM[3])
      + hlInline(olM[4]);
  }
  return hlInline(line);
}

// Incremental highlight cache.
// __hlLineCache[i] = { raw, html } for line i of the last highlighted text.
// __hlFenceAt[i]   = parser state (inFence / inStyle / …) at the START of line i.
// Both are nulled when a new file is loaded (see renderContent).
let __hlLineCache = null;
let __hlFenceAt   = null;

function highlightMd(text) {
  const lines = text.split("\n");
  const n     = lines.length;

  // ── Find the first line that differs from the cache ───────────────────────
  let first = n; // assume nothing changed
  if (__hlLineCache) {
    const prev = __hlLineCache.length;
    const lim  = Math.max(n, prev);
    for (let i = 0; i < lim; i++) {
      if (i >= n || i >= prev || lines[i] !== __hlLineCache[i].raw) { first = i; break; }
    }
  } else {
    first = 0;
  }

  // Nothing changed at all — return cached string
  if (first === n && __hlLineCache && n === __hlLineCache.length) {
    return __hlLineCache.map(l => l.html).join("\n");
  }

  // Only lines were removed from the tail — truncate cache
  if (first === n) {
    __hlLineCache = (__hlLineCache || []).slice(0, n);
    __hlFenceAt   = (__hlFenceAt   || []).slice(0, n + 1);
    return __hlLineCache.map(l => l.html).join("\n");
  }

  // ── If the changed line is inside a fence, back up to the fence opener ───
  // (hljs highlights the whole fence at once, so we must restart from its ```
  // line to produce correct colours for all its interior lines.)
  if (__hlFenceAt) {
    while (first > 0 && __hlFenceAt[first] && __hlFenceAt[first].inFence) first--;
  }

  // ── Re-process lines [first .. n-1] with the state from the cache ────────
  const cachePrefix  = (__hlLineCache || []).slice(0, first);
  const initState    = (__hlFenceAt && __hlFenceAt[first])
    ? { ...__hlFenceAt[first] }
    : { inFence: false, fenceCh: "", fenceLen: 0, fenceLang: "", inStyle: false };

  const out        = [];
  const fenceStates = []; // state at START of each re-processed line

  let { inFence, fenceCh, fenceLen, fenceLang, inStyle } = initState;
  let fencePending = [];

  const flushFence = () => {
    const resolved = hlResolve(fenceLang);
    if (!fencePending.length || !resolved || !window.hljs || !hljs.getLanguage(resolved)) return;
    try {
      const raw     = fencePending.map(p => p.raw).join("\n");
      const hlLines = hljs.highlight(raw, { language: resolved, ignoreIllegals: true }).value.split("\n");
      for (let j = 0; j < fencePending.length; j++) {
        if (hlLines[j] !== undefined) out[fencePending[j].idx] = hlLines[j];
      }
    } catch (e) { /* keep sh-code-block placeholders */ }
  };

  for (let i = first; i < n; i++) {
    fenceStates.push({ inFence, fenceCh, fenceLen, fenceLang, inStyle });
    const line = lines[i];

    if (!inFence) {
      const m = line.match(/^(`{3,}|~{3,})(\S*)/);
      if (m) {
        inFence = true; fenceCh = m[1][0]; fenceLen = m[1].length;
        fenceLang = m[2] || ""; fencePending = [];
        out.push(`<span class="sh-fence">${hlEsc(line)}</span>`);
        continue;
      }
    } else {
      const closeM = line.match(/^([`~]+)\s*$/);
      if (closeM && closeM[1][0] === fenceCh && closeM[1].length >= fenceLen) {
        flushFence();
        out.push(`<span class="sh-fence">${hlEsc(line)}</span>`);
        inFence = false; fenceCh = ""; fenceLen = 0; fenceLang = ""; fencePending = [];
        continue;
      }
      const idx = out.length;
      out.push(`<span class="sh-code-block">${hlEsc(line)}</span>`);
      fencePending.push({ idx, raw: line });
      continue;
    }

    if (!inStyle && /^<style(\s[^>]*)?\s*>/i.test(line)) {
      inStyle = true;
      out.push(hljsOneLine(line, "xml"));
      if (/<\/style\s*>/i.test(line)) inStyle = false;
      continue;
    }
    if (inStyle) {
      if (/<\/style\s*>/i.test(line)) { inStyle = false; out.push(hljsOneLine(line, "xml")); }
      else                             { out.push(hljsOneLine(line, "css")); }
      continue;
    }

    if (/^<[a-zA-Z!\/]/.test(line)) {
      out.push(hljsOneLine(line, "xml"));
      continue;
    }

    out.push(hlMdLine(line));
  }

  if (inFence) flushFence();

  // ── Update cache ──────────────────────────────────────────────────────────
  const newEntries = lines.slice(first).map((raw, i) => ({ raw, html: out[i] }));
  __hlLineCache = [...cachePrefix, ...newEntries];
  __hlFenceAt   = [
    ...(__hlFenceAt ? __hlFenceAt.slice(0, first) : []),
    ...fenceStates,
    { inFence, fenceCh, fenceLen, fenceLang, inStyle },
  ].slice(0, n + 1);

  return __hlLineCache.map(l => l.html).join("\n");
}

function hlInline(text) {
  let out = "";
  let i = 0;
  const len = text.length;
  while (i < len) {
    const ch = text[i];

    // Inline code: `...`
    if (ch === "`") {
      let j = i + 1;
      while (j < len && text[j] === "`") j++;
      const ticks = j - i;
      const close = text.indexOf("`".repeat(ticks), j);
      if (close !== -1) {
        out += `<span class="sh-code-inline">${hlEsc(text.slice(i, close + ticks))}</span>`;
        i = close + ticks;
        continue;
      }
    }

    // Bold+italic ***
    if ((ch === "*" || ch === "_") && text[i+1] === ch && text[i+2] === ch) {
      const marker = ch.repeat(3);
      const end = text.indexOf(marker, i + 3);
      if (end !== -1) {
        out += `<span class="sh-bold sh-italic">${hlEsc(text.slice(i, end + 3))}</span>`;
        i = end + 3; continue;
      }
    }

    // Bold **
    if ((ch === "*" || ch === "_") && text[i+1] === ch && text[i+2] !== ch) {
      const marker = ch.repeat(2);
      const end = text.indexOf(marker, i + 2);
      if (end !== -1 && end > i + 1) {
        out += `<span class="sh-bold">${hlEsc(text.slice(i, end + 2))}</span>`;
        i = end + 2; continue;
      }
    }

    // Italic * or _
    if ((ch === "*" || ch === "_") && text[i+1] !== ch) {
      const end = text.indexOf(ch, i + 1);
      if (end !== -1) {
        out += `<span class="sh-italic">${hlEsc(text.slice(i, end + 1))}</span>`;
        i = end + 1; continue;
      }
    }

    // Strikethrough ~~
    if (ch === "~" && text[i+1] === "~") {
      const end = text.indexOf("~~", i + 2);
      if (end !== -1) {
        out += `<span class="sh-strike">${hlEsc(text.slice(i, end + 2))}</span>`;
        i = end + 2; continue;
      }
    }

    // CriticMarkup tokens: {++ --} {-- --} {>> <<} {== ==} {~~ ~~}
    if (ch === "{" && i + 1 < len) {
      const n = text[i+1];
      let cls = "", close = "";
      if (n === "+" && text[i+2] === "+")      { cls = "hl-cm-ins";     close = "++}"; }
      else if (n === "-" && text[i+2] === "-") { cls = "hl-cm-del";     close = "--}"; }
      else if (n === ">" && text[i+2] === ">") { cls = "hl-cm-comment"; close = "<<}"; }
      else if (n === "=" && text[i+2] === "=") { cls = "hl-cm-hl";      close = "==}"; }
      else if (n === "~" && text[i+2] === "~") { cls = "hl-cm-sub";     close = "~~}"; }
      if (cls) {
        const end = text.indexOf(close, i + 3);
        if (end !== -1) {
          out += `<span class="${cls}">${hlEsc(text.slice(i, end + close.length))}</span>`;
          i = end + close.length; continue;
        }
      }
    }

    // Image ![alt](url)
    if (ch === "!" && text[i+1] === "[") {
      const cb = text.indexOf("]", i + 2);
      if (cb !== -1 && text[cb+1] === "(") {
        const cp = text.indexOf(")", cb + 2);
        if (cp !== -1) {
          out += `<span class="sh-img">${hlEsc(text.slice(i, cp + 1))}</span>`;
          i = cp + 1; continue;
        }
      }
    }

    // Link [text](url)
    if (ch === "[") {
      const cb = text.indexOf("]", i + 1);
      if (cb !== -1 && text[cb+1] === "(") {
        const cp = text.indexOf(")", cb + 2);
        if (cp !== -1) {
          out += `<span class="sh-link">${hlEsc(text.slice(i, cp + 1))}</span>`;
          i = cp + 1; continue;
        }
      }
    }

    out += hlEsc(ch);
    i++;
  }
  return out;
}

// =====================================================================
// VIM MODE
// =====================================================================
//
// Lightweight modal editing layer for the editor textarea. Implements a
// useful subset of Normal / Insert / Visual mode. Enable via Settings.
// =====================================================================

// Low-level cursor helpers
function vimPos(ta) { return ta.selectionStart; }
function vimSel(ta) { return { start: ta.selectionStart, end: ta.selectionEnd }; }
function vimSet(ta, pos) { ta.setSelectionRange(pos, pos); }
function vimSetRange(ta, s, e) { ta.setSelectionRange(s, e); }

function vimLineStart(text, pos) {
  const nl = text.lastIndexOf("\n", pos - 1);
  return nl === -1 ? 0 : nl + 1;
}
function vimLineEnd(text, pos) {
  const nl = text.indexOf("\n", pos);
  return nl === -1 ? text.length : nl;
}
function vimLineOf(text, pos) {
  return (text.slice(0, pos).match(/\n/g) || []).length;
}
function vimLineStartAt(text, lineNum) {
  let i = 0, n = 0;
  while (n < lineNum && i < text.length) {
    if (text[i] === "\n") n++;
    i++;
  }
  return i;
}
function vimLineCount(text) { return text.split("\n").length; }

function vimMoveLines(text, pos, delta) {
  const col = pos - vimLineStart(text, pos);
  const line = vimLineOf(text, pos);
  const target = Math.max(0, Math.min(vimLineCount(text) - 1, line + delta));
  const start = vimLineStartAt(text, target);
  const end = vimLineEnd(text, start);
  return Math.min(start + col, end);
}

function vimWordFwd(text, pos) {
  let i = pos;
  const isW = c => /\w/.test(c);
  while (i < text.length && isW(text[i])) i++;
  while (i < text.length && !isW(text[i]) && text[i] !== "\n") i++;
  return i;
}
function vimWordBack(text, pos) {
  let i = pos - 1;
  const isW = c => /\w/.test(c);
  while (i > 0 && !isW(text[i - 1])) i--;
  while (i > 0 && isW(text[i - 1])) i--;
  return Math.max(0, i);
}
function vimWordEnd(text, pos) {
  let i = pos + 1;
  const isW = c => /\w/.test(c);
  while (i < text.length && !isW(text[i])) i++;
  while (i < text.length - 1 && isW(text[i + 1])) i++;
  return Math.min(i, text.length - 1);
}

function vimInsert(ta, text, pos, deleteLen) {
  snapshotBefore(activeFile());
  const v = ta.value;
  const del = deleteLen || 0;
  ta.value = v.slice(0, pos) + text + v.slice(pos + del);
  vimSet(ta, pos + text.length);
  vimFlush(ta);
}

function vimFlush(ta) {
  const a = activeFile();
  if (!a) return;
  a.content = ta.value;
  a.dirty = true;
  scheduleHighlight();
  onAfterEdit();
}

function vimEnterMode(mode, ta) {
  _vim.mode = mode;
  _vim.count = "";
  _vim.pending = "";
  if (ta) {
    if (mode === "normal") {
      // Clamp cursor off newline
      const v = ta.value;
      const pos = vimPos(ta);
      if (pos > 0 && v[pos] === "\n") vimSet(ta, pos - 1);
      else if (pos === v.length && pos > 0 && v[pos - 1] !== "\n") {
        // fine
      }
      ta.classList.add("vim-normal");
    } else {
      ta.classList.remove("vim-normal");
    }
    if (mode === "visual") {
      _vim.vStart = vimPos(ta);
      _vim.vLine = false;
    }
  }
  renderVimStatus();
}

function vimUpdateVisual(ta) {
  if (_vim.mode !== "visual") return;
  const pos = vimPos(ta);
  const [s, e] = _vim.vLine
    ? [vimLineStart(ta.value, Math.min(pos, _vim.vStart)),
       vimLineEnd(ta.value, Math.max(pos, _vim.vStart)) + 1]
    : [Math.min(pos, _vim.vStart), Math.max(pos, _vim.vStart) + 1];
  vimSetRange(ta, s, Math.min(e, ta.value.length));
}

function renderVimStatus() {
  const bar = document.getElementById("vim-mode-bar");
  if (!bar) return;
  const labels = { normal: "NORMAL", insert: "INSERT", visual: _vim.vLine ? "V-LINE" : "VISUAL" };
  bar.textContent = "-- " + (labels[_vim.mode] || _vim.mode.toUpperCase()) + " --";
  bar.style.display = _vim.on ? "" : "none";
}

function vimYankRange(text, s, e, linewise) {
  _vim.reg = { text: text.slice(s, e), line: linewise };
}

function vimDeleteRange(ta, s, e, linewise, intoReg) {
  snapshotBefore(activeFile());
  const v = ta.value;
  if (intoReg !== false) vimYankRange(v, s, e, linewise);
  ta.value = v.slice(0, s) + v.slice(e);
  vimSet(ta, Math.min(s, ta.value.length));
  vimFlush(ta);
}

function vimGetCount() {
  const n = parseInt(_vim.count, 10);
  return isNaN(n) || n < 1 ? 1 : n;
}

function vimNormalKey(e, ta) {
  const key = e.key;
  const mod = e.ctrlKey || e.metaKey;
  const text = ta.value;
  const pos = vimPos(ta);
  const n = vimGetCount();

  // Accumulate digit prefix (1–9 to start, 0–9 after)
  if (/^[1-9]$/.test(key) && !_vim.pending || (key === "0" && _vim.count)) {
    _vim.count += key;
    return true;
  }

  // Two-key sequences: g, d, c, y, r
  if (_vim.pending) {
    const p = _vim.pending;
    _vim.pending = "";
    _vim.count = "";
    if (p === "g" && key === "g") { vimSet(ta, 0); return true; }
    if (p === "r") {
      // replace char
      if (key.length === 1) {
        snapshotBefore(activeFile());
        ta.value = text.slice(0, pos) + key + text.slice(pos + 1);
        vimSet(ta, pos);
        vimFlush(ta);
      }
      return true;
    }
    const [s2, e2] = vimMotionRange(p, key, text, pos, n);
    if (s2 !== null) {
      if (p === "d") { vimDeleteRange(ta, s2, e2, key === "d"); return true; }
      if (p === "y") { vimYankRange(text, s2, e2, key === "y"); vimSet(ta, s2); return true; }
      if (p === "c") {
        vimDeleteRange(ta, s2, e2, false);
        vimEnterMode("insert", ta);
        return true;
      }
    }
    return true;
  }

  // Motion-only keys
  let newPos = null;
  if (key === "h" || key === "ArrowLeft") {
    newPos = pos;
    for (let i = 0; i < n; i++) {
      if (newPos > vimLineStart(text, newPos)) newPos--;
    }
  } else if (key === "l" || key === "ArrowRight") {
    newPos = pos;
    for (let i = 0; i < n; i++) {
      const le = vimLineEnd(text, newPos);
      if (newPos < (le === text.length ? le : le - 1)) newPos++;
    }
  } else if (key === "j" || key === "ArrowDown") {
    newPos = pos;
    for (let i = 0; i < n; i++) newPos = vimMoveLines(text, newPos, 1);
  } else if (key === "k" || key === "ArrowUp") {
    newPos = pos;
    for (let i = 0; i < n; i++) newPos = vimMoveLines(text, newPos, -1);
  } else if (key === "w") {
    newPos = pos;
    for (let i = 0; i < n; i++) newPos = vimWordFwd(text, newPos);
  } else if (key === "b") {
    newPos = pos;
    for (let i = 0; i < n; i++) newPos = vimWordBack(text, newPos);
  } else if (key === "e") {
    newPos = pos;
    for (let i = 0; i < n; i++) newPos = vimWordEnd(text, newPos);
  } else if (key === "0") {
    newPos = vimLineStart(text, pos);
  } else if (key === "$") {
    newPos = vimLineEnd(text, pos);
    if (text[newPos] === "\n" && newPos > vimLineStart(text, pos)) newPos--;
  } else if (key === "^") {
    const ls = vimLineStart(text, pos);
    let i = ls;
    while (i < text.length && text[i] === " " || text[i] === "\t") i++;
    newPos = i;
  } else if (key === "G") {
    const lc = vimLineCount(text);
    newPos = vimLineStartAt(text, Math.max(0, lc - 1));
  }

  if (newPos !== null) {
    vimSet(ta, newPos);
    if (_vim.mode === "visual") vimUpdateVisual(ta);
    _vim.count = "";
    return true;
  }

  // Commands
  _vim.count = "";

  if (key === "i") { vimEnterMode("insert", ta); return true; }
  if (key === "I") { vimSet(ta, vimLineStart(text, pos)); vimEnterMode("insert", ta); return true; }
  if (key === "a") { vimSet(ta, Math.min(pos + 1, vimLineEnd(text, pos))); vimEnterMode("insert", ta); return true; }
  if (key === "A") { vimSet(ta, vimLineEnd(text, pos)); vimEnterMode("insert", ta); return true; }
  if (key === "o") {
    const le = vimLineEnd(text, pos);
    vimInsert(ta, "\n", le, 0);
    vimEnterMode("insert", ta);
    return true;
  }
  if (key === "O") {
    const ls = vimLineStart(text, pos);
    vimInsert(ta, "\n", ls, 0);
    vimSet(ta, ls);
    vimEnterMode("insert", ta);
    return true;
  }
  if (key === "x") {
    const le = vimLineEnd(text, pos);
    if (pos < le || (le === text.length && pos < text.length)) {
      vimDeleteRange(ta, pos, Math.min(pos + n, vimLineEnd(text, pos)), false);
    }
    return true;
  }
  if (key === "X") {
    if (pos > vimLineStart(text, pos)) vimDeleteRange(ta, Math.max(pos - n, vimLineStart(text, pos)), pos, false);
    return true;
  }
  if (key === "D") {
    vimDeleteRange(ta, pos, vimLineEnd(text, pos), false);
    return true;
  }
  if (key === "C") {
    vimDeleteRange(ta, pos, vimLineEnd(text, pos), false);
    vimEnterMode("insert", ta);
    return true;
  }
  if (key === "s") {
    vimDeleteRange(ta, pos, Math.min(pos + n, vimLineEnd(text, pos)), false);
    vimEnterMode("insert", ta);
    return true;
  }
  if (key === "S") {
    const ls = vimLineStart(text, pos), le = vimLineEnd(text, pos);
    vimDeleteRange(ta, ls, le, false, false);
    vimInsert(ta, "", ls, 0);
    vimEnterMode("insert", ta);
    return true;
  }
  if (key === "p") {
    const r = _vim.reg;
    if (!r.text) return true;
    if (r.line) {
      const le = vimLineEnd(text, pos);
      const ins = "\n" + r.text.replace(/\n$/, "");
      vimInsert(ta, ins, le, 0);
    } else {
      vimInsert(ta, r.text, Math.min(pos + 1, vimLineEnd(text, pos)), 0);
    }
    return true;
  }
  if (key === "P") {
    const r = _vim.reg;
    if (!r.text) return true;
    if (r.line) {
      const ls = vimLineStart(text, pos);
      vimInsert(ta, r.text.replace(/\n$/, "") + "\n", ls, 0);
      vimSet(ta, ls);
    } else {
      vimInsert(ta, r.text, pos, 0);
    }
    return true;
  }
  if (key === "u" && !mod) { undo(); return true; }
  if ((key === "r" || key === "R") && mod) { redo(); return true; }
  if (key === "d" || key === "c" || key === "y" || key === "g" || key === "r") {
    _vim.pending = key;
    return true;
  }
  if (key === "v") { vimEnterMode("visual", ta); return true; }
  if (key === "V") {
    vimEnterMode("visual", ta);
    _vim.vLine = true;
    vimUpdateVisual(ta);
    return true;
  }
  if (key === "/") { toggleFind(true); return true; }
  if (key === "Escape") { vimEnterMode("normal", ta); return true; }
  if (key === "Z" && e.shiftKey) { saveActive(); return true; }
  return false;
}

function vimMotionRange(op, key, text, pos, n) {
  if (op === key) {
    // dd, yy, cc — whole lines
    const ls = vimLineStart(text, pos);
    let le = vimLineEnd(text, pos);
    for (let i = 1; i < n; i++) le = vimLineEnd(text, le + 1);
    return [ls, Math.min(le + 1, text.length)];
  }
  let s = pos, e = pos;
  for (let i = 0; i < n; i++) {
    if (key === "w") e = vimWordFwd(text, e);
    else if (key === "b") { s = vimWordBack(text, s); }
    else if (key === "e") e = vimWordEnd(text, e) + 1;
    else if (key === "$") e = vimLineEnd(text, pos);
    else if (key === "0") s = vimLineStart(text, pos);
    else if (key === "j") e = vimLineEnd(text, vimMoveLines(text, pos, n)) + 1;
    else return [null, null];
  }
  return [Math.min(s, pos), Math.max(e, pos)];
}

function vimVisualCommand(key, ta) {
  const v = ta.value;
  const sel = vimSel(ta);
  let s = sel.start, e = sel.end;
  if (_vim.vLine) {
    s = vimLineStart(v, s);
    e = vimLineEnd(v, e - 1) + 1;
  }
  if (key === "d" || key === "x") {
    vimYankRange(v, s, e, _vim.vLine);
    vimDeleteRange(ta, s, e, _vim.vLine);
  } else if (key === "y") {
    vimYankRange(v, s, e, _vim.vLine);
    vimSet(ta, s);
  } else if (key === "c") {
    vimYankRange(v, s, e, false);
    vimDeleteRange(ta, s, e, false);
    vimEnterMode("insert", ta);
    return;
  }
  vimEnterMode("normal", ta);
}

function vimKeydown(e) {
  if (!_vim.on) return;
  const ta = document.getElementById("editor-area");
  if (!ta || document.activeElement !== ta) return;

  if (_vim.mode === "insert") {
    if (e.key === "Escape") {
      e.preventDefault();
      vimEnterMode("normal", ta);
    }
    return; // let all other keys through in insert
  }

  if (_vim.mode === "visual") {
    if (e.key === "Escape") { e.preventDefault(); vimEnterMode("normal", ta); return; }
    if ("dxycDYC".includes(e.key) && !e.ctrlKey) {
      e.preventDefault();
      vimVisualCommand(e.key.toLowerCase(), ta);
      return;
    }
    // Allow motions in visual mode
    if (vimNormalKey(e, ta)) {
      e.preventDefault();
      vimUpdateVisual(ta);
      return;
    }
    e.preventDefault();
    return;
  }

  // Normal mode — block everything we handle
  if (e.key === "Tab") return; // let tab through
  if ((e.ctrlKey || e.metaKey) && e.key !== "r") return; // let app shortcuts through
  if (vimNormalKey(e, ta)) {
    e.preventDefault();
  }
}

function vimActivate(enabled) {
  _vim.on = enabled;
  if (!enabled) {
    _vim.mode = "insert";
    _vim.count = "";
    _vim.pending = "";
  }
  const ta = document.getElementById("editor-area");
  if (ta) {
    if (enabled) {
      vimEnterMode("normal", ta);
    } else {
      ta.classList.remove("vim-normal");
    }
  }
  renderVimStatus();
}

// Attach vim keydown to the textarea via delegation on els.content
els.content.addEventListener("keydown", (e) => {
  if (_vim.on && _vim.mode !== "insert") vimKeydown(e);
  else if (_vim.on && _vim.mode === "insert" && e.key === "Escape") vimKeydown(e);
}, true); // capture phase so it runs before autopair handler

// Inject vim status bar element when content is rendered
function ensureVimBar() {
  if (!document.getElementById("vim-mode-bar")) {
    const bar = document.createElement("span");
    bar.id = "vim-mode-bar";
    bar.className = "group vim-mode-bar";
    bar.style.display = "none";
    els.statusbar.prepend(bar);
  }
  renderVimStatus();
}

// ---------- Local image loader ----------
// Images in markdown files use paths relative to the document. The Tauri
// webview resolves relative URLs against the app origin (tauri://localhost),
// not the file's directory, so they arrive as broken img elements.
// We watch the DOM for newly added <img> elements and replace any local src
// with a base64 data URL loaded via Rust so the webview can display them.
(function setupLocalImageLoader() {
  if (!invoke) return;
  const IMG_MIME = {
    png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg',
    gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml',
    bmp: 'image/bmp', ico: 'image/x-icon', tif: 'image/tiff', tiff: 'image/tiff',
  };
  function isLocalSrc(src) {
    return src && !/^(?:https?:|data:|blob:|tauri:|asset:|\/\/)/.test(src);
  }
  function loadImg(img, baseDir, sep) {
    const src = img.getAttribute('src');
    if (!isLocalSrc(src)) return;
    const abs = src.startsWith('/') ? src : baseDir + sep + src;
    invoke('read_file_as_base64', { path: abs })
      .then(b64 => {
        const ext = abs.split('.').pop().toLowerCase();
        img.src = `data:${IMG_MIME[ext] || 'image/png'};base64,${b64}`;
      })
      .catch(() => {});
  }
  new MutationObserver(mutations => {
    const a = activeFile();
    if (!a?.path) return;
    const sep = a.path.includes('/') ? '/' : '\\';
    const baseDir = a.path.substring(0, a.path.lastIndexOf(sep));
    for (const m of mutations) {
      for (const node of m.addedNodes) {
        if (node.nodeType !== 1) continue;
        if (node.tagName === 'IMG') loadImg(node, baseDir, sep);
        node.querySelectorAll?.('img').forEach(img => loadImg(img, baseDir, sep));
      }
    }
  }).observe(document.body, { childList: true, subtree: true });
})();

// ---------- Boot ----------
restoreDrafts();

// Restore session: re-open paths that were open last time, restore find state.
async function restoreSession() {
  const sess = loadSession();
  if (!sess || !state.settings.restoreSession) return;
  if (sess.findText) state.findText = sess.findText;
  if (sess.mode === "view" || sess.mode === "split" || sess.mode === "edit") {
    state.mode = sess.mode;
  }
  const paths = Array.isArray(sess.openPaths) ? sess.openPaths : [];
  for (const p of paths) {
    try {
      const file = await invoke("open_file_at", { path: p });
      // Reuse adoptOpenedFile bookkeeping but bypass the activeId-forcing logic;
      // we'll set the active path explicitly afterwards.
      const existing = state.files.find(f => f.path === file.path);
      if (existing) {
        existing.content = file.content;
        existing.dirty = false;
        if (!state.openTabs.includes(existing.id)) state.openTabs.push(existing.id);
      } else {
        const f = newFile({ name: file.name, path: file.path, content: file.content });
        if (file.path && (state.settings.pinnedPaths || []).includes(file.path)) f.pinned = true;
        state.files.push(f);
        state.openTabs.push(f.id);
      }
    } catch (_) {
      // File moved or deleted — silently drop from the session list.
    }
  }
  if (sess.activePath) {
    const a = state.files.find(f => f.path === sess.activePath);
    if (a) state.activeId = a.id;
  } else if (state.openTabs.length) {
    state.activeId = state.openTabs[state.openTabs.length - 1];
  }
}

restoreSession().finally(async () => {
  await openWelcome();
  initMermaid();
  renderAll();
  watchActive();
  attachScrollSync();
  scheduleMermaid();
  restoreScrollPos();

  // Refresh the saved-Xs-ago indicator every 20 s.
  setInterval(() => { if (_lastSaveTime) renderStatus(); }, 20000);

  if (state.findText) {
    els.findInput.value = state.findText;
    autoResizeFindTextarea(els.findInput);
  }
  const _sfb = (id, val) => { const el = document.getElementById(id); if (el) { el.classList.toggle("active", val); el.setAttribute("aria-pressed", String(val)); } };
  _sfb("btn-find-regex", state.findRegex);
  _sfb("btn-find-case",  state.findCase);
  _sfb("btn-find-whole", state.findWhole);
  els.findbar.classList.toggle("regex-mode", state.findRegex);

  loadCustomFonts().then(() => {
    applySettings();
    if (state.settingsOpen) renderSettings();
  });
  if (state.settings.folderRoot) {
    loadFolder(state.settings.folderRoot).catch(err =>
      console.warn("could not restore folder", state.settings.folderRoot, err)
    );
  }
  // Background: detect missing recent files and dim them.
  probeRecents();
  // Init sharing feature (no-op if the feature is compiled out).
  initSharing();
  // Probe Pandoc availability so the export palette commands know whether
  // to dim themselves.
  initPandoc();

  // Drain any CLI-supplied file path captured at process start.
  invoke("take_pending_cli_path")
    .then(async (path) => {
      if (!path) return;
      try {
        const file = await invoke("open_file_at", { path });
        adoptOpenedFile(file);
      } catch (err) {
        console.warn("cli open failed", path, err);
      }
    })
    .catch(err => console.warn("take_pending_cli_path failed", err));

  // Honour OS dark/light preference when the user hasn't manually picked a theme.
  if (window.matchMedia) {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const applyAutoTheme = (dark) => {
      if (!state.settings.themeAuto) return;
      const want = dark ? "nocturne" : "eggshell";
      if (state.settings.theme === want) return;
      state.settings.theme = want;
      saveSettings();
      applySettings();
      initMermaid();
      rerunMermaidOnExisting();
      renderTabs();
      renderStatus();
    };
    mq.addEventListener("change", (e) => applyAutoTheme(e.matches));
    applyAutoTheme(mq.matches);
  }
});

// Save session opportunistically before unload as a final flush.
window.addEventListener("beforeunload", () => {
  try {
    saveScrollPos();
    saveSessionNow();
    if (__tabStateTimer) { clearTimeout(__tabStateTimer); localStorage.setItem("jmg.tabstate", JSON.stringify(__tabState)); }
  } catch (_) {}
});
