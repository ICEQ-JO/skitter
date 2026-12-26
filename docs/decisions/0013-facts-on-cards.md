# 13. Facts live on the cards

**Decided.** A shape or note can hold **facts**, small named words such as `status: todo`. Columns are ordinary sections that remember which fact they stand for. There is no table, no database and no separate board view.

**Why.** Plans on a canvas are often 20 to 60 cards. With the status only in the text, nobody could sort them, and an agent had to write a color or a place for each one: about 3,500 characters for 64 cards. Now that is one line. A board as its own kind of thing would have meant cards you cannot link, draw on or drag out.

**How it is kept.** Facts are in `canvas.json` beside the text. After every change, `settle` in `src/facts.ts` makes cards and columns agree again: a card that was moved takes the fact of its column, and a card whose fact changed goes to the right column. It only touches canvases that have columns. Text is never turned into facts by itself, only braces in diagram text.

**What it costs us.** Columns decide where their cards stand, so you cannot place a card freely inside one. About 700 characters more in what agents read before they start, most of it about `edit`.
