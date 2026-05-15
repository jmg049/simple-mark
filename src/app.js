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
  typewriter: false,         // keep the caret line centered in the editor
  focusMode: false,          // dim content outside the current line/paragraph
  autopair: true,            // auto-close bracket and delimiter pairs as you type
  smartPunctuation: false,   // convert straight quotes to curly, -- to em-dash, and ... to ellipsis
  spellcheck: false,         // browser spell-check underlines in the editor
  wordGoal: 0,               // target word count shown as progress in the status bar; 0 = disabled
  wordWrap: true,            // wrap long lines in the editor textarea
  vimMode: false,            // vim-style modal editing in the editor textarea
  scrollSync: true,          // split mode: source scroll → preview scroll
  splitRatio: 0.5,           // fraction of split view given to the source pane
  recents: [],               // [{ path, name, lastOpened }] persisted across sessions
  commands: [],              // user-defined custom commands
  snippets: [],              // [{ trigger, body }] — typing the trigger word then Space expands
  folderRoot: "",            // last-opened folder; reloads on next launch
  pinnedPaths: [],           // paths of pinned tabs, restored across sessions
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
  showSidebar:  "Show the file sidebar on the left (Ctrl+B).",
  showOutline:  "Show the heading outline on the right (Ctrl+\\).",
  showChrome:   "Show the toolbar and status bar. Disable for a distraction-free view.",
  showGutter:   "Show line numbers in the editor.",
  autoSave:     "Automatically save files with a path after you stop typing.",
  typewriter:        "Keep the caret line centred vertically as you type.",
  focusMode:         "Dim everything outside the current paragraph to reduce distraction.",
  autopair:          "Auto-close bracket and delimiter pairs as you type",
  smartPunctuation:  "Convert straight quotes to curly, -- to em-dash, and ... to ellipsis",
  spellcheck:        "Show browser spell-check underlines in the editor textarea.",
  wordGoal:          "Target word count. When set, the status bar shows a progress bar. 0 = off.",
  wordWrap:          "Wrap long lines in the editor. Disable for code-heavy files.",
  scrollSync:        "In split mode, scroll the preview when you scroll the source.",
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
  settingsOpen: false,
  settings: loadSettings(),
  activeHeading: null,
};

function loadSettings() {
  try {
    const raw = localStorage.getItem("jmg.settings");
    if (raw) return { ...TWEAK_DEFAULTS, ...JSON.parse(raw) };
  } catch (_) {}
  // First-time launch: start as minimal as possible so the welcome doc has
  // the spotlight. Sidebar and outline stay closed until explicitly opened.
  return { ...TWEAK_DEFAULTS, showSidebar: false, showOutline: false };
}
function saveSettings() {
  try { localStorage.setItem("jmg.settings", JSON.stringify(state.settings)); } catch (_) {}
}

function newFile({ name, path = null, content = "" }) {
  const id = "f" + (nextId++);
  const f = { id, name, path, content, dirty: false, pinned: false, history: [], historyIndex: -1 };
  pushHistory(f, { force: true });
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
    pushHistory(existing, { force: true });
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
      return `<h${depth} id="${id}">${text}</h${depth}>\n`;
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
      return `<pre>${label}<code class="${cls}">${body}</code></pre>\n`;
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
        if (window.katex) {
          try { return katex.renderToString(t.text, { throwOnError: false, displayMode: false }); }
          catch (_) {}
        }
        return `<span class="math-inline">${escapeHtmlBasic(t.text)}</span>`;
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
        if (window.katex) {
          try {
            return `<div class="math-block">${katex.renderToString(t.text, { throwOnError: false, displayMode: true })}</div>`;
          } catch (_) {}
        }
        return `<div class="math-block">${escapeHtmlBasic(t.text)}</div>`;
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
let __mermaidTimer = null;
function scheduleMermaid() {
  if (!window.mermaid) return;
  clearTimeout(__mermaidTimer);
  __mermaidTimer = setTimeout(runMermaid, 250);
}

let __renderTimer = null;
function schedulePreviewRender() {
  clearTimeout(__renderTimer);
  __renderTimer = setTimeout(() => {
    const a = activeFile();
    if (!a) return;
    const preview = document.getElementById("preview-inner");
    if (preview) {
      preview.innerHTML = renderMarkdown(a.content, a.path).html;
      scheduleMermaid();
    }
    renderOutline();
  }, 150);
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
  const nodes = document.querySelectorAll("pre.mermaid:not([data-processed])");
  if (!nodes.length) return;
  try { await mermaid.run({ nodes: Array.from(nodes) }); }
  catch (err) { console.warn("mermaid render error", err); }
}

function renderMarkdown(src, filePath = null) {
  src = src || "";

  let fmCard = "";
  const fmMatch = src.match(/^---\r?\n([\s\S]*?)\n---(?:\r?\n|$)/);
  if (fmMatch) {
    src = src.slice(fmMatch[0].length);
    const fields = new Map();
    for (const line of fmMatch[1].split("\n")) {
      if (!line.trim() || line.trim().startsWith("#")) continue;
      const colon = line.indexOf(":");
      if (colon < 1) continue;
      const k = line.slice(0, colon).trim();
      const v = line.slice(colon + 1).trim();
      if (k && !fields.has(k)) fields.set(k, v);
    }
    if (fields.size) {
      const title = fields.get("title");
      const titleHtml = title ? `<div class="fm-title">${escapeHtmlBasic(title)}</div>` : "";
      const otherEntries = [...fields.entries()].filter(([k]) => k !== "title");
      const dlHtml = otherEntries.length
        ? `<dl class="fm-fields">${otherEntries.map(([k, v]) => `<dt>${escapeHtmlBasic(k)}</dt><dd>${escapeHtmlBasic(v)}</dd>`).join("")}</dl>`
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

  const headings = extractHeadings(src || "");
  return { html: fmCard + html, headings };
}

function slug(text) {
  return text.toLowerCase().replace(/[^a-z0-9\s-]/g, "").trim().replace(/\s+/g, "-");
}

function extractHeadings(src) {
  const out = [];
  let inFence = false;
  for (const ln of src.split("\n")) {
    if (/^```/.test(ln)) { inFence = !inFence; continue; }
    if (inFence) continue;
    const m = ln.match(/^(#{1,6})\s+(.*)$/);
    if (m) out.push({ level: m[1].length, text: m[2].trim(), id: slug(m[2]) });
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
    <div class="tb-wincontrols">
      <button class="wc-btn wc-min"   id="btn-win-min"   title="Minimize">${icon("win-min",   13)}</button>
      <button class="wc-btn wc-max"   id="btn-win-max"   title="Maximize">${icon("win-max",   13)}</button>
      <button class="wc-btn wc-close" id="btn-win-close" title="Close"   >${icon("x",         13)}</button>
    </div>
  </div>
  <div class="toolbar" id="toolbar">
    <div class="tb-left">
      <button class="icon-btn" id="btn-sidebar" title="Toggle sidebar (Ctrl+B)">${icon("sidebar")}</button>
      <div class="tabs" id="tabs"></div>
      <button class="icon-btn" id="btn-newtab" title="New file">${icon("plus")}</button>
    </div>
    <div class="mode-toggle">
      <button class="mode-seg" data-mode="view">${icon("eye")} View</button>
      <button class="mode-seg" data-mode="split">${icon("columns")} Split</button>
      <button class="mode-seg" data-mode="edit">${icon("edit")} Edit</button>
    </div>
    <div class="tb-right-toolbar">
      <button class="icon-btn" id="btn-open" title="Open file (Ctrl+O)">${icon("folder-open")}</button>
      <button class="icon-btn" id="btn-save" title="Save (Ctrl+S)">${icon("save")}</button>
      <button class="icon-btn" id="btn-find" title="Find (Ctrl+F)">${icon("search")}</button>
      <button class="icon-btn" id="btn-outline" title="Outline (Ctrl+\\)">${icon("list")}</button>
      <button class="icon-btn" id="btn-settings" title="Settings (Ctrl+,)">${icon("settings")}</button>
    </div>
  </div>

  <div class="body">
    <aside class="sidebar" id="sidebar"></aside>
    <div class="main" id="main">
      <div id="formatbar" class="formatbar" hidden>
        <button class="fmt-btn" data-fmt="bold"   title="Bold"><b>B</b></button>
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
          <input id="find-input" placeholder="Find in document…"/>
          <span class="count" id="find-count">—</span>
          <button class="icon-btn" id="btn-find-regex" title="Use regular expression (Alt+R)">${icon("regex", 13)}</button>
          <button class="icon-btn" id="btn-find-prev" title="Previous match (Shift+Enter)">${icon("chevron-up", 13)}</button>
          <button class="icon-btn" id="btn-find-next" title="Next match (Enter)">${icon("chevron-down", 13)}</button>
          <button class="icon-btn" id="btn-find-close" title="Close (Esc)">${icon("x", 13)}</button>
        </div>
        <div class="findbar-row replace-row">
          ${icon("edit", 13)}
          <input id="replace-input" placeholder="Replace with…"/>
          <button class="ghost-btn" id="btn-replace" title="Replace current match">Replace</button>
          <button class="ghost-btn" id="btn-replace-all" title="Replace all matches">All</button>
        </div>
      </div>
      <div id="content"></div>
    </div>
    <aside class="outline" id="outline"></aside>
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
  <aside class="settings-panel" id="settings-panel">
    <div class="settings-head">
      <h3>Settings</h3>
      <button class="icon-btn" id="btn-settings-close">${icon("x")}</button>
    </div>
    <div class="settings-body" id="settings-body"></div>
  </aside>

  <div class="confirm-overlay" id="confirm-overlay">
    <div class="confirm-box">
      <div class="confirm-msg" id="confirm-msg"></div>
      <div class="confirm-actions" id="confirm-actions"></div>
    </div>
  </div>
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
  outline:    $("outline"),
  statusbar:  $("statusbar"),
  statsPopup:    $("stats-popup"),
  formatbar:     $("formatbar"),
  findbar:       $("findbar"),
  findInput:     $("find-input"),
  findCount:     $("find-count"),
  replaceInput:  $("replace-input"),
  settingsPanel:    $("settings-panel"),
  settingsOverlay:  $("settings-overlay"),
  settingsBody:     $("settings-body"),
  switcher:         $("switcher-overlay"),
  switcherInput:    $("switcher-input"),
  switcherList:     $("switcher-list"),
  gsearch:          $("gsearch-overlay"),
  gsearchInput:     $("gsearch-input"),
  gsearchResults:   $("gsearch-results"),
};

// ---------- Window controls ----------
(function setupWindowControls() {
  const winApi = window.__TAURI__ && window.__TAURI__.window;
  if (!winApi) return;
  const win = (winApi.getCurrentWindow || winApi.getCurrent).call(winApi);

  $("btn-win-close").addEventListener("click", () => win.close());
  $("btn-win-min").addEventListener("click",   () => win.minimize());
  $("btn-win-max").addEventListener("click",   () => win.toggleMaximize());

  // Drag the window when mousedown hits the titlebar background (not controls).
  $("titlebar").addEventListener("mousedown", (e) => {
    if (e.button !== 0) return;
    if (e.target.closest(".tb-wincontrols")) return;
    win.startDragging();
  });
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
    !t.showOutline || !activeFile() || state.mode === "split"
  );
  els.app.classList.toggle("focus-mode", !!(t.focusMode && state.mode !== "view"));

  if (t.vimMode !== _vim.on) vimActivate(t.vimMode);

  const ta = document.getElementById("editor-area");
  if (ta) {
    ta.spellcheck = t.spellcheck;
    ta.style.whiteSpace = t.wordWrap !== false ? "pre-wrap" : "pre";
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
    alert(`That font is ${(buf.byteLength/1024/1024).toFixed(1)} MB — too large to embed. Use a smaller .woff2.`);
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
    alert("Could not load that font file: " + err);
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
  saveSettings();
  applySettings();
  if (key === "density" || key === "showGutter") renderContent();
  if (key === "theme") { initMermaid(); rerunMermaidOnExisting(); }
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
  }
  scheduleMermaid();
}

// ---------- Recent files ----------
function pushRecent(path, name) {
  if (!path) return;
  const list = state.settings.recents.filter(r => r.path !== path);
  list.unshift({ path, name, lastOpened: Date.now() });
  state.settings.recents = list.slice(0, 12);
  saveSettings();
}

async function openRecent(path) {
  if (!invoke) return;
  try {
    const file = await invoke("open_file_at", { path });
    adoptOpenedFile(file);
  } catch (err) {
    // File was moved/deleted — prune it.
    state.settings.recents = state.settings.recents.filter(r => r.path !== path);
    saveSettings();
    renderSidebar();
    alert(`Could not open ${path}: ${err}`);
  }
}

function adoptOpenedFile(file) {
  const existing = state.files.find(f => f.path === file.path);
  if (existing) {
    existing.content = file.content;
    existing.dirty = false;
    if (file.path && (state.settings.pinnedPaths || []).includes(file.path)) existing.pinned = true;
    if (!state.openTabs.includes(existing.id)) state.openTabs.push(existing.id);
    state.activeId = existing.id;
  } else {
    const f = newFile({ name: file.name, path: file.path, content: file.content });
    if (file.path && (state.settings.pinnedPaths || []).includes(file.path)) f.pinned = true;
    state.files.push(f);
    state.openTabs.push(f.id);
    state.activeId = f.id;
  }
  pushRecent(file.path, file.name);
  watchActive();
  renderAll();
  saveSession();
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
  const active = state.files.find(f => f.path === node.path && f.id === state.activeId);
  const isImg = /\.(png|jpe?g|gif|svg|webp|avif|bmp)$/i.test(node.name);
  const dragAttrs = isImg
    ? ` draggable="true" data-drag-path="${escapeHtml(node.path)}" data-drag-name="${escapeHtml(node.name)}"`
    : "";
  return `
    <div class="sb-row file${active ? " active" : ""}" data-open-path="${escapeHtml(node.path)}" title="${escapeHtml(node.path)}" style="padding-left:${8 + depth * 14 + 18}px"${dragAttrs}>
      <span class="sb-icon">${icon(isImg ? "image" : "file-text", 13)}</span>
      <span class="sb-name">${escapeHtml(node.name)}</span>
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

async function onExternalChange(path) {
  const f = state.files.find(x => x.path === path);
  if (!f) return;
  let reload = true;
  if (f.dirty) {
    reload = confirm(
      `"${f.name}" was changed outside the editor, but you have unsaved changes here.\n\nDiscard your changes and reload from disk?`
    );
  }
  if (!reload) return;
  try {
    const fresh = await invoke("open_file_at", { path });
    f.content = fresh.content;
    f.dirty = false;
    saveDraftsThrottled();
    if (f.id === state.activeId) {
      renderContent();
      renderOutline();
      renderStatus();
      renderTitle();
      renderTabs();
    }
  } catch (err) {
    console.warn("reload failed", err);
  }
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

function saveSession() {
  try {
    const paths = state.openTabs
      .map(id => state.files.find(f => f.id === id))
      .filter(f => f && f.path)
      .map(f => f.path);
    const active = state.files.find(f => f.id === state.activeId);
    const activePath = (active && active.path) || null;
    localStorage.setItem("jmg.session", JSON.stringify({ paths, activePath }));
  } catch (err) { console.warn("session save failed", err); }
}

async function restoreSession() {
  if (!invoke) return;
  try {
    const raw = localStorage.getItem("jmg.session");
    if (!raw) return;
    const { paths, activePath } = JSON.parse(raw);
    if (!paths || !paths.length) return;
    for (const path of paths) {
      try {
        const file = await invoke("open_file_at", { path });
        const existing = state.files.find(f => f.path === file.path);
        if (existing) {
          if (!state.openTabs.includes(existing.id)) state.openTabs.push(existing.id);
        } else {
          const f = newFile({ name: file.name, path: file.path, content: file.content });
          if ((state.settings.pinnedPaths || []).includes(file.path)) f.pinned = true;
          state.files.push(f);
          state.openTabs.push(f.id);
        }
      } catch (err) {
        console.warn("session restore: could not open", path, err);
      }
    }
    if (activePath) {
      const af = state.files.find(f => f.path === activePath);
      if (af) state.activeId = af.id;
    }
  } catch (_) {}
}

// ---------- Scroll sync (split mode) ----------
let __scrollSyncCleanup = null;
function attachScrollSync() {
  // Remove any previous listeners first.
  if (__scrollSyncCleanup) { __scrollSyncCleanup(); __scrollSyncCleanup = null; }
  if (!state.settings.scrollSync || state.mode !== "split") return;
  const editorPane = document.querySelector(".split .pane:first-child .editor");
  const readerPane = document.querySelector(".split .pane:last-child .reader");
  if (!editorPane || !readerPane) return;

  // Track which pane last initiated a scroll so we don't create ping-pong.
  let leader = null;
  let leaderTimer = null;
  const setLeader = (side) => {
    leader = side;
    clearTimeout(leaderTimer);
    leaderTimer = setTimeout(() => { leader = null; }, 150);
  };

  const syncEditorToReader = () => {
    if (leader === "reader") return;
    setLeader("editor");
    const ratio = editorPane.scrollTop / Math.max(1, editorPane.scrollHeight - editorPane.clientHeight);
    readerPane.scrollTop = ratio * Math.max(0, readerPane.scrollHeight - readerPane.clientHeight);
  };
  const syncReaderToEditor = () => {
    if (leader === "editor") return;
    setLeader("reader");
    const ratio = readerPane.scrollTop / Math.max(1, readerPane.scrollHeight - readerPane.clientHeight);
    editorPane.scrollTop = ratio * Math.max(0, editorPane.scrollHeight - editorPane.clientHeight);
  };

  editorPane.addEventListener("scroll", syncEditorToReader, { passive: true });
  readerPane.addEventListener("scroll", syncReaderToEditor, { passive: true });
  __scrollSyncCleanup = () => {
    editorPane.removeEventListener("scroll", syncEditorToReader);
    readerPane.removeEventListener("scroll", syncReaderToEditor);
    clearTimeout(leaderTimer);
  };
}

// ---------- Scroll position persistence across mode/file switches ----------
function saveScrollPos() {
  const a = activeFile();
  if (!a) return;
  const reader = document.querySelector(".reader");
  const editor = document.querySelector(".editor");
  if (reader) a._readerScroll = reader.scrollTop;
  if (editor) a._editorScroll = editor.scrollTop;
}

function restoreScrollPos() {
  const a = activeFile();
  if (!a) return;
  requestAnimationFrame(() => {
    const reader = document.querySelector(".reader");
    const editor = document.querySelector(".editor");
    if (reader && a._readerScroll != null) reader.scrollTop = a._readerScroll;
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

function printDocument() {
  const prev = state.mode;
  if (prev !== "view") {
    state.mode = "view";
    renderContent();
  }
  document.body.classList.add("printing");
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
</head>
<body>
<div class="export-wrap md">${bodyHtml}</div>
</body>
</html>`;

    await invoke("save_file", { path, content: doc });
    showWlToast("Exported to " + path.split(/[\\/]/).pop());
  } catch (err) {
    alert("HTML export failed: " + err);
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
    alert("Portable export failed: " + err);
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
    alert("Export failed: " + err);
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
    alert("Import failed: " + err);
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

function showTabMenu(id, pinned, x, y) {
  document.querySelector(".tab-ctx-menu")?.remove();
  const menu = document.createElement("div");
  menu.className = "tab-ctx-menu";
  menu.style.left = x + "px";
  menu.style.top = y + "px";

  const f = state.files.find(x => x.id === id);

  const renameItem = document.createElement("div");
  renameItem.className = "tab-ctx-item" + (f && f.path ? "" : " disabled");
  renameItem.textContent = "Rename file…";
  if (f && f.path) renameItem.onclick = () => { renameFile(id); menu.remove(); };

  const pinItem = document.createElement("div");
  pinItem.className = "tab-ctx-item";
  pinItem.textContent = pinned ? "Unpin tab" : "Pin tab";
  pinItem.onclick = () => { pinned ? unpinTab(id) : pinTab(id); menu.remove(); };

  const closeItem = document.createElement("div");
  closeItem.className = "tab-ctx-item" + (pinned ? " disabled" : "");
  closeItem.textContent = "Close tab";
  if (!pinned) closeItem.onclick = () => { closeTab(id); menu.remove(); };

  const closeOthers = document.createElement("div");
  closeOthers.className = "tab-ctx-item";
  closeOthers.textContent = "Close other tabs";
  closeOthers.onclick = () => {
    const others = state.openTabs.filter(t => t !== id);
    for (const t of others) {
      const tf = state.files.find(x => x.id === t);
      if (!tf || !tf.pinned) closeTab(t);
    }
    menu.remove();
  };

  menu.append(renameItem, pinItem, closeItem, closeOthers);
  document.body.append(menu);

  const onDocClick = () => { menu.remove(); document.removeEventListener("click", onDocClick); document.removeEventListener("keydown", onDocKey); };
  const onDocKey = (e) => { if (e.key === "Escape") { menu.remove(); document.removeEventListener("click", onDocClick); document.removeEventListener("keydown", onDocKey); } };
  document.addEventListener("click", onDocClick, { once: true });
  document.addEventListener("keydown", onDocKey, { once: true });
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

  // Mode segments active state
  document.querySelectorAll(".mode-seg").forEach(b => {
    b.classList.toggle("active", b.dataset.mode === state.mode);
  });

  // Sidebar/outline toggle buttons
  document.getElementById("btn-sidebar").classList.toggle("active", state.settings.showSidebar);
  document.getElementById("btn-outline").classList.toggle("active", state.settings.showOutline);
  document.getElementById("btn-find").classList.toggle("active", state.findOpen);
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
  const recentItems = recents.map(r => `
    <div class="sb-row file" data-recent="${escapeHtml(r.path)}" title="${escapeHtml(r.path)}">
      <span class="sb-icon">${icon("file-text", 13)}</span>
      <span class="sb-name">${escapeHtml(r.name)}</span>
      <span class="sb-meta">${relativeTime(r.lastOpened)}</span>
    </div>
  `).join("");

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

function renderOutline() {
  const a = activeFile();
  if (!a) { els.outline.innerHTML = ""; return; }

  const heads = extractSectionWords(a.content);
  let html = "";

  if (!heads.length) {
    html = `<div class="outline-title">On this page</div><div class="outline-empty">No headings yet.</div>`;
  } else {
    const total = heads.reduce((acc, h) => acc + h.words, 0);
    // Compute which headings have children (next heading is deeper)
    for (let i = 0; i < heads.length; i++) {
      heads[i].hasChildren = i < heads.length - 1 && heads[i + 1].level > heads[i].level;
    }
    let skipAbove = null; // if set, skip children with level > skipAbove
    const items = heads.map(h => {
      if (skipAbove !== null) {
        if (h.level > skipAbove) return "";
        skipAbove = null;
      }
      const collapsed = _outlineCollapsed.has(h.id);
      if (collapsed && h.hasChildren) skipAbove = h.level;
      const fold = h.hasChildren
        ? `<span class="outline-fold" data-fold="${escapeHtml(h.id)}">${collapsed ? "▸" : "▾"}</span>`
        : "";
      return `
        <div class="outline-item h${h.level}${h.id === state.activeHeading ? " active" : ""}"
             data-jump="${h.id}" title="${h.words} words">
          ${fold}<span>${escapeHtml(h.text)}</span>
          <span class="outline-count">${h.words}</span>
        </div>
      `;
    }).join("");
    html = `<div class="outline-title">On this page <span class="outline-total">${total} w</span></div><div class="outline-list">${items}</div>`;
  }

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

  els.outline.innerHTML = html;
}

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
  els.formatbar.hidden = !a || state.mode === "view";
  if (!a) {
    els.content.innerHTML = `
      <div class="empty">
        <img class="empty-logo" src="logo-hash.svg" alt=""/>
        <h2>Open a file to begin</h2>
        <p>Pick a markdown file from disk, drop one onto this window, or start a new draft.</p>
        <div class="actions">
          <button class="btn" id="empty-open">Open file</button>
          <button class="btn ghost" id="empty-new">New document</button>
        </div>
        <p style="margin-top:12px;">or press <kbd>${MOD_LABEL}</kbd>+<kbd>O</kbd></p>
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
              <textarea class="editor-textarea" id="editor-area" spellcheck="${t.spellcheck}"></textarea>
            </div>
          </div>
        </div>
      </div>
    `;
    const ta = document.getElementById("editor-area");
    ta.value = a.content;
    ta.style.whiteSpace = state.settings.wordWrap !== false ? "pre-wrap" : "pre";
    updateHighlight();
    ta.focus();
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
                <textarea class="editor-textarea" id="editor-area" spellcheck="${t.spellcheck}"></textarea>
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
  const esc = s => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const divs = content.split("\n")
    .map(l => `<div>${esc(l) || "&#8203;"}</div>`)
    .join("");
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
  const lines = content.split("\n");
  let fenceDepth = 0;
  let blankRun = 0;
  const headingSeen = new Map();

  for (let i = 0; i < lines.length; i++) {
    const ln = lines[i];
    const lineNo = i + 1;

    const fenceM = ln.match(/^(`{3,}|~{3,})/);
    if (fenceM) {
      if (fenceDepth === 0) {
        fenceDepth = fenceM[1].length;
      } else if (fenceM[1].length >= fenceDepth) {
        fenceDepth = 0;
      }
      blankRun = 0;
      continue;
    }
    if (fenceDepth > 0) { blankRun = 0; continue; }

    // ATX heading without space after #
    if (/^#{1,6}[^#\s]/.test(ln)) {
      issues.push({ line: lineNo, msg: "Heading missing space after #" });
    }

    // Duplicate headings
    const hM = ln.match(/^#{1,6}\s+(.*)/);
    if (hM) {
      const key = hM[1].trim().toLowerCase();
      if (headingSeen.has(key)) {
        issues.push({ line: lineNo, msg: `Duplicate heading "${hM[1].trim()}"` });
      } else {
        headingSeen.set(key, lineNo);
      }
    }

    // Excess blank lines (>2 consecutive)
    if (ln.trim() === "") {
      blankRun++;
      if (blankRun === 3) {
        issues.push({ line: lineNo, msg: "More than two consecutive blank lines" });
      }
    } else {
      blankRun = 0;
    }
  }

  if (fenceDepth > 0) {
    issues.push({ line: lines.length, msg: "Unclosed code fence" });
  }

  return issues;
}

function scheduleLint() {
  clearTimeout(_lintTimer);
  _lintTimer = setTimeout(() => {
    const a = activeFile();
    _lintIssues = a ? lintMarkdown(a.content) : [];
    renderStatus();
  }, 800);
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

  const rows = _lintIssues.map(iss => `
    <div class="lint-row" data-lint-line="${iss.line}">
      <span class="lint-loc">L${iss.line}</span>
      <span class="lint-msg">${escapeHtml(iss.msg)}</span>
    </div>
  `).join("");
  panel.innerHTML = `
    <div class="lint-head">
      <span>Lint — ${_lintIssues.length ? _lintIssues.length + " issue" + (_lintIssues.length !== 1 ? "s" : "") : "no issues"}</span>
      <button class="icon-btn" data-lint-close>${icon("x", 13)}</button>
    </div>
    ${rows ? `<div class="lint-body">${rows}</div>` : ""}
  `;
}

// Single delegated listener — survives innerHTML replacements.
(function wireLintPanel() {
  document.addEventListener("click", (e) => {
    if (e.target.closest("[data-lint-close]")) { toggleLintPanel(false); return; }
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
  const goal = t.wordGoal | 0;
  let wordSpan;
  if (goal > 0) {
    const pct = Math.min(100, Math.round((words / goal) * 100));
    const done = words >= goal;
    const near = !done && pct >= 80;
    const cls = done ? "goal-done" : near ? "goal-near" : "";
    wordSpan = `<span class="group word-goal-group ${cls}" id="status-words" title="Word goal: ${goal.toLocaleString()} — click for document statistics" style="cursor:pointer">` +
      `<span class="goal-bar"><span class="goal-fill" style="width:${pct}%"></span></span>` +
      `${words.toLocaleString()} / ${goal.toLocaleString()} words · ${pct}%</span>`;
  } else {
    wordSpan = `<span class="group" id="status-words" title="Click for document statistics" style="cursor:pointer">${words.toLocaleString()} words · ${chars.toLocaleString()} chars</span>`;
  }
  const sessionSpan = (_sessionStart !== null)
    ? `<span class="group">↑ ${fmtSession(Date.now() - _sessionStart)}</span>`
    : "";
  const savedSpan = _lastSaveTime
    ? `<span class="group saved-indicator" title="Last saved at ${new Date(_lastSaveTime).toLocaleTimeString()}">${icon("check", 11)} ${timeSince(_lastSaveTime)}</span>`
    : "";
  const lintSpan = _lintIssues.length
    ? `<span class="group lint-indicator" id="lint-indicator" title="${_lintIssues.length} lint issue${_lintIssues.length !== 1 ? "s" : ""}">● ${_lintIssues.length}</span>`
    : "";
  els.statusbar.innerHTML = `
    <span class="group">${icon("file-text", 12)} ${escapeHtml(a.path || a.name)}</span>
    <span class="sep"></span>
    <span class="group">Markdown</span>
    <span class="sep"></span>
    <span class="group">UTF-8</span>
    <span class="right">
      ${wordSpan}
      ${sessionSpan}
      ${savedSpan}
      ${lintSpan}
      <span class="group">${icon("clock", 11)} ${minutes} min read</span>
      <span class="group">${THEMES.find(x => x.id === t.theme)?.label || ""}</span>
    </span>
  `;
}

// =====================================================================
// Named snapshots
// =====================================================================

function _snapKey(pathOrName) {
  try { return "jmg.snap." + btoa(pathOrName).replace(/[=+/]/g, c => ({ "=": "", "+": "-", "/": "_" })[c]); }
  catch { return "jmg.snap." + pathOrName.replace(/\W/g, "_"); }
}
function getSnapshots(pathOrName) {
  try { return JSON.parse(localStorage.getItem(_snapKey(pathOrName)) || "[]"); } catch { return []; }
}
function setSnapshots(pathOrName, snaps) {
  try { localStorage.setItem(_snapKey(pathOrName), JSON.stringify(snaps)); } catch (err) { console.warn("snapshot save failed", err); }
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
    <div class="tweak-section">
      <div class="tweak-section-title">Appearance</div>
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
    </div>

    <div class="tweak-section">
      <div class="tweak-section-title">Saved themes</div>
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
    </div>

    <div class="tweak-section">
      <div class="tweak-section-title">Custom theme</div>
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
    </div>

    <div class="tweak-section">
      <div class="tweak-section-title">Typography</div>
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
    </div>

    <div class="tweak-section">
      <div class="tweak-section-title">Layout</div>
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
    </div>

    <div class="tweak-section">
      <div class="tweak-section-title">Behaviour</div>
      ${toggleRow("Auto-save",       "autoSave",    t.autoSave,   TOOLTIPS.autoSave)}
      ${toggleRow("Typewriter mode", "typewriter",  t.typewriter, TOOLTIPS.typewriter)}
      ${toggleRow("Focus mode", "focusMode", t.focusMode, TOOLTIPS.focusMode)}
      ${toggleRow("Auto-pair delimiters", "autopair", t.autopair, TOOLTIPS.autopair)}
      ${toggleRow("Smart punctuation", "smartPunctuation", t.smartPunctuation, TOOLTIPS.smartPunctuation)}
      ${toggleRow("Spell check", "spellcheck", t.spellcheck, TOOLTIPS.spellcheck)}
      ${toggleRow("Word wrap", "wordWrap", t.wordWrap !== false, TOOLTIPS.wordWrap)}
      ${toggleRow("Vim mode", "vimMode", t.vimMode, "Modal editing: Normal, Insert, and Visual modes with standard vim keybindings.")}
      ${toggleRow("Scroll sync (split)", "scrollSync", t.scrollSync, TOOLTIPS.scrollSync)}
      ${row(`Auto-save delay <span class="val">${t.autoSaveDelay}ms</span>`, "Wait this long after the last keystroke before saving.", `
        <input class="tweak-slider" type="range" min="500" max="5000" step="100" value="${t.autoSaveDelay}" data-tk="autoSaveDelay"/>
      `)}
      ${row("Word goal", TOOLTIPS.wordGoal, `
        <input class="tweak-input word-goal-input" type="number" min="0" max="1000000" step="100"
          value="${t.wordGoal || 0}" placeholder="0 = off" data-tk="wordGoal"/>
      `)}
    </div>

    <div class="tweak-section">
      <div class="tweak-section-title">Snippets</div>
      <div class="hint">Type a trigger word then <kbd>Space</kbd> to expand it. Placeholders: <code>\${date}</code>, <code>\${time}</code>, <code>\${file.name}</code>, <code>\${selection}</code>.</div>
      ${renderSnippetsList()}
    </div>

    <div class="tweak-section">
      <div class="tweak-section-title">Custom commands</div>
      <div class="hint">Press <kbd>Ctrl</kbd>+<kbd>P</kbd> to open the palette. Add your own commands here — placeholders <code>\${date}</code>, <code>\${time}</code>, <code>\${file.name}</code>, <code>\${file.path}</code>, <code>\${selection}</code> are substituted at run time.</div>
      ${renderCommandsList()}
      ${renderCommandEditor()}
    </div>

    <div class="tweak-section">
      <div class="tweak-section-title">Settings</div>
      <div class="settings-actions">
        <button class="ghost-btn" id="btn-export-settings" title="Save your settings as a JSON file">${icon("save", 12)} Export…</button>
        <button class="ghost-btn" id="btn-import-settings" title="Load settings from a JSON file">${icon("folder-open", 12)} Import…</button>
        <button class="ghost-btn" id="btn-reset-settings" title="Reset all customisation to defaults">${icon("x", 12)} Reset all</button>
      </div>
    </div>

    <div class="tweak-section">
      <div class="tweak-section-title">Support simple-mark</div>
      <div class="hint">simple-mark is free and open source. If it saves you time, a coffee or a sponsor goes a long way.</div>
      <div class="support-links">
        <button class="support-btn kofi-btn" data-open-url="https://ko-fi.com/TODO" title="Buy me a coffee on Ko-fi">
          ${icon("coffee", 13)} Buy me a coffee
        </button>
        <button class="support-btn github-btn" data-open-url="https://github.com/sponsors/TODO" title="Sponsor on GitHub">
          ${icon("heart", 13)} GitHub Sponsors
        </button>
      </div>
    </div>
  `;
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
        <div class="tweak-label">Label</div>
        <input type="text" class="tweak-input" id="cmd-label" value="${escapeHtml(cur.label || "")}" placeholder="e.g. Insert today's date"/>
      </div>
      <div class="tweak-row">
        <div class="tweak-label">Keywords (optional)</div>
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
          <div class="tweak-label">Text to insert</div>
          <textarea class="tweak-input cmd-text" id="cmd-text" rows="5" placeholder="Hello \${file.name}, today is \${date}.">${escapeHtml(cur.text || "")}</textarea>
        </div>
      </div>
      <div class="cmd-kind-pane" data-kind-pane="wrap">
        <div class="tweak-row">
          <div class="tweak-label">Prefix</div>
          <input type="text" class="tweak-input mono-input" id="cmd-prefix" value="${escapeHtml(cur.prefix || "")}" placeholder="e.g. **"/>
        </div>
        <div class="tweak-row">
          <div class="tweak-label">Suffix</div>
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

function row(label, tooltip, body) {
  return `
    <div class="tweak-row" title="${esc(tooltip || "")}">
      <div class="tweak-label">${label}</div>
      ${body}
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

  // word count → document stats popup
  if (e.target.closest("#status-words")) { showDocStats(); return; }
});

els.app.addEventListener("contextmenu", (e) => {
  const tab = e.target.closest(".tab[data-id]");
  if (!tab) return;
  e.preventDefault();
  const id = tab.dataset.id;
  const f = state.files.find(x => x.id === id);
  if (!f) return;
  showTabMenu(id, f.pinned, e.clientX, e.clientY);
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
  saveSession();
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

document.getElementById("btn-settings").onclick = () => toggleSettings();
document.getElementById("btn-settings-close").onclick = () => toggleSettings(false);
els.settingsOverlay.onclick = () => toggleSettings(false);
document.getElementById("btn-sidebar").onclick = () => setTweak("showSidebar", !state.settings.showSidebar);
document.getElementById("btn-outline").onclick = () => setTweak("showOutline", !state.settings.showOutline);
document.getElementById("btn-find").onclick = () => toggleFind();
document.getElementById("btn-find-close").onclick = () => toggleFind(false);
document.getElementById("btn-find-prev").onclick = () => findNext(true);
document.getElementById("btn-find-next").onclick = () => findNext(false);
document.getElementById("btn-find-regex").onclick = () => {
  state.findRegex = !state.findRegex;
  document.getElementById("btn-find-regex").classList.toggle("active", state.findRegex);
  highlightFind();
};
document.getElementById("btn-replace").onclick = () => replaceOnce();
document.getElementById("btn-replace-all").onclick = () => replaceAll();
els.replaceInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    if (e.shiftKey) replaceAll();
    else replaceOnce();
    e.preventDefault();
  }
});
els.findInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") { findNext(e.shiftKey); e.preventDefault(); }
});
document.getElementById("btn-open").onclick = () => openFileDialog();
document.getElementById("btn-save").onclick = () => saveActive();
document.getElementById("btn-newtab").onclick = () => createBlank();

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
  } else if (el.type === "number") {
    const val = Math.max(0, parseInt(el.value, 10) || 0);
    setTweak(k, val);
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

  // Support links
  const openUrlBtn = e.target.closest("[data-open-url]");
  if (openUrlBtn) { openUrl(openUrlBtn.dataset.openUrl); return; }

  // Settings actions
  if (e.target.closest("#btn-export-settings")) { exportSettings(); return; }
  if (e.target.closest("#btn-import-settings")) { importSettings(); return; }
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
  if (e.target.closest("#empty-new")) createBlank();
});

// Editor input — preserve focus, only update preview + outline + status.
els.content.addEventListener("input", (e) => {
  if (e.target.id !== "editor-area") return;
  const a = activeFile();
  if (!a) return;
  a.content = e.target.value;
  a.dirty = true;
  scheduleHighlight(); // rAF-coalesced: at most one highlight pass per frame
  onAfterEdit();
});
els.content.addEventListener("keydown", (e) => {
  if (e.target.id !== "editor-area") return;
  if (!state.settings.autopair) return;
  const ta = e.target;
  const start = ta.selectionStart;
  const end = ta.selectionEnd;
  const hasSelection = start !== end;
  const after = ta.value[end] || "";

  const PAIRS = { "[": "]", "(": ")", "`": "`", "*": "*", "_": "_", "~": "~" };
  const CLOSE_SKIP = new Set([")", "`"]);

  if (e.key === "Backspace" && !hasSelection) {
    const ch = ta.value[start - 1];
    const nxt = ta.value[start];
    const pairs2 = { "[": "]", "(": ")", "`": "`", "*": "*", "_": "_" };
    if (ch && pairs2[ch] && nxt === pairs2[ch]) {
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

  const close = PAIRS[e.key];
  if (!close) return;

  if (CLOSE_SKIP.has(e.key) && !hasSelection && after === e.key) {
    e.preventDefault();
    ta.setSelectionRange(end + 1, end + 1);
    return;
  }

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
  const expanded = interpolate(snip.body) + " ";
  document.execCommand("insertText", false, expanded);
  flushEdit(ta);
});

// Paste image → save to assets/ next to the doc, insert markdown ref.
els.content.addEventListener("paste", async (e) => {
  if (e.target.id !== "editor-area") return;
  const a = activeFile();
  const items = (e.clipboardData && e.clipboardData.items) || [];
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

// Typewriter scroll on caret movement.
els.content.addEventListener("keyup", (e) => {
  if (e.target.id === "editor-area" && state.settings.typewriter) applyTypewriter();
  if (e.target.id === "editor-area") applyFocusMode();
  if (e.target.id === "editor-area") syncFormatBarState();
});
els.content.addEventListener("click", (e) => {
  if (e.target.id === "editor-area" && state.settings.typewriter) applyTypewriter();
  if (e.target.id === "editor-area") applyFocusMode();
  if (e.target.id === "editor-area") syncFormatBarState();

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
    a.content = toggled;
    a.dirty = true;
    pushHistory(a, { force: true });
    const ta = document.getElementById("editor-area");
    if (ta) ta.value = toggled;
    scheduleHighlight();
    onAfterEdit();
  }
});

// Find bar
let __findHighlightTimer = null;
els.findInput.addEventListener("input", (e) => {
  state.findText = e.target.value;
  clearTimeout(__findHighlightTimer);
  __findHighlightTimer = setTimeout(highlightFind, 50);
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
  { combo: "Mod+B",         cmdId: "tog-sidebar",    label: "Toggle sidebar",         run: () => setTweak("showSidebar", !state.settings.showSidebar) },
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
  { combo: "Mod+,",         cmdId: "settings",         label: "Settings panel",           run: () => toggleSettings() },
  { combo: "Mod+P",         cmdId: "print",          label: "Print / Export PDF",     run: () => printDocument() },
  { combo: "Mod+Shift+P",   cmdId: "palette",        label: "Command palette",        run: () => togglePalette() },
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
];

function shortcutFor(cmdId) {
  const s = SHORTCUTS.find(x => x.cmdId === cmdId);
  return s ? formatCombo(s.combo) : "";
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
    if (state.settingsOpen)        { toggleSettings(false); return; }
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
  for (const s of SHORTCUTS) {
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
      togglePalette(false);
      if (cmd) cmd.run();
    } else if (e.key === "Escape") {
      togglePalette(false);
    }
  });
  list.addEventListener("click", (e) => {
    const row = e.target.closest("[data-pal]");
    if (!row) return;
    const cmd = __palFiltered[+row.dataset.pal];
    togglePalette(false);
    if (cmd) cmd.run();
  });
})();

// ---------- Actions ----------
function setMode(m) {
  if (state.mode === m) return;
  saveScrollPos();
  state.mode = m;
  renderContent();
  renderTabs();
  applySettings();
  attachScrollSync();
  applyTypewriter();
  applyFocusMode();
  restoreScrollPos();
  // Replace controls only make sense when there's a textarea.
  if (state.findOpen) toggleFind(true);
}

function setActive(id) {
  if (state.activeId === id) return;
  saveScrollPos();
  state.activeId = id;
  if (!state.openTabs.includes(id)) state.openTabs.push(id);
  state.activeHeading = null;
  resetSessionState();
  renderAll();
  watchActive();
  attachScrollSync();
  restoreScrollPos();
  saveSession();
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
  // Drop unsaved-without-path files when closed.
  if (f && !state.openTabs.includes(id) && !f.path) {
    state.files = state.files.filter(x => x.id !== id);
  }
  saveSession();
  renderAll();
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
  state.settingsOpen = (typeof force === "boolean") ? force : !state.settingsOpen;
  renderSettings();
}

function toggleFind(force) {
  state.findOpen = (typeof force === "boolean") ? force : !state.findOpen;
  els.findbar.style.display = state.findOpen ? "flex" : "none";
  // Only show replace controls when there's a textarea to operate on.
  const hasEditor = state.mode === "edit" || state.mode === "split";
  els.findbar.classList.toggle("with-replace", state.findOpen && hasEditor);
  renderTabs();
  if (state.findOpen) els.findInput.focus();
  else { clearFindHighlights(); els.findCount.textContent = "—"; }
}

// ---------- Find / Replace in edit-mode textarea ----------
function buildFindRegex() {
  const needle = state.findText;
  if (!needle) return null;
  try {
    const pattern = state.findRegex
      ? needle
      : needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(pattern, "gi");
  } catch (_) {
    return null; // invalid regex — silently ignore
  }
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

  // Edit / split mode: navigate inside the textarea.
  const re = buildFindRegex();
  if (!re) return;
  const text = ta.value;
  const from = reverse ? 0 : ta.selectionEnd;
  let match, last = null;
  if (reverse) {
    while ((match = re.exec(text)) && match.index < ta.selectionStart) last = match;
    if (!last) {
      re.lastIndex = 0;
      while ((match = re.exec(text))) last = match;
    }
  } else {
    re.lastIndex = from;
    last = re.exec(text);
    if (!last) {
      re.lastIndex = 0;
      last = re.exec(text);
    }
  }
  if (!last) return;
  ta.focus();
  ta.setSelectionRange(last.index, last.index + last[0].length);
  const before = text.slice(0, last.index);
  const lh = parseFloat(getComputedStyle(ta).lineHeight) || 20;
  const line = (before.match(/\n/g) || []).length;
  const editor = ta.closest(".editor");
  if (editor) editor.scrollTo({ top: Math.max(0, ta.offsetTop + line * lh - editor.clientHeight / 2) });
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
  ta.value = after;
  a.content = after;
  a.dirty = true;
  scheduleHighlight();
  onAfterEdit();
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
}

function highlightFind() {
  clearFindHighlights();
  if (!state.findText) { els.findCount.textContent = "—"; return; }
  const reader = document.querySelector(".reader-inner");
  if (!reader) { els.findCount.textContent = "—"; return; }
  const re = buildFindRegex();
  if (!re) { els.findCount.textContent = "invalid regex"; return; }
  let count = 0;
  const walk = (node) => {
    if (node.nodeType === 3) {
      const text = node.textContent;
      re.lastIndex = 0;
      if (!re.test(text)) return;
      re.lastIndex = 0;
      const frag = document.createDocumentFragment();
      let last = 0;
      text.replace(re, (m, idx) => {
        frag.appendChild(document.createTextNode(text.slice(last, idx)));
        const mk = document.createElement("mark");
        mk.className = "__find_hit";
        mk.textContent = m;
        frag.appendChild(mk);
        last = idx + m.length;
        count++;
      });
      frag.appendChild(document.createTextNode(text.slice(last)));
      node.parentNode.replaceChild(frag, node);
    } else if (node.nodeType === 1 && node.childNodes && !node.classList?.contains("__find_hit")) {
      Array.from(node.childNodes).forEach(walk);
    }
  };
  walk(reader);
  if (count === 0) {
    els.findCount.textContent = "0";
    return;
  }
  // Auto-activate the first match and show 1/N counter.
  const hits = document.querySelectorAll("mark.__find_hit");
  hits[0].classList.add("__find_active");
  hits[0].scrollIntoView({ block: "center", behavior: "smooth" });
  els.findCount.textContent = `1 / ${count}`;
}

function clearFindHighlights() {
  document.querySelectorAll("mark.__find_hit").forEach(m => {
    const t = document.createTextNode(m.textContent);
    m.parentNode.replaceChild(t, m);
  });
}

function jumpToHeading(id) {
  const el = document.querySelector(`.reader-inner [id="${cssEscape(id)}"]`);
  if (!el) return;
  const reader = el.closest(".reader");
  if (!reader) return;
  const readerRect = reader.getBoundingClientRect();
  const elRect = el.getBoundingClientRect();
  const scrollTarget = reader.scrollTop + elRect.top - readerRect.top - 48;
  reader.scrollTo({ top: Math.max(0, scrollTarget), behavior: "smooth" });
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

async function saveActive(opts) {
  const silent = opts && opts.silent;
  const a = activeFile();
  if (!a || !invoke) return;
  try {
    let path = a.path;
    if (!path) {
      if (silent) return; // never pop dialogs from autosave
      path = await invoke("pick_save_path", { defaultName: a.name });
      if (!path) return;
      a.path = path;
      a.name = path.split(/[\\/]/).pop();
    }
    await invoke("save_file", { path, content: a.content });
    a.dirty = false;
    _lastSaveTime = Date.now();
    pushRecent(a.path, a.name);
    watchActive();
    saveSession();
    renderTitle(); renderTabs(); renderStatus(); renderSidebar();
  } catch (err) {
    console.error("save failed", err);
  }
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
  { id: "tab-next", label: "File: Next tab",      kw: "next tab", run: () => cycleTab(+1) },
  { id: "tab-prev", label: "File: Previous tab",  kw: "previous tab", run: () => cycleTab(-1) },
  { id: "open-folder", label: "File: Open folder…", kw: "folder directory open",
    run: () => openFolderDialog() },
  { id: "undo",        label: "Edit: Undo",          kw: "undo", run: () => undo() },
  { id: "redo",        label: "Edit: Redo",          kw: "redo", run: () => redo() },
  { id: "reload",   label: "File: Reload from disk", kw: "reload revert refresh",
    run: () => { const a = activeFile(); if (a && a.path) onExternalChange(a.path); } },

  // Modes
  { id: "view",   label: "Mode: View (Ctrl+1)",   kw: "view read reader", run: () => setMode("view") },
  { id: "split",  label: "Mode: Split (Ctrl+2)",  kw: "split side", run: () => setMode("split") },
  { id: "edit",   label: "Mode: Edit (Ctrl+3)",   kw: "edit write", run: () => setMode("edit") },

  // Panels
  { id: "tog-sidebar",   label: "Toggle: Sidebar (Ctrl+B)", kw: "sidebar files", run: () => setTweak("showSidebar", !state.settings.showSidebar) },
  { id: "tog-outline",   label: "Toggle: Outline (Ctrl+\\)", kw: "outline headings", run: () => setTweak("showOutline", !state.settings.showOutline) },
  { id: "tog-chrome",    label: "Toggle: Chrome (distraction-free)", kw: "chrome focus zen distraction-free", run: () => setTweak("showChrome", !state.settings.showChrome) },
  { id: "tog-gutter",    label: "Toggle: Editor line numbers", kw: "gutter lines numbers", run: () => setTweak("showGutter", !state.settings.showGutter) },
  { id: "tog-typewriter",label: "Toggle: Typewriter mode", kw: "typewriter center caret", run: () => setTweak("typewriter", !state.settings.typewriter) },
  { id: "tog-focus",    label: "Toggle: Focus mode (Ctrl+Shift+F)", kw: "focus dim spotlight concentration", run: () => setTweak("focusMode", !state.settings.focusMode) },
  { id: "tog-autosave",  label: "Toggle: Auto-save", kw: "autosave save automatic", run: () => setTweak("autoSave", !state.settings.autoSave) },
  { id: "tog-scrollsync",label: "Toggle: Scroll sync (split)", kw: "scroll sync split", run: () => setTweak("scrollSync", !state.settings.scrollSync) },

  // Find / palette / settings
  { id: "find",     label: "Find (Ctrl+F)",       kw: "find search", run: () => toggleFind(true) },
  { id: "settings",   label: "Open Settings panel (Ctrl+,)", kw: "settings preferences settings", run: () => toggleSettings(true) },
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
  { id: "export-portable", label: "Export: Save as portable markdown", kw: "export portable commonmark vanilla strip share compatible plain", run: () => exportPortableMarkdown() },
  { id: "doc-stats",   label: "View: Document statistics", kw: "stats words sentences paragraphs readability flesch", run: () => showDocStats() },
  { id: "copy-rich",   label: "Edit: Copy document as rich text", kw: "copy clipboard html rich paste word email", run: () => copyAsRichText() },
  { id: "dup-line",    label: "Edit: Duplicate line (Ctrl+D)", kw: "duplicate copy line clone", run: () => {
    const ta = document.getElementById("editor-area"); if (!ta) return;
    ta.dispatchEvent(Object.assign(new KeyboardEvent("keydown", { key: "d", ctrlKey: true, bubbles: true }), {}));
  } },
  { id: "sort-lines",  label: "Edit: Sort selected lines",  kw: "sort lines alphabetical selection", run: () => sortSelectedLines() },
  { id: "daily-note",  label: "File: Open today's daily note", kw: "daily note today date journal", run: () => openDailyNote() },
  { id: "open-welcome", label: "Help: Open Welcome guide", kw: "welcome help guide tour intro readme", run: () => showWelcome() },
  { id: "fmt-table",   label: "Format: Align table columns",  kw: "table align format pretty", run: () => formatTable() },
  { id: "renumber-list", label: "Edit: Renumber ordered list", kw: "list renumber fix numbers ordered", run: () => renumberList() },
  { id: "ins-toc",    label: "Insert: Table of Contents",    kw: "toc contents headings index", run: () => generateToc() },
  { id: "snap-save",  label: "Snapshot: Save named snapshot…", kw: "snapshot save version history backup", run: () => saveSnapshot() },
  { id: "snap-restore", label: "Snapshot: Restore snapshot…", kw: "snapshot restore version history", run: () => restoreSnapshot() },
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
  // Append dynamic recent-file entries (change on every open) to the static list.
  return [
    ..._STATIC_CMDS,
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
    wrapSelection(interpolate(c.prefix || ""), interpolate(c.suffix || ""));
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
  return String(s)
    .replace(/\$\{date\}/g, `${now.getFullYear()}-${pad(now.getMonth()+1)}-${pad(now.getDate())}`)
    .replace(/\$\{time\}/g, `${pad(now.getHours())}:${pad(now.getMinutes())}`)
    .replace(/\$\{file\.name\}/g, a ? a.name.replace(/\.\w+$/, "") : "")
    .replace(/\$\{file\.path\}/g, a ? (a.path || "") : "")
    .replace(/\$\{selection\}/g, sel)
    .replace(/\$\{selection\|([^}]*)\}/g, sel ? sel : "$1");
}

function insertAtCursor(textRaw) {
  const ta = ensureEditorFocus();
  if (!ta) return;
  const text = interpolate(textRaw);
  const start = ta.selectionStart, end = ta.selectionEnd;
  ta.value = ta.value.slice(0, start) + text + ta.value.slice(end);
  const caret = start + text.length;
  ta.setSelectionRange(caret, caret);
  flushEdit(ta);
}

function wrapSelection(prefix, suffix) {
  const ta = ensureEditorFocus();
  if (!ta) return;
  const start = ta.selectionStart, end = ta.selectionEnd;
  const sel = ta.value.slice(start, end);
  const out = prefix + sel + suffix;
  ta.value = ta.value.slice(0, start) + out + ta.value.slice(end);
  ta.setSelectionRange(start + prefix.length, start + prefix.length + sel.length);
  flushEdit(ta);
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
  a.content = ta.value;
  a.dirty = true;
  // Programmatic edits bypass typing — take an immediate snapshot so each
  // command is an undo-step on its own.
  pushHistory(a, { force: true });
  scheduleHighlight();
  onAfterEdit();
}

// =====================================================================
// UNDO / REDO  — per-file content snapshots.
//
// We keep an app-level history because the textarea is destroyed/recreated
// on mode + file changes (which would clear native undo), and because
// programmatic edits (insert / wrap / replace / paste-image) bypass the
// native undo stack anyway. Snapshots are taken when typing pauses for
// 600 ms, and forced before/after every programmatic edit.
// =====================================================================

const HISTORY_CAP = 200;

function pushHistory(file, opts) {
  opts = opts || {};
  if (!file.history) file.history = [];
  if (file.historyIndex == null) file.historyIndex = -1;
  const last = file.history[file.historyIndex];
  if (last && last.content === file.content && !opts.force) return;
  // Drop any "future" if user undid then made a new change.
  if (file.historyIndex < file.history.length - 1) {
    file.history = file.history.slice(0, file.historyIndex + 1);
  }
  let caret = 0;
  if (state.activeId === file.id) {
    const ta = document.getElementById("editor-area");
    if (ta) caret = ta.selectionStart;
  }
  file.history.push({ content: file.content, caret });
  if (file.history.length > HISTORY_CAP) file.history.shift();
  file.historyIndex = file.history.length - 1;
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
      ta.setSelectionRange(c, c);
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
    const f = state.files[id];
    if (f && f.path) {
      result.push({ path: f.path, name: f.name, open: true });
      seen.add(f.path);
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
      ${f.open ? '<span class="sw-badge">open</span>' : ''}
      <span class="sw-path">${escapeHtml(f.path)}</span>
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
    if (f) { openRecent(f.path); toggleSwitcher(false); }
    return;
  }
});

els.switcherList.addEventListener("click", (e) => {
  const item = e.target.closest("[data-sw-idx]");
  if (!item) return;
  const f = __swFiltered[parseInt(item.dataset.swIdx, 10)];
  if (f) { openRecent(f.path); toggleSwitcher(false); }
});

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
      <div class="palette-row${i === __palIndex ? " active" : ""}" data-pal="${i}">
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

function filterCommands(q) {
  const all = allCommands();
  const needle = q.trim().toLowerCase();
  if (!needle) return all;
  return all
    .map(c => ({ cmd: c, score: fuzzyScore(needle, (c.label + " " + (c.kw || "")).toLowerCase()) }))
    .filter(x => x.score !== -Infinity)
    .sort((a, b) => b.score - a.score)
    .map(x => x.cmd);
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
}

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
  // Collapse to 1px so scrollHeight reports true content height.
  ta.style.height = "1px";
  ta.style.height = Math.max(ta.scrollHeight, window.innerHeight - 240) + "px";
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

function highlightMd(text) {
  let inFence = false;
  return text.split("\n").map(line => {
    // Fenced code block boundary
    const fenceM = line.match(/^(`{3,}|~{3,})/);
    if (fenceM) {
      inFence = !inFence;
      return `<span class="sh-fence">${hlEsc(line)}</span>`;
    }
    if (inFence) return `<span class="sh-code-block">${hlEsc(line)}</span>`;

    // Heading
    const headM = line.match(/^(#{1,6})([ \t]+)(.*)/);
    if (headM) {
      const lvl = headM[1].length;
      return `<span class="sh-hashes">${hlEsc(headM[1])}</span>`
           + `<span class="sh-h${lvl}">${hlEsc(headM[2])}${hlInline(headM[3])}</span>`;
    }

    // Blockquote
    if (/^>/.test(line)) return `<span class="sh-bq">${hlEsc(line)}</span>`;

    // HR
    if (/^(-{3,}|\*{3,}|_{3,})\s*$/.test(line)) return `<span class="sh-hr">${hlEsc(line)}</span>`;

    // Unordered list marker
    const ulM = line.match(/^(\s*)([-*+])([ \t]+)(.*)/);
    if (ulM) {
      return hlEsc(ulM[1])
        + `<span class="sh-list-marker">${hlEsc(ulM[2])}</span>`
        + hlEsc(ulM[3])
        + hlInline(ulM[4]);
    }

    // Ordered list marker
    const olM = line.match(/^(\s*)(\d+\.)([ \t]+)(.*)/);
    if (olM) {
      return hlEsc(olM[1])
        + `<span class="sh-list-marker">${hlEsc(olM[2])}</span>`
        + hlEsc(olM[3])
        + hlInline(olM[4]);
    }

    return hlInline(line);
  }).join("\n");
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
restoreSession().then(async () => {
  await openWelcome();
  initMermaid();
  renderAll();
  watchActive();
  attachScrollSync();
  scheduleMermaid();
  setInterval(() => { if (_lastSaveTime) renderStatus(); }, 20000);
  loadCustomFonts().then(() => {
    applySettings();
    if (state.settingsOpen) renderSettings();
  });
  if (state.settings.folderRoot) {
    loadFolder(state.settings.folderRoot).catch(err =>
      console.warn("could not restore folder", state.settings.folderRoot, err)
    );
  }
});
