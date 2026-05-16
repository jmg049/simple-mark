// prose.js — terminology-aware spell-check + rule-based style/grammar pass.
//
// Pure-JS, browser-side, no sidecar process. Loaded as an ES module after
// app.js; exposes a small API on `window.Prose`. All checks are
// deterministic (no LLM). The AI layer is a separate, opt-in surface.
//
// Architecture rationale lives in AI_COMMAND_IDEAS.md at the repo root.

import nspell from "./vendor/nspell.mjs";

const STATE = {
  spell:        null,        // nspell instance, populated by init()
  ready:        false,
  language:     "en-GB",
  terminology:  emptyTerminology(),
  readyResolvers: [],
  // Suggestion cache: nspell.suggest() can be slow on long misspellings.
  suggestCache: new Map(),
};

function emptyTerminology() {
  return {
    // User-accepted words; bypass spell-check regardless of dictionary.
    vocabulary: new Set(),
    // Banned words; flagged at `info` severity when they appear.
    banned:     new Set(),
  };
}

// ---- init / lifecycle ---------------------------------------------------

async function init() {
  try {
    const [aff, dic] = await Promise.all([
      fetch(`dict/${STATE.language}.aff`).then(r => r.text()),
      fetch(`dict/${STATE.language}.dic`).then(r => r.text()),
    ]);
    STATE.spell = nspell(aff, dic);
    STATE.ready = true;
    STATE.readyResolvers.forEach(r => r());
    STATE.readyResolvers = [];
    document.dispatchEvent(new CustomEvent("prose-ready", { detail: { language: STATE.language } }));
  } catch (err) {
    console.error("[prose] init failed:", err);
    // Don't throw — the editor still works without spell-check.
  }
}

function whenReady() {
  if (STATE.ready) return Promise.resolve();
  return new Promise(resolve => STATE.readyResolvers.push(resolve));
}

// Replace the active terminology. Call on document switch and after
// "Add to terminology" actions.
function setTerminology(terms) {
  const next = emptyTerminology();
  if (terms && typeof terms === "object") {
    for (const w of (terms.vocabulary || [])) {
      if (typeof w === "string" && w.length) next.vocabulary.add(w);
    }
    for (const w of (terms.banned || [])) {
      if (typeof w === "string" && w.length) next.banned.add(w.toLowerCase());
    }
  }
  STATE.terminology = next;
  STATE.suggestCache.clear();
}

// ---- spell + style checks ----------------------------------------------

// `[A-Za-z]` core, internal apostrophes (don't, it's), internal hyphens
// (e.g. cross-entropy). Leading/trailing punctuation is stripped by the
// regex boundaries.
const WORD_RE = /[A-Za-z][A-Za-z'’\-]*[A-Za-z]|[A-Za-z]/g;

// Skip identifier-shaped tokens. Spell-checking CamelCase or snake_case
// produces too much noise in technical writing.
const LOOKS_LIKE_CODE = /(?:[a-z][A-Z])|(?:[A-Z]{2,}[a-z])|_/;

function isInTerminology(word) {
  if (STATE.terminology.vocabulary.has(word)) return true;
  // Case-insensitive fallback for terminology entries.
  const lower = word.toLowerCase();
  for (const t of STATE.terminology.vocabulary) {
    if (t.toLowerCase() === lower) return true;
  }
  return false;
}

function correct(word) {
  if (isInTerminology(word)) return true;
  if (LOOKS_LIKE_CODE.test(word)) return true;
  if (!STATE.spell) return true; // can't check yet → don't false-flag
  return STATE.spell.correct(word);
}

// Mask regions where spell/style checks shouldn't run: fenced code,
// inline code, YAML frontmatter, math blocks, URLs, citations.
// Replace with same-length spaces so character offsets stay aligned.
function maskNonProse(text) {
  let out = text;
  const replaceSame = (re) => {
    out = out.replace(re, m => " ".repeat(m.length));
  };
  replaceSame(/```[\s\S]*?```/g);             // fenced code blocks
  replaceSame(/`[^`\n]+`/g);                   // inline code
  replaceSame(/\$\$[\s\S]*?\$\$/g);            // display math
  replaceSame(/\$[^$\n]+\$/g);                 // inline math
  replaceSame(/!\[[^\]]*\]\([^)]+\)/g);        // image refs (path/URL)
  replaceSame(/\[([^\]]+)\]\([^)]+\)/g);       // link refs (keep label, mask URL)
  replaceSame(/\bhttps?:\/\/\S+/gi);           // bare URLs
  replaceSame(/@[A-Za-z_][\w:-]*/g);           // citation keys
  // YAML frontmatter
  if (out.startsWith("---\n")) {
    const end = out.indexOf("\n---\n", 4);
    if (end > 0) {
      out = " ".repeat(end + 5) + out.slice(end + 5);
    }
  }
  return out;
}

// Pure non-AI rule passes. Each returns markers; merged with the
// spell-check markers into a single sorted list.

function checkRepeatedWords(text) {
  // "the the", "is is" — but allow doubled function words that are valid
  // English ("had had", "that that", "is is" between clauses, etc).
  const ALLOW = new Set(["had", "that", "is", "do"]);
  const markers = [];
  const re = /\b([A-Za-z]+)\s+\1\b/gi;
  let m;
  while ((m = re.exec(text)) !== null) {
    if (ALLOW.has(m[1].toLowerCase())) continue;
    markers.push({
      start: m.index, end: m.index + m[0].length,
      word: m[0], kind: "repeated", severity: "warning",
      message: `Repeated word: "${m[1]}"`,
      suggestions: [m[1]],
    });
  }
  return markers;
}

function checkIndefiniteArticle(text) {
  // "a apple" / "an cat". Heuristic — vowel sound, not just vowel letter,
  // is the truth, but this catches the obvious 95%.
  const markers = [];
  const re = /\b(a|an)\s+([A-Za-z]+)/gi;
  let m;
  while ((m = re.exec(text)) !== null) {
    const art = m[1].toLowerCase();
    const next = m[2].toLowerCase();
    const startsVowel = /^[aeiou]/.test(next);
    // Common exceptions where letter ≠ sound.
    if (next === "honest" || next === "hour" || next.startsWith("uni") || next.startsWith("use")) continue;
    if (art === "a" && startsVowel) {
      markers.push({
        start: m.index, end: m.index + 1,
        word: "a", kind: "article", severity: "warning",
        message: `"a ${next}" — try "an ${next}"`,
        suggestions: ["an"],
      });
    } else if (art === "an" && !startsVowel) {
      markers.push({
        start: m.index, end: m.index + 2,
        word: "an", kind: "article", severity: "warning",
        message: `"an ${next}" — try "a ${next}"`,
        suggestions: ["a"],
      });
    }
  }
  return markers;
}

function checkBannedWords(text) {
  if (!STATE.terminology.banned.size) return [];
  const markers = [];
  for (const banned of STATE.terminology.banned) {
    const re = new RegExp(`\\b${escapeRe(banned)}\\b`, "gi");
    let m;
    while ((m = re.exec(text)) !== null) {
      markers.push({
        start: m.index, end: m.index + m[0].length,
        word: m[0], kind: "banned", severity: "info",
        message: `"${banned}" is on the project banned-words list`,
        suggestions: [],
      });
    }
  }
  return markers;
}

function checkDoubleSpace(text) {
  const markers = [];
  const re = / {2,}/g;
  let m;
  while ((m = re.exec(text)) !== null) {
    // Allow leading indentation on lines (markdown list continuation, code).
    const lineStart = text.lastIndexOf("\n", m.index - 1) + 1;
    if (text.slice(lineStart, m.index).match(/^\s*$/)) continue;
    markers.push({
      start: m.index, end: m.index + m[0].length,
      word: m[0], kind: "whitespace", severity: "info",
      message: "Multiple consecutive spaces",
      suggestions: [" "],
    });
  }
  return markers;
}

function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// Full-document pass. Returns sorted marker list.
// Caller renders these as underlines.
function check(text, opts = {}) {
  const enabled = opts.enabled || {};
  const en = (key, def = true) => enabled[key] !== false && (def || enabled[key] === true);

  const markers = [];
  const masked = maskNonProse(text);

  if (STATE.ready && en("spell")) {
    let m;
    while ((m = WORD_RE.exec(masked)) !== null) {
      const word = m[0];
      if (word.length < 2) continue;
      if (correct(word)) continue;
      markers.push({
        start: m.index, end: m.index + word.length,
        word, kind: "spell", severity: "error",
        message: `Unknown word: ${word}`,
        suggestions: null, // resolved lazily via suggest()
      });
    }
  }

  if (en("repeated"))  markers.push(...checkRepeatedWords(masked));
  if (en("article"))   markers.push(...checkIndefiniteArticle(masked));
  if (en("banned"))    markers.push(...checkBannedWords(masked));
  if (en("whitespace")) markers.push(...checkDoubleSpace(text));

  markers.sort((a, b) => a.start - b.start);
  return markers;
}

function suggest(word) {
  if (!STATE.spell) return [];
  if (STATE.suggestCache.has(word)) return STATE.suggestCache.get(word);
  const out = STATE.spell.suggest(word).slice(0, 8);
  STATE.suggestCache.set(word, out);
  return out;
}

// ---- public surface ----------------------------------------------------

window.Prose = {
  init,
  whenReady,
  setTerminology,
  check,
  suggest,
  isReady: () => STATE.ready,
  state:   () => ({ ready: STATE.ready, language: STATE.language, terminology: STATE.terminology }),
};

// Auto-init on script load. Idempotent; safe to call again.
init();
