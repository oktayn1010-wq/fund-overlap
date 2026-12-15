# Fund Overlap: design plan

**Subject.** A UK fund checker. You pick six popular funds and it shows what they own, how they move together and whether the active managers earned their fees.
**Audience.** A UK retail investor, and an asset management recruiter reading the project as a CV piece.
**Primary job.** Make overlap, correlation and fee verdicts easy to see and to trust.

## Colour: "Threadneedle" (night navy and gilt)

| Name | Hex | Use |
|---|---|---|
| Night | `#0C1A2E` | Page background. A real navy, not tinted black |
| Slate | `#13243D` | Cards and panels |
| Deep | `#0F1F35` | Wells inside cards: tables, notes, inputs |
| Rule | `#2A4166` | Every outline and divider |
| Paper | `#EEF1F5` | Main text. Fog `#9AA9BF` for secondary text |
| Gilt | `#C9A227` | Primary actions only, and the hero's time cursor. Named for UK gilts and the City's brass plates |
| Ledger blue | `#7FA6EC` | Links, selected states, data |
| Rise / Fall | `#3DBE8B` / `#E8695C` | Gains and losses only, never decoration |

Green no longer doubles as the button colour, so green always means a gain.

## Type

- **IBM Plex Sans**, with tabular figures, for body text, tables and labels.
- **IBM Plex Sans Condensed**, semibold, for headlines, page titles and large figures. Its narrow width suits fund tickers and price tables, and it's clearly distinct from the body face without adding a second family.
- **Scale:** 14 / 16 / 18 / 22 / 28 / 40 / 56. Body line height is 1.55, and body text runs at most about 70 characters.
- **Not used:** capitals for labels, monospace data labels, or one word highlighted inside a headline.

## Layout

- **Alignment:** left aligned throughout, including the hero. A centred hero is the template default.
- **Hero:** the headline, search and buttons sit on the left, over the funds' real 10-year price lines.

  ```
  | See what your funds really hold          |
  | one line on what the site does           |
  | [search ..............] [Search]         |
  | [See the findings] [New to investing?]   |
  |~~~ six real fund lines, drawn in once ~~~|
  | 2016        2019        2022        2026 |
  ```

- **Reading pages (Learn, About):** a document layout. The section name sits in a narrow left column and the content in a reading column on the right, so these pages read as a document, not a stack of cards.
- **Radius shows hierarchy:** page 16, card 12, well 8, control 8, chip fully round.
- **One spacing rule for cards:** every card has 24px padding (20px on phones), and gaps between cards are 24px.

## Principles

1. **One bold thing:** the hero chart of the six funds' real prices. Everything else stays quiet.
2. **Motion only answers an action, plus one moment on load,** when the hero lines draw in. No staggered section entrances and no card hover lifts.
3. **Structure carries information:** numbers only where there's a real sequence (chapters, worked steps), and outlines only where they separate things.
4. **The legal notice is part of the page,** in the same width and grid as the content, and readable, not small print.

## Review against defaults (what changed and why)

- Navy with an acid-green button was close to the "dark page with one bright accent" default, so the action colour moved to gilt and green went back to meaning gains.
- The centred hero with an eyebrow pill, one bold phrase and an underline is the template look, so it's now left aligned, with one headline treatment and no eyebrow.
- Learn and About were identical stacked cards, so they now use the document layout.
- Middle-dot meta strings and arrows after button text were removed.

## Notes from earlier passes

- **Rejected:** a globe, drifting circles, glow and gradients. Keep backgrounds to lines.
- **The user liked:** green main buttons (now gilt, and reversible), the navy theme, and Plex.
