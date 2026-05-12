// Default welcome document shown when no file is open.
const WELCOME_DOC = `# Welcome to simple-mark

A focused markdown reader and editor. Open a file with **Ctrl+O**, switch view/split/edit with **Ctrl+1/2/3**, and theme everything from the settings panel.

## Markdown essentials

**bold**, *italic*, ~~strikethrough~~, \`inline code\`, [links](#), ==highlight==.

> Blockquotes pick up your accent colour on the left border.

- Task lists: checkboxes work
- [x] First item done
- [ ] Second item pending

| Feature | Status | Notes |
| ------- | ------ | ----- |
| Markdown rendering | ✓ | Full CommonMark + GFM |
| Syntax highlighting | ✓ | 189 languages via highlight.js |
| Mermaid diagrams | ✓ | Adapts to dark/light theme |
| KaTeX math | ✓ | Inline \`$…$\` and block \`$$…$$\` |
| HTML pass-through | ✓ | Full CSS custom-property support |

---

## Code

\`\`\`rust
fn reading_time(text: &str) -> u32 {
    let words = text.split_whitespace().count();
    (words as u32 + 219) / 220
}
\`\`\`

\`\`\`typescript
const debounce = <T extends unknown[]>(fn: (...args: T) => void, ms: number) => {
  let timer: ReturnType<typeof setTimeout>;
  return (...args: T) => { clearTimeout(timer); timer = setTimeout(() => fn(...args), ms); };
};
\`\`\`

---

## Mermaid diagrams

\`\`\`mermaid
graph LR
  A[Open file] --> B{Mode?}
  B -->|View| C[Reader]
  B -->|Edit| D[Editor with highlighting]
  B -->|Split| E[Side-by-side]
  C --> F[Outline sidebar]
  D --> F
\`\`\`

---

## KaTeX math

Inline: $E = mc^2$ and $\\hat{y} = \\sigma(Wx + b)$

$$
\\int_{-\\infty}^{\\infty} e^{-x^2}\\, dx = \\sqrt{\\pi}
$$

---

## HTML capabilities

Because markdown passes through raw HTML, you can author rich layouts using the app's own CSS custom properties — so they adapt automatically to every theme and accent.

<div style="background: var(--t-accent-soft); border-left: 4px solid var(--t-accent); padding: 12px 16px; border-radius: 0 8px 8px 0; margin: 1.2em 0; font-size: 0.97em;">
  <strong style="color: var(--t-accent-strong);">💡 Tip:</strong> All <code>--t-*</code> CSS variables from the active theme are available inside inline HTML. Styled boxes like this one stay on-brand no matter which theme or accent you pick.
</div>

<div style="background: var(--t-pre-bg); border: 1px solid var(--t-hairline); border-radius: 10px; padding: 14px 18px; margin: 1.2em 0; font-size: 0.97em;">
  <strong>📦 Note box</strong> — use <code>var(--t-pre-bg)</code> for a neutral, code-block-toned container. Works in every theme.
</div>

<details style="margin: 1.2em 0; border: 1px solid var(--t-hairline); border-radius: 8px; overflow: hidden;">
  <summary style="padding: 10px 14px; background: var(--t-panel); cursor: pointer; font-weight: 600; user-select: none;">
    ▶ Collapsible section — click to expand
  </summary>
  <div style="padding: 12px 14px;">

This content is hidden until expanded. Great for optional detail, spoilers, or deep dives that would otherwise interrupt the reading flow.

You can put any markdown content in here too.

  </div>
</details>

Colour accents in prose: <span style="color: var(--t-accent); font-weight: 700;">accent</span>, <span style="color: var(--t-link);">link colour</span>, <span style="background: var(--t-mark-bg); padding: 0 3px; border-radius: 2px;">highlighted span</span>, and a keyboard chord <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>P</kbd>.

<figure style="margin: 1.4em 0; padding: 20px; background: var(--t-panel); border: 1px solid var(--t-hairline); border-radius: 10px; text-align: center; display: flex; flex-direction: column; align-items: center; gap: 10px;">
  <svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="var(--t-accent)" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" xmlns="http://www.w3.org/2000/svg">
    <path d="M12 2L2 7l10 5 10-5-10-5z"/><path d="M2 17l10 5 10-5"/><path d="M2 12l10 5 10-5"/>
  </svg>
  <figcaption style="color: var(--t-fg-3); font-size: 0.88em;">SVG inline — uses <code>var(--t-accent)</code> for stroke colour</figcaption>
</figure>

<div style="display: flex; gap: 10px; flex-wrap: wrap; margin: 1.2em 0;">
  <div style="flex: 1; min-width: 160px; padding: 14px; background: var(--t-canvas); border: 1px solid var(--t-hairline); border-radius: 8px;">
    <div style="font-weight: 700; margin-bottom: 4px; color: var(--t-fg-1);">Card A</div>
    <div style="font-size: 0.9em; color: var(--t-fg-2);">Multi-column card layouts using flexbox — adapts to any viewport width.</div>
  </div>
  <div style="flex: 1; min-width: 160px; padding: 14px; background: var(--t-canvas); border: 1px solid var(--t-hairline); border-radius: 8px;">
    <div style="font-weight: 700; margin-bottom: 4px; color: var(--t-fg-1);">Card B</div>
    <div style="font-size: 0.9em; color: var(--t-fg-2);">Everything is styled with CSS custom properties so themes always apply correctly.</div>
  </div>
  <div style="flex: 1; min-width: 160px; padding: 14px; background: var(--t-accent-soft); border: 1px solid var(--t-accent); border-radius: 8px;">
    <div style="font-weight: 700; margin-bottom: 4px; color: var(--t-accent-strong);">Card C (accent)</div>
    <div style="font-size: 0.9em; color: var(--t-fg-2);">Use <code>--t-accent-soft</code> and <code>--t-accent</code> borders for emphasis.</div>
  </div>
</div>

---

## Keyboard shortcuts

| Shortcut | Action |
| --- | --- |
| Ctrl + 1 / 2 / 3 | View / Split / Edit |
| Ctrl + B | Toggle sidebar |
| Ctrl + \\\\ | Toggle outline |
| Ctrl + F | Find (supports regex with the .\* button) |
| Ctrl + O | Open file |
| Ctrl + Shift + O | Open folder |
| Ctrl + S | Save |
| Ctrl + Shift + S | Save as |
| Ctrl + N | New file |
| Ctrl + W | Close tab |
| Ctrl + , | Settings panel |
| Ctrl + P | Command palette |
| Ctrl + + / - / 0 | Body size up / down / reset |

## Custom commands

Open **Settings → Custom commands** to add your own snippets and selection wrappers. Placeholders: \`\${date}\`, \`\${time}\`, \`\${file.name}\`, \`\${file.path}\`, \`\${selection}\`.
`;
