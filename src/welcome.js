// The welcome document itself is authored as plain markdown at
// `src-tauri/Welcome.md` and embedded into the binary via `include_str!`
// (see the `read_welcome` Tauri command). Fetched once, cached for the
// life of the app.
let _welcomeCache = null;

async function loadWelcomeContent({ force = false } = {}) {
  if (!force && _welcomeCache !== null) return _welcomeCache;
  try {
    const inv = window.__TAURI__ && window.__TAURI__.core && window.__TAURI__.core.invoke;
    if (inv) {
      _welcomeCache = await inv("read_welcome");
      return _welcomeCache;
    }
  } catch (e) {
    console.warn("read_welcome failed", e);
  }
  // Last-resort fallback if the Tauri bridge isn't available (e.g. opened
  // straight in a browser for debugging).
  _welcomeCache = "# Welcome to simple-mark\n\nOpen a file with **Ctrl+O**.";
  return _welcomeCache;
}
