# Fund Overlap: design notes

**Subject.** A UK fund checker. It starts with five index trackers, lets you add up to five more funds, stocks or ETFs, and shows what they own, how they move together and whether active managers beat a low cost tracker after fees.
**Audience.** UK investors learning how funds work, and people in asset management reading the project.
**Primary job.** Make overlap, correlation and fee results easy to see and to check.

## Colour: navy

| Name | Hex | Use |
|---|---|---|
| Page | `#071445` | Page background |
| Card | `#0A1748` | Cards and panels |
| Well | `#0D1C55` | Tables, notes and inputs inside cards |
| Rule | `#1D3378` | Outlines and dividers, kept faint |
| Text | `#F8FAFC` | Main text. Secondary text is `#A3B4DE` |
| Link blue | `#6EA8FF` | Links, selected states and chart lines |
| Button green | `#22C55E` | Main buttons, with dark navy text |
| Rise / Fall | `#3ECF8E` / `#F87171` | Gains and losses only |

## Type

- **IBM Plex Sans** throughout, with tabular figures for numbers in tables.
- Headings are semibold. Body text has a line height of about 1.5 and runs at most about 70 characters.
- No capitals for labels, no glow or text shadow, and no single word highlighted inside a headline.

## Layout

- Left aligned throughout, including the hero.
- The hero sits over faint lines drawn from market price movements. Backgrounds stay to lines: a globe, drifting circles, glow and gradients were tried and removed.
- Learn and About the data read as documents: the section name in a narrow column on the left, the content on the right.
- Every card has the same padding, and the gaps between cards are equal. Tables and charts use the full width of their card.

## Principles

1. **Statistics, not opinions.** Results state the gap, the period and the t statistic. Words such as buy, sell or recommend appear only in the legal notice and in plain descriptions of how funds are bought.
2. **Motion only answers an action**, plus the hero lines on load. No staggered entrances or card hover lifts.
3. **Structure carries information.** Numbers only where there is a real sequence (Learn chapters, worked steps), outlines only where they separate things.
4. **The legal notice is part of the page**, in the same width as the content and readable, not small print.
