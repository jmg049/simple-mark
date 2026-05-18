---
title: The Archaeology of Revision
author: Draft — reviewed by Alice Marsh & Tom Reyes
date: 2026-05-18
---

# The Archaeology of {~~Editing~>Revision~~}: How Writers Thought Before Track Changes

{>>@Alice: Strong opening angle — "archaeology" sets up the dig metaphor nicely. Keep it.<<}

Every manuscript carries the ghost of its earlier selves. {++Beneath the final paragraph lies the discarded lede; inside the clean sentence hides the clumsy first attempt. ++}Writers have always revised, but for most of history {--the evidence vanished--}{++revision left no trace++} — ink crossed out, pages burned, paste-overs dried brittle and fell away.

The modern writer takes tracked changes for granted. {==Click "Accept All" and the negotiation disappears, leaving only the victor.==} But that negotiation — between the writer's first instinct and their second thought, between author and editor — is often where the real meaning was hammered out. {>>@Tom: Worth citing the Woolf letters here — she kept every draft, almost obsessively. British Library has the facsimiles.<<}

## The Paper Trail

Before word processors, editorial markup was a craft in itself. Copy editors used a vocabulary of symbols: the caret (^) for insertions, the {~~dele mark~>delete mark~~} for cuts, the transpose sign for reordering words. {++Proof-readers' marks date back to the Venetian printers of the 1490s, when Aldus Manutius ran the first high-volume press and needed a shared language for corrections.++}

{--The system was crude.--} The system was {++beautifully++} efficient — once you learned it. A practised editor could mark a galley proof in minutes, the symbols dense as musical notation. {>>@Alice: "musical notation" is a stretch. Maybe "dense as shorthand"?<<} The author, receiving the marked-up pages, had to perform their own archaeology: interpreting each mark, deciding which suggestions to absorb and which to resist.

What was lost in that system was {==legibility for the uninitiated==}. A manuscript passed between author, editor, and typesetter looked, to anyone outside that circle, like a document under assault. {--It was impenetrable to outsiders.--}

## The Digital Turn

{++When Wang Laboratories introduced revision tracking in its word processors in the early 1980s, the intent was modest: let secretaries correct documents without retyping them from scratch.++} Nobody predicted that the feature would become the primary medium of intellectual negotiation between writers and editors, researchers and supervisors, lawyers and their clients.

The vocabulary shifted. {~~Dele marks~>Deletion tokens~~}. {~~Carets~>Insertion markers~~}. The symbols went from ink to pixels, but the underlying act — one person telling another *this should change, and here is what it should become* — remained the same.

{>>@Tom: This is the crux of the piece. The technology changed; the conversation didn't. Make sure the conclusion comes back to this.<<}

## What We Lose in "Accept All"

There is an argument — {--a small, perhaps sentimental argument,--}{++quiet but persistent,++} advanced by literary scholars and archivists — that the revision history of a document is itself a primary source. {==The deleted sentence tells you what the writer was afraid of. The accepted suggestion tells you who held the power in the room.==}

Digital tracked changes made revision history easier to preserve. {++Paradoxically, they also made it easier to discard. "Accept All" destroys the record in a single click, sanitising the document of its own becoming.++} The clean final version knows nothing of its origins.

CriticMarkup — the plain-text standard underlying this review mode — offers a small corrective. {++Because the tokens live in the source text itself, they survive every export, every format conversion, every migration to a new tool.++} The revision record travels with the document, not alongside it in a proprietary sidecar file that only one application can read.

{>>@Alice: Good place to end. The "sidecar file" line lands well. Maybe cut the last sentence of the previous paragraph — it's doing the same work twice.<<}

---

## Try It Yourself

This document contains all five CriticMarkup token types:

| Token | Syntax | Meaning |
|-------|--------|---------|
| Insertion | `{++text++}` | Added content, shown underlined green |
| Deletion | `{--text--}` | Removed content, shown struck red |
| Substitution | `{~~old~>new~~}` | Replacement, shown as del + ins pair |
| Comment | `{>>note<<}` | Reviewer note, hover to read |
| Highlight | `{==text==}` | Marked passage, amber background |

**To explore the review workflow:**

1. Press `Ctrl+5` (or click **Review** in the toolbar) to enter Review mode
2. Open the annotations panel with `Ctrl+Shift+A` — all changes are listed there
3. Hover any coloured passage in the preview to get per-change **✓ / ✗** buttons
4. Try **Accept all** or **Reject all** from the command palette (`Ctrl+Shift+P`)
5. Toggle between markup and clean view with `Ctrl+Shift+M`
6. Use the palette to **Export: Clean copy** or **Export: Review copy**
