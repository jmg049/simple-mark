<div style="position: relative; margin: -4px 0 36px; padding: 52px 36px 44px; border-radius: 18px; overflow: hidden; background: linear-gradient(135deg, var(--t-accent-soft) 0%, var(--t-panel) 55%, var(--t-canvas) 100%); border: 1px solid var(--t-hairline); box-shadow: var(--t-shadow);">
  <div style="position: absolute; top: -60px; right: -60px; width: 260px; height: 260px; border-radius: 50%; background: radial-gradient(circle, var(--t-accent) 0%, transparent 70%); opacity: 0.18; pointer-events: none;"></div>
  <div style="position: absolute; bottom: -80px; left: -40px; width: 220px; height: 220px; border-radius: 50%; background: radial-gradient(circle, var(--t-link) 0%, transparent 70%); opacity: 0.10; pointer-events: none;"></div>
  <div style="position: relative;">
    <h1 style="font-size: 2.9em; margin: 0 0 16px; line-height: 1.02; font-weight: 800; letter-spacing: -0.02em; background: linear-gradient(135deg, var(--t-fg-1) 10%, var(--t-accent-strong) 60%, var(--t-accent) 100%); -webkit-background-clip: text; background-clip: text; -webkit-text-fill-color: transparent; color: var(--t-accent-strong);">simple-mark</h1>
    <p style="font-size: 1.12em; color: var(--t-fg-2); max-width: 640px; line-height: 1.55; margin: 0 0 24px;">Reader-first markdown. Open a file and read. Reach further and the editor, search, snippets, maths and diagrams are all here, none of it in your way. What you need is what you get.</p>
    <div style="display: flex; gap: 8px; flex-wrap: wrap;">
      <span style="display: inline-flex; align-items: center; gap: 6px; padding: 6px 13px; background: var(--t-canvas); border: 1px solid var(--t-hairline); border-radius: 999px; font-size: 0.84em; color: var(--t-fg-2); font-weight: 500;"><span style="width: 6px; height: 6px; border-radius: 50%; background: var(--t-accent);"></span>CommonMark + GFM</span>
      <span style="display: inline-flex; align-items: center; gap: 6px; padding: 6px 13px; background: var(--t-canvas); border: 1px solid var(--t-hairline); border-radius: 999px; font-size: 0.84em; color: var(--t-fg-2); font-weight: 500;"><span style="width: 6px; height: 6px; border-radius: 50%; background: var(--t-link);"></span>KaTeX maths</span>
      <span style="display: inline-flex; align-items: center; gap: 6px; padding: 6px 13px; background: var(--t-canvas); border: 1px solid var(--t-hairline); border-radius: 999px; font-size: 0.84em; color: var(--t-fg-2); font-weight: 500;"><span style="width: 6px; height: 6px; border-radius: 50%; background: var(--t-accent-strong);"></span>Mermaid diagrams</span>
      <span style="display: inline-flex; align-items: center; gap: 6px; padding: 6px 13px; background: var(--t-canvas); border: 1px solid var(--t-hairline); border-radius: 999px; font-size: 0.84em; color: var(--t-fg-2); font-weight: 500;"><span style="width: 6px; height: 6px; border-radius: 50%; background: var(--t-fg-2);"></span>189 languages</span>
      <span style="display: inline-flex; align-items: center; gap: 6px; padding: 6px 13px; background: var(--t-canvas); border: 1px solid var(--t-hairline); border-radius: 999px; font-size: 0.84em; color: var(--t-fg-2); font-weight: 500;"><span style="width: 6px; height: 6px; border-radius: 50%; background: var(--t-traffic-2, var(--t-accent));"></span>Native desktop</span>
    </div>
  </div>
</div>

<div style="background: var(--t-panel); border: 1px solid var(--t-hairline); border-left: 3px solid var(--t-accent); border-radius: 8px; padding: 16px 20px; margin: 0 0 28px; font-size: 0.97em; color: var(--t-fg-2); line-height: 1.55;">
  <strong style="color: var(--t-accent-strong);">Simple isn't the same as featureless.</strong> The interface stays out of the way: no ribbons, no nested menus, no panels until you ask for them, but nothing's actually missing. Every action in the app lives behind <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>P</kbd>, fuzzy-searchable. The aim is for a first-time reader to see prose, and for a fluent user to feel like the whole editor folded itself into their fingertips.
</div>

<div style="background: var(--t-canvas); border: 1px dashed var(--t-hairline); border-radius: 8px; padding: 12px 16px; margin: 0 0 28px; font-size: 0.92em; color: var(--t-fg-2);">
  <strong style="color: var(--t-fg-1);">A note on portability.</strong> This whole document is markdown. Open it in any text editor and you'll see plain text. But the rich blocks below (gradient hero, callouts, theme-token swatches, the diagrams and maths) use this app's renderer: standard markdown plus inline HTML and a few non-CommonMark extensions. Paste them into a vanilla CommonMark editor and the styling drops away. When you need a stripped-down copy, see <strong>Take it elsewhere</strong> below for a one-click portable export.
</div>

## Get started in ten seconds

<div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 12px; margin: 16px 0 28px;">
  <div style="padding: 16px 18px; background: var(--t-canvas); border: 1px solid var(--t-hairline); border-radius: 10px;">
    <div style="display: flex; align-items: center; gap: 8px; margin-bottom: 6px;">
      <span style="display: inline-flex; align-items: center; justify-content: center; width: 26px; height: 26px; background: var(--t-accent-soft); color: var(--t-accent-strong); border-radius: 6px; font-weight: 800; font-size: 0.85em;">1</span>
      <strong style="color: var(--t-fg-1);">Open something</strong>
    </div>
    <div style="font-size: 0.92em; color: var(--t-fg-2); line-height: 1.5;"><kbd>Ctrl</kbd>+<kbd>O</kbd> for a file, <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>O</kbd> for a folder, or drag a <code>.md</code> onto the window.</div>
  </div>
  <div style="padding: 16px 18px; background: var(--t-canvas); border: 1px solid var(--t-hairline); border-radius: 10px;">
    <div style="display: flex; align-items: center; gap: 8px; margin-bottom: 6px;">
      <span style="display: inline-flex; align-items: center; justify-content: center; width: 26px; height: 26px; background: var(--t-accent-soft); color: var(--t-accent-strong); border-radius: 6px; font-weight: 800; font-size: 0.85em;">2</span>
      <strong style="color: var(--t-fg-1);">Pick a mode</strong>
    </div>
    <div style="font-size: 0.92em; color: var(--t-fg-2); line-height: 1.5;"><kbd>Ctrl</kbd>+<kbd>1</kbd> read, <kbd>Ctrl</kbd>+<kbd>2</kbd> split, <kbd>Ctrl</kbd>+<kbd>3</kbd> write. Files always open in read mode.</div>
  </div>
  <div style="padding: 16px 18px; background: var(--t-canvas); border: 1px solid var(--t-hairline); border-radius: 10px;">
    <div style="display: flex; align-items: center; gap: 8px; margin-bottom: 6px;">
      <span style="display: inline-flex; align-items: center; justify-content: center; width: 26px; height: 26px; background: var(--t-accent-soft); color: var(--t-accent-strong); border-radius: 6px; font-weight: 800; font-size: 0.85em;">3</span>
      <strong style="color: var(--t-fg-1);">Stay on the keys</strong>
    </div>
    <div style="font-size: 0.92em; color: var(--t-fg-2); line-height: 1.5;">The outline (<kbd>Ctrl</kbd>+<kbd>&#92;</kbd>), find (<kbd>Ctrl</kbd>+<kbd>F</kbd>), quick switcher and global search are all chord-driven.</div>
  </div>
  <div style="padding: 16px 18px; background: var(--t-accent-soft); border: 1px solid var(--t-accent); border-radius: 10px;">
    <div style="display: flex; align-items: center; gap: 8px; margin-bottom: 6px;">
      <span style="display: inline-flex; align-items: center; justify-content: center; width: 26px; height: 26px; background: var(--t-canvas); color: var(--t-accent-strong); border-radius: 6px; font-weight: 800; font-size: 0.85em;">★</span>
      <strong style="color: var(--t-accent-strong);">Forget the rest</strong>
    </div>
    <div style="font-size: 0.92em; color: var(--t-fg-2); line-height: 1.5;"><kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>P</kbd> opens the command palette. Fuzzy-search a verb, hit <kbd>Enter</kbd>.</div>
  </div>
</div>

## Three modes, one document

<div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 0; margin: 16px 0 24px; border: 1px solid var(--t-hairline); border-radius: 10px; overflow: hidden;">
  <div style="padding: 18px; background: var(--t-canvas); border-right: 1px solid var(--t-hairline);">
    <div style="font-size: 0.72em; letter-spacing: 0.15em; text-transform: uppercase; color: var(--t-fg-3); font-weight: 700; margin-bottom: 8px;">Ctrl + 1</div>
    <div style="font-weight: 700; color: var(--t-fg-1); margin-bottom: 4px;">View</div>
    <div style="font-size: 0.9em; color: var(--t-fg-2); line-height: 1.5;">Reader-first. Wide line height, no chrome between you and the prose.</div>
  </div>
  <div style="padding: 18px; background: var(--t-panel); border-right: 1px solid var(--t-hairline);">
    <div style="font-size: 0.72em; letter-spacing: 0.15em; text-transform: uppercase; color: var(--t-fg-3); font-weight: 700; margin-bottom: 8px;">Ctrl + 2</div>
    <div style="font-weight: 700; color: var(--t-fg-1); margin-bottom: 4px;">Split</div>
    <div style="font-size: 0.9em; color: var(--t-fg-2); line-height: 1.5;">Source and preview side-by-side, scroll-synced.</div>
  </div>
  <div style="padding: 18px; background: var(--t-accent-soft);">
    <div style="font-size: 0.72em; letter-spacing: 0.15em; text-transform: uppercase; color: var(--t-accent-strong); font-weight: 700; margin-bottom: 8px;">Ctrl + 3</div>
    <div style="font-weight: 700; color: var(--t-accent-strong); margin-bottom: 4px;">Edit</div>
    <div style="font-size: 0.9em; color: var(--t-fg-2); line-height: 1.5;">Raw markdown with an inline syntax overlay and undo history.</div>
  </div>
</div>

## Markdown essentials

The renderer is full **CommonMark** + **GFM**: **bold**, *italic*, ~~strikethrough~~, `inline code`, [links](https://example.com), and ==highlighted text==. Quotes pick up the accent colour on the left rail:

> "The reader, *I am sure*, will sometimes be tired by the slow march of my style: but he must remember that the work I have to perform is much more laborious."
>
> *Edward Gibbon, on revising his own footnotes*

Footnotes work the standard way[^reader] and so do keyboard chords like <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>P</kbd>.

[^reader]: Hover, jump, or just glance at the bottom of the document. The renderer back-links automatically.

<div style="font-size: 0.88em; color: var(--t-fg-3); margin: -6px 0 16px; font-style: italic;">Everything in this section is standard CommonMark. It'll render identically wherever you paste it.</div>

### Lists and task lists

- Bulleted lists do what you expect
- They nest two levels deep
  - Like this
  - And this
- And task lists are interactive. Click the box:
  - [x] Open simple-mark for the first time
  - [x] Skim the welcome doc
  - [ ] Open one of your own files
  - [ ] Try the command palette

### Tables

| Capability | What it does | Where it lives |
| :--- | :--- | :--- |
| **CommonMark + GFM** | Full markdown spec plus tables, task lists, autolinks, strikethrough | Renderer |
| **Syntax highlighting** | 189 languages with language badge on each block | View & Split |
| **KaTeX** | Inline `$…$` and display `$$…$$` | Renderer |
| **Mermaid** | Theme-aware diagrams; re-renders on theme switch | Renderer |
| **HTML pass-through** | Full inline HTML + CSS, including `var(--t-*)` tokens | Renderer |
| **Find / replace** | Match counter, regex, in-preview highlighting | <kbd>Ctrl</kbd>+<kbd>F</kbd> |
| **Outline** | Auto-generated heading nav, click to jump | <kbd>Ctrl</kbd>+<kbd>&#92;</kbd> |
| **Command palette** | Fuzzy-search every action and custom command | <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>P</kbd> |

<div style="font-size: 0.88em; color: var(--t-fg-3); margin: -6px 0 16px; font-style: italic;">GFM tables, supported by GitHub, GitLab, most static-site generators, and pretty much every modern markdown reader. Click any header above to sort by that column (numeric columns sort numerically; click again to reverse, again to clear).</div>

## Code, with all the trimmings

Fenced blocks pick up a language label and full highlight.js colouring. The Rust and Python snippets below use [`audio_samples`](https://crates.io/crates/audio_samples) — my own audio buffer + DSP crate (also on [PyPI](https://pypi.org/project/audio_samples/) with matching Python bindings):

```rust
// Cargo.toml:  audio_samples = "0.5"
use audio_samples::{AudioSamples, io};

fn rms(path: &str) -> anyhow::Result<f32> {
    let buf: AudioSamples<f32> = io::read(path)?;
    let mean_sq = buf.iter_channel(0)
        .map(|s| s * s)
        .sum::<f32>() / buf.len_samples() as f32;
    Ok(mean_sq.sqrt())
}
```

```typescript
// Tiny debounce used throughout the editor for autosave + outline rebuilds
const debounce = <T extends unknown[]>(fn: (...a: T) => void, ms: number) => {
  let t: ReturnType<typeof setTimeout>;
  return (...a: T) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
};
```

```python
# pip install audio_samples
from audio_samples import AudioSamples

buf = AudioSamples.read("clip.wav")
rms = (buf.channel(0) ** 2).mean() ** 0.5
print(f"{rms:.4f} ({buf.sample_rate} Hz, {buf.num_channels} ch)")
```

Inline code like `useMemo` or `Result<T, E>` keeps its own little chip, and chord hints like <kbd>⌘</kbd>+<kbd>K</kbd> look like physical keys.

<div style="font-size: 0.88em; color: var(--t-fg-3); margin: -2px 0 14px; font-style: italic;">Fenced blocks are universally portable. The colouring is this renderer's job; other editors show plain monospace, which is the right fallback.</div>

## Maths, the way you wrote it on paper

KaTeX renders inline expressions like $E = mc^2$, $\hat{y} = \sigma(Wx + b)$, and $\bigl(\sum_{i=1}^{n} a_i\bigr)^{\!2} \le n \sum_{i=1}^{n} a_i^2$ right alongside prose. For anything heavier, use display mode:

$$
\mathcal{L}(\theta) \;=\; -\frac{1}{N}\sum_{i=1}^{N} \Bigl[\,y_i \log p_\theta(x_i) + (1-y_i)\log\bigl(1 - p_\theta(x_i)\bigr)\Bigr] \label{loss}
$$

$$
\int_{-\infty}^{\infty} e^{-x^2}\, dx \;=\; \sqrt{\pi}
\qquad
\frac{\partial}{\partial x_j} \left( \sum_i a_{ij} x_i \right) = a_{jj} + \sum_{i \ne j} a_{ij}\,\delta_{ij} \label{gaussint}
$$

Display blocks pick up automatic numbering on the right. Add `\label{name}` inside a block to attach a tag, then refer back with `\ref{name}` or `\eqref{name}` in inline math. The cross-entropy loss in $\eqref{loss}$ and the Gaussian integral in $\eqref{gaussint}$ are both numbered for you; drop `\nonumber` or `\notag` into a block to opt out.

<div style="font-size: 0.88em; color: var(--t-fg-3); margin: -2px 0 14px; font-style: italic;">KaTeX runs locally. GitHub renders inline maths too; many editors don't. Where they don't, your expressions show as raw <code>$…$</code>: readable, but unstyled.</div>

## Citations and references

Drop one or more `.bib` files into the open folder and `@key` references in your prose become formatted citations, with a **References** section appended to the preview automatically. Two built-in styles for now — numbered `[1], [2]` (default) or author-year `(Smith 2024)` — selectable from Settings → Citations.

A minimal entry looks like:

```bibtex
@article{shannon1948,
  author  = {Claude E. Shannon},
  title   = {A Mathematical Theory of Communication},
  journal = {Bell System Technical Journal},
  year    = {1948},
  volume  = {27},
  pages   = {379--423}
}
```

With that file in the workspace, writing `As shown by @shannon1948, …` renders to `As shown by [1], …` (numbered) or `As shown by (Shannon 1948), …` (author-year), and the matching entry appears in the auto-generated References list at the bottom of the document. Inside fenced code, inline code, and links, `@key` is left alone. Unknown keys stay as plain text and surface as warnings in the lint panel.

Typing `@` in the editor also pops the autocomplete with every indexed key — handy when you can't remember the slug.

<div style="font-size: 0.88em; color: var(--t-fg-3); margin: -2px 0 14px; font-style: italic;">Built-in MVP styles only; full CSL processing is on the roadmap. The <code>@key</code> syntax itself is portable to Pandoc, which uses the same convention.</div>

## Diagrams that follow your theme

Mermaid blocks render in place and pick up your active palette:

```mermaid
graph LR
  A[Open a file] --> B{Pick a mode}
  B -->|Ctrl+1| C[Read]
  B -->|Ctrl+2| D[Split]
  B -->|Ctrl+3| E[Write]
  C --> F[Outline · TOC · Find]
  D --> F
  E --> G[Autosave · Snapshots · Undo]
  F --> H((Calm))
  G --> H
```

Swap the diagram type freely: sequence diagrams, flowcharts, ER, state, gantt, mindmaps all work the same way. In edit mode, place the caret inside a mermaid block and a small live-preview panel appears at the top-right of the window — debounced so fast typing stays fluid; press × to dismiss until you re-enter the block.

<div style="font-size: 0.88em; color: var(--t-fg-3); margin: -2px 0 14px; font-style: italic;">Mermaid is rendered in-app from a plain <code>mermaid</code>-language code block. Editors that don't support it just show the source, which is itself perfectly readable.</div>

## HTML + CSS, properly first-class

<div style="background: var(--t-accent-soft); border-left: 4px solid var(--t-accent); padding: 14px 18px; border-radius: 0 10px 10px 0; margin: 14px 0 18px; color: var(--t-fg-1); font-size: 0.95em;">
  <strong style="color: var(--t-accent-strong);">Heads up: this is the most app-specific part of the doc.</strong> Every active theme token is exposed as a CSS variable, and the renderer passes raw HTML through. That's why the layouts below look polished here. Open the same file in a vanilla CommonMark reader and you'll see the underlying <code>&lt;div&gt;</code> source: beautiful here, ugly elsewhere. The portable export at the bottom strips this layer for you.
</div>

Here's the live palette right now:

<div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(120px, 1fr)); gap: 8px; margin: 18px 0 26px;">
  <div style="padding: 12px; background: var(--t-app-bg); border: 1px solid var(--t-hairline); border-radius: 8px;"><div style="height: 28px; background: var(--t-app-bg); border: 1px solid var(--t-hairline); border-radius: 4px; margin-bottom: 8px;"></div><div style="font-size: 0.78em; color: var(--t-fg-2); font-family: var(--t-font-mono, ui-monospace, monospace);">--t-app-bg</div></div>
  <div style="padding: 12px; background: var(--t-app-bg); border: 1px solid var(--t-hairline); border-radius: 8px;"><div style="height: 28px; background: var(--t-canvas); border: 1px solid var(--t-hairline); border-radius: 4px; margin-bottom: 8px;"></div><div style="font-size: 0.78em; color: var(--t-fg-2); font-family: var(--t-font-mono, ui-monospace, monospace);">--t-canvas</div></div>
  <div style="padding: 12px; background: var(--t-app-bg); border: 1px solid var(--t-hairline); border-radius: 8px;"><div style="height: 28px; background: var(--t-panel); border: 1px solid var(--t-hairline); border-radius: 4px; margin-bottom: 8px;"></div><div style="font-size: 0.78em; color: var(--t-fg-2); font-family: var(--t-font-mono, ui-monospace, monospace);">--t-panel</div></div>
  <div style="padding: 12px; background: var(--t-app-bg); border: 1px solid var(--t-hairline); border-radius: 8px;"><div style="height: 28px; background: var(--t-accent); border-radius: 4px; margin-bottom: 8px;"></div><div style="font-size: 0.78em; color: var(--t-fg-2); font-family: var(--t-font-mono, ui-monospace, monospace);">--t-accent</div></div>
  <div style="padding: 12px; background: var(--t-app-bg); border: 1px solid var(--t-hairline); border-radius: 8px;"><div style="height: 28px; background: var(--t-accent-soft); border-radius: 4px; margin-bottom: 8px;"></div><div style="font-size: 0.78em; color: var(--t-fg-2); font-family: var(--t-font-mono, ui-monospace, monospace);">--t-accent-soft</div></div>
  <div style="padding: 12px; background: var(--t-app-bg); border: 1px solid var(--t-hairline); border-radius: 8px;"><div style="height: 28px; background: var(--t-link); border-radius: 4px; margin-bottom: 8px;"></div><div style="font-size: 0.78em; color: var(--t-fg-2); font-family: var(--t-font-mono, ui-monospace, monospace);">--t-link</div></div>
  <div style="padding: 12px; background: var(--t-app-bg); border: 1px solid var(--t-hairline); border-radius: 8px;"><div style="height: 28px; background: var(--t-mark-bg); border: 1px solid var(--t-hairline); border-radius: 4px; margin-bottom: 8px;"></div><div style="font-size: 0.78em; color: var(--t-fg-2); font-family: var(--t-font-mono, ui-monospace, monospace);">--t-mark-bg</div></div>
  <div style="padding: 12px; background: var(--t-app-bg); border: 1px solid var(--t-hairline); border-radius: 8px;"><div style="height: 28px; background: var(--t-pre-bg); border: 1px solid var(--t-hairline); border-radius: 4px; margin-bottom: 8px;"></div><div style="font-size: 0.78em; color: var(--t-fg-2); font-family: var(--t-font-mono, ui-monospace, monospace);">--t-pre-bg</div></div>
</div>

Pull any of those into prose to draw the eye. Some recipes worth stealing:

<div style="background: var(--t-accent-soft); border-left: 4px solid var(--t-accent); padding: 14px 18px; border-radius: 0 10px 10px 0; margin: 1.2em 0; color: var(--t-fg-1);">
  <strong style="color: var(--t-accent-strong);">Callout</strong>: a soft accent panel for tips, definitions, or pull-quotes. Uses <code>var(--t-accent-soft)</code> with the accent rail.
</div>

<div style="background: var(--t-pre-bg); border: 1px solid var(--t-hairline); border-radius: 10px; padding: 14px 18px; margin: 1.2em 0; color: var(--t-fg-2);">
  <strong style="color: var(--t-fg-1);">Note box</strong>: neutral container toned like the code-block surface, perfect for footnotes that need to stand out.
</div>

<details style="margin: 1.2em 0; border: 1px solid var(--t-hairline); border-radius: 10px; overflow: hidden; background: var(--t-canvas);">
  <summary style="padding: 12px 16px; background: var(--t-panel); cursor: pointer; font-weight: 600; user-select: none; color: var(--t-fg-1);">▶ Spoilers & deep dives, collapsed by default</summary>
  <div style="padding: 14px 18px;">

Native `<details>` elements work fully, and most modern markdown editors render them too, which makes them the most portable of the rich blocks here. Useful for proofs, optional appendices, raw data tables, or any content that interrupts the reading rhythm when always-visible. You can put **any markdown** in here: code blocks, maths, even nested details.

  </div>
</details>

<figure style="margin: 1.4em 0; padding: 22px; background: var(--t-panel); border: 1px solid var(--t-hairline); border-radius: 12px; text-align: center; display: flex; flex-direction: column; align-items: center; gap: 12px;">
  <svg width="60" height="60" viewBox="0 0 24 24" fill="none" stroke="var(--t-accent)" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" xmlns="http://www.w3.org/2000/svg">
    <path d="M12 2L2 7l10 5 10-5-10-5z"/><path d="M2 17l10 5 10-5"/><path d="M2 12l10 5 10-5"/>
  </svg>
  <figcaption style="color: var(--t-fg-3); font-size: 0.88em;">Inline SVG using <code>stroke="var(--t-accent)"</code>. Vector art that follows your theme.</figcaption>
</figure>

Mix coloured spans into prose to highlight terms: an <span style="color: var(--t-accent-strong); font-weight: 700;">important word</span>, a <span style="color: var(--t-link);">linked concept</span>, or a <span style="background: var(--t-mark-bg); padding: 1px 5px; border-radius: 3px;">passage to remember</span>.

## Tabs, sessions, and other quiet niceties

<div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 12px; margin: 16px 0 28px;">
  <div style="padding: 14px 16px; background: var(--t-canvas); border: 1px solid var(--t-hairline); border-radius: 10px;">
    <div style="font-weight: 700; color: var(--t-fg-1); margin-bottom: 4px;">Multiple tabs</div>
    <div style="font-size: 0.9em; color: var(--t-fg-2); line-height: 1.5;">Open as many files as you like; <kbd>Ctrl</kbd>+<kbd>Tab</kbd> cycles, <kbd>Ctrl</kbd>+<kbd>W</kbd> closes. Open tabs are restored on relaunch.</div>
  </div>
  <div style="padding: 14px 16px; background: var(--t-canvas); border: 1px solid var(--t-hairline); border-radius: 10px;">
    <div style="font-weight: 700; color: var(--t-fg-1); margin-bottom: 4px;">Folder browser</div>
    <div style="font-size: 0.9em; color: var(--t-fg-2); line-height: 1.5;"><kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>O</kbd> opens a project; the sidebar nests directories and remembers itself.</div>
  </div>
  <div style="padding: 14px 16px; background: var(--t-canvas); border: 1px solid var(--t-hairline); border-radius: 10px;">
    <div style="font-weight: 700; color: var(--t-fg-1); margin-bottom: 4px;">Autosave + snapshots</div>
    <div style="font-size: 0.9em; color: var(--t-fg-2); line-height: 1.5;">Saves after a configurable idle delay, with up to 200 undo snapshots per file.</div>
  </div>
  <div style="padding: 14px 16px; background: var(--t-canvas); border: 1px solid var(--t-hairline); border-radius: 10px;">
    <div style="font-weight: 700; color: var(--t-fg-1); margin-bottom: 4px;">Paste images</div>
    <div style="font-size: 0.9em; color: var(--t-fg-2); line-height: 1.5;">Clipboard images save into an <code>assets/</code> folder beside the doc; markdown reference inserted for you.</div>
  </div>
  <div style="padding: 14px 16px; background: var(--t-canvas); border: 1px solid var(--t-hairline); border-radius: 10px;">
    <div style="font-weight: 700; color: var(--t-fg-1); margin-bottom: 4px;">External-change watch</div>
    <div style="font-size: 0.9em; color: var(--t-fg-2); line-height: 1.5;">If something else edits your file, simple-mark notices and offers a reload.</div>
  </div>
  <div style="padding: 14px 16px; background: var(--t-canvas); border: 1px solid var(--t-hairline); border-radius: 10px;">
    <div style="font-weight: 700; color: var(--t-fg-1); margin-bottom: 4px;">Find + replace</div>
    <div style="font-size: 0.9em; color: var(--t-fg-2); line-height: 1.5;"><kbd>Ctrl</kbd>+<kbd>F</kbd>, match counter, regex (<kbd>Alt</kbd>+<kbd>R</kbd>), highlights matches in the preview too.</div>
  </div>
</div>

<div style="font-size: 0.88em; color: var(--t-fg-3); margin: -10px 0 14px; font-style: italic;">All of the above is editor behaviour, not file content; it never travels with the markdown.</div>

## Custom commands

The command palette lets you add your own snippets and selection wrappers, fired by name. Five placeholders are interpolated at insert time:

| Placeholder | Expands to |
| :--- | :--- |
| `${date}` | Today's date (locale-formatted) |
| `${time}` | The current time |
| `${file.name}` | The active file's basename |
| `${file.path}` | The active file's full path |
| `${selection}` | Whatever text is selected when you fire the command |

A useful one to start with: a "wrap in details" command with prefix `<details><summary>${selection}</summary>\n\n` and suffix `\n\n</details>`. Select a heading, fire it, done.

<div style="font-size: 0.88em; color: var(--t-fg-3); margin: -2px 0 14px; font-style: italic;">Custom commands are part of <em>this</em> editor's config; they're authoring tools, not file content. The markdown they produce is, of course, perfectly portable.</div>

## What's new in this build

<div style="background: var(--t-accent-soft); border-left: 4px solid var(--t-accent); padding: 14px 18px; border-radius: 0 10px 10px 0; margin: 0 0 22px; color: var(--t-fg-1);">
  <strong style="color: var(--t-accent-strong);">Most of these don't need a setting — they just appear where you'd naturally look.</strong> The status bar, the right-click menus, the command palette, and the find panel all gained new surfaces. The list below is a tour, not a manual; if anything intrigues you, fire <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>P</kbd> and type the verb (<em>rename</em>, <em>citation</em>, <em>task</em>, …).
</div>

### Look in the status bar

The bottom strip is now load-bearing. Hover or click anything that looks like a chip — every grouped pill is interactive.

- **`Ln / Col`** updates as the caret moves; **`N sel`** appears when you have a selection so you can see selected-word counts at a glance.
- **Heading breadcrumb** (e.g. *Section › Subsection*) shows where the caret lives in the document outline.
- **`Saving…` / `Saved 4s ago` / `Save failed`** — the save-state pill. Click *Save failed* to reopen an actionable error dialog (Retry / Save As… / Reveal folder / Copy error).
- **`LF` / `CRLF`** — click to flip line endings. Adjacent **`UTF-8` / `UTF-8 (BOM)`** click to toggle the byte-order mark. Both are preserved through every save round-trip.
- **`☑ 3/7`** appears for documents with task lists. Click it to move every completed task into a `## Done` section at the end of the doc.
- **`@ N`** shows citation references (with `· M?` in yellow if any keys aren't in any indexed `.bib`).
- **Word count** is clickable — opens a stats modal with characters / paragraphs / sentences / headings / code blocks / reading time, plus a *writing-stats mode* that excludes frontmatter, code, and reference definitions.
- **Theme name** at the far right opens the palette already filtered to themes.
- **Lint chips** — coloured pills for errors / warnings / info; click to open the lint panel.

### Sharper editor typing

- **Lists & blockquotes auto-continue** on Enter and exit cleanly on an empty marker. Numbered lists increment. `- [ ]` tasks carry forward as new unchecked items.
- **Auto-pair** now covers `{}`, `"`, `'`, `~~`, `()`, `[]`, `` ` `` with smart suppression (no false-pair on contractions like `don't`, no underscore pair inside `snake_case`). Backspace deletes the pair.
- **Triple-backtick at line start** auto-expands to a fenced block with the caret on the body line.
- **Wrap toggles** — Bold / Italic / Code / Strike unwrap when run over already-wrapped text and trim surrounding whitespace.
- **`Ctrl+Enter` toggles the task** on the current line (or promotes a plain bullet to a task).
- **Smart paste**: URL over selected text becomes `[selected](url)`; Excel / Sheets cells become a markdown table; rich HTML (Word, browser) is converted to markdown; pasted images save next to the document.
- **Frontmatter autocomplete** — typing a key inside the `---` block suggests common keys (`title`, `tags`, `date`, `slug`, `author`, `draft`, …).
- **`@key` autocomplete** — when a folder is open, every `.bib` file inside is indexed; typing `@` in the editor suggests citation keys with `Author — Title · Year`.

### File tree, right-click

The sidebar tree now has a full context menu: **New file…**, **New folder…**, **Rename…** (offers to update markdown links and wikilinks that point at the renamed file), **Duplicate**, **Move to trash** (recoverable via the OS), **Reveal in file manager**, **Copy absolute / relative path**, **Copy markdown link**, **Copy wikilink**, **Collapse all folders**, **Refresh**.

Recent files in the sidebar dim when they no longer exist; palette commands <strong>Recent: Clear list</strong> and <strong>Recent: Remove missing files</strong> tidy the list.

### Tabs

Middle-click to close; right-click for **Pin / Close / Close others / Close to the right / Reopen closed tab** with running counts. A long tab strip scrolls horizontally with the vertical mouse wheel; the active tab is auto-scrolled into view. <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>T</kbd> brings back the last closed tab.

### Preview superpowers

- **Heading-anchor scroll sync** in split mode aligns by the nearest heading, not a flat ratio.
- **Code blocks** show a copy button on hover (in addition to the existing language label).
- **Heading anchors** appear on hover as a `#` to the left of every heading; clicking copies a link.
- **Task checkboxes** in preview flip the matching `[ ]` / `[x]` line in the source.
- **External links** (http(s), mailto) open in your OS browser; relative file paths in markdown open as new tabs.
- **Mermaid** rendering is per-diagram and resilient — one bad diagram doesn't blank the others, and the failing block shows the parser error with the source behind a `<details>` toggle.

### Outline + navigation

The outline has a **filter input**, **collapsible parent headings** (state remembered per file), and tracks the **active heading** as you scroll. <kbd>Alt</kbd>+<kbd>Left</kbd> / <kbd>Alt</kbd>+<kbd>Right</kbd> walk a jump history populated by outline clicks, wikilinks, and anchor links. **File: Reveal current in sidebar** expands every parent folder and scrolls the tree to the active file.

### Find panel

`Aa` and `ab|` toggles next to the regex button enable **case-sensitive** and **whole-word** matching; all three persist across sessions. Reopening the find panel prefills from the current selection. <kbd>Esc</kbd> closes the panel and returns focus to the editor.

### External-change handling

When something else changes a file on disk, simple-mark surfaces a four-way dialog: **Reload from disk** / **Keep editor version** / **Compare changes** (inline line-level diff) / **Save editor version as copy…**. <kbd>Esc</kbd> defaults to *Keep editor* — work is never silently overwritten.

### Resizable everything

The sidebar's right edge, the outline's left edge, and the split-pane divider are all drag-resizable; widths persist. The window's titlebar accepts **double-click to maximise** and **right-click for Minimize / Maximize / Close**.

### Linter

The lint panel now classifies issues by **severity** (error / warning / info, colour-coded) and covers more rules: duplicate headings, heading-level skips, missing image alt text, undefined reference links, trailing-spaces hard breaks, table header/separator column mismatches, frontmatter issues, unknown citation keys. Affected lines get a coloured dot in the gutter when line numbers are visible.

### Citations

Drop any `.bib` file into the open folder. The palette command **Citations: Refresh from .bib** re-indexes on demand (also fires automatically on folder refresh). Cited keys render as `[1]` or `(Author Year)` in the preview and a **References** section appears at the bottom — see *Citations and references* above for the full demo.

### Maths with cross-references

Display blocks (`$$ … $$`) now auto-number, and `\label{name}` + `\ref{name}` / `\eqref{name}` resolve to the running number. Opt out per-block with `\nonumber`. Toggle the whole feature from Settings → Math.

### Drag-to-reorder blocks

Hover over any top-level block in the preview — heading, paragraph, list, table, code block — and a drag handle appears on the left. Drop it between any two blocks (or at the very top / bottom) to rewrite the markdown source. Dragging a heading carries every block that lives under it. Drop zones light up as you hover; the source updates and saves immediately.

### Snapshots: timeline

Beside the existing named snapshots, the editor now takes quiet auto-snapshots every few minutes of dirty time (after you stop typing for ~10 s). Open **Snapshots: timeline** from the palette for a per-file history with relative timestamps, hover-diffs against the current buffer, and restore / name / delete actions. Settings → Snapshots controls cadence and cap.

### Custom shortcuts

Settings → Keyboard lists every command with its current chord. Click **Record**, press your new combo, done. Esc cancels, Backspace clears the override. Collisions are shown inline but don't block — you can deliberately shadow a default. Overrides persist in your settings JSON.

### Export: PDF, DOCX, ODT via Pandoc

Install [Pandoc](https://pandoc.org) and three palette commands light up: **Export: PDF (Pandoc)**, **Export: DOCX (Pandoc)**, **Export: ODT (Pandoc)**. Each prompts for a save path and shells out to Pandoc. Settings → Export shows whether Pandoc was detected. The previous `Ctrl+P` browser print path still works for quick PDFs without Pandoc.

### Custom export CSS

Under Settings → Export, supply either inline CSS or a path to a `.css` file. The stylesheet is injected into the export DOM ahead of HTML/print/PDF generation — your editor theme stays untouched. Wrap rules in `@media print { … }` if you only want them to apply when printing.

### Open from the command line

Launch `simple-mark path/to/file.md` from a terminal (or set simple-mark as `$EDITOR` / a file-manager handler) and it opens that file on startup. If simple-mark is already running, the path is forwarded into the existing window and that file opens in a new tab.

### Local peers over mDNS (sharing builds)

The optional sharing feature now announces and discovers peers on the local network via mDNS (service `_simplemark._tcp.local`). Open the share panel and the **Local peers** subsection lists everyone running simple-mark on the same LAN with their display name and short NodeId — click to pre-fill the connect form. No relay traversal needed for same-room sessions.

### Session continuity

Open tabs, the active tab, per-file cursor + selection + scroll, sidebar / outline widths, split-pane ratio, window size and position, and the find query all restore on relaunch. Drafts (unsaved untitled files) survive too, with a beforeunload flush so nothing is lost on a hard quit.

## Take it elsewhere

The file on disk is just plain text. Open it in Vim, push it to a wiki, render it with pandoc, or drop it in a GitHub README. All of that works without anything from simple-mark. The renderer's rich extras (inline HTML blocks, theme tokens, custom snippets) are this app's superpowers, but they aren't part of the markdown spec.

For a stripped-down copy that's friendlier to vanilla CommonMark readers, fire **Export: Save as portable markdown** from the command palette. It removes block-level HTML containers (the `<div>` cards, decorative SVGs, styled callouts) and strips inline `style=` attributes, while keeping the things most other editors handle:

- Headings, paragraphs, lists, blockquotes, footnotes
- GFM tables, task lists, autolinks, strikethrough
- Fenced code blocks (highlighting is the reader's job)
- Inline `<kbd>` chords
- `<details>` collapsibles
- Mermaid and KaTeX source (rendered where supported, shown as text where not)

The original file is left untouched; the export writes to a new path you pick.

## Keyboard cheat-sheet

<kbd>Ctrl</kbd> on Linux/Windows, <kbd>⌘</kbd> on macOS. Everything in this table is also discoverable, and re-bindable, from the command palette (<kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>P</kbd>).

| Shortcut | Action |
| :--- | :--- |
| <kbd>Ctrl</kbd>+<kbd>1</kbd> / <kbd>2</kbd> / <kbd>3</kbd> | View / Split / Edit |
| <kbd>Ctrl</kbd>+<kbd>O</kbd> | Open file |
| <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>O</kbd> | Open folder |
| <kbd>Ctrl</kbd>+<kbd>S</kbd> | Save |
| <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>S</kbd> | Save as |
| <kbd>Ctrl</kbd>+<kbd>N</kbd> | New file |
| <kbd>Ctrl</kbd>+<kbd>W</kbd> | Close tab |
| <kbd>Ctrl</kbd>+<kbd>Tab</kbd> / <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>Tab</kbd> | Next / previous tab |
| <kbd>Ctrl</kbd>+<kbd>Z</kbd> / <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>Z</kbd> | Undo / redo |
| <kbd>Ctrl</kbd>+<kbd>F</kbd> | Find / replace (regex via <kbd>Alt</kbd>+<kbd>R</kbd>) |
| <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>P</kbd> | Command palette |
| <kbd>Ctrl</kbd>+<kbd>P</kbd> | Print / Export to PDF |
| <kbd>Ctrl</kbd>+<kbd>B</kbd> | Toggle sidebar |
| <kbd>Ctrl</kbd>+<kbd>&#92;</kbd> | Toggle outline |
| <kbd>Ctrl</kbd>+<kbd>/</kbd> | Distraction-free mode |
| <kbd>Ctrl</kbd>+<kbd>,</kbd> | Settings drawer |
| <kbd>Ctrl</kbd>+<kbd>=</kbd> / <kbd>Ctrl</kbd>+<kbd>-</kbd> / <kbd>Ctrl</kbd>+<kbd>0</kbd> | Body size up / down / reset |

---

<div style="display: flex; align-items: center; gap: 14px; margin: 32px 0 8px; padding: 18px 22px; background: var(--t-panel); border: 1px solid var(--t-hairline); border-radius: 12px;">
  <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="var(--t-accent)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" xmlns="http://www.w3.org/2000/svg">
    <path d="M4 4h6l2 3h8v11a2 2 0 0 1-2 2H4z"/>
  </svg>
  <div style="flex: 1;">
    <div style="font-weight: 700; color: var(--t-fg-1); margin-bottom: 2px;">Now open something of your own.</div>
    <div style="font-size: 0.92em; color: var(--t-fg-2);">Press <kbd>Ctrl</kbd>+<kbd>O</kbd>, or drag a markdown file onto the window. This welcome doc will close on its own.</div>
  </div>
</div>
