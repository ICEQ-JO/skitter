# 14. Suggestions are on the canvas already

**Decided.** With **Ask before changing my things** on, an agent in the chat changes the canvas as always. Skitter keeps how each thing was that it changed, moved or deleted. **Keep** forgets that. **Reject** puts the thing back. New things need no yes.

**Why.** The other way is to hold the changes back until someone says yes. Then the agent sees one canvas and you see another, and its next step builds on something that is not there. That is what went wrong with the first forks, see [decision 12](0012-versions-are-copies.md).

**When you change the same thing.** Your change also happens to how it was. So rejecting takes back only what the agent did. Where both of you changed the same words or color, yours count and nothing is left to decide. When you delete the thing, it is gone.

**What it costs us.** What waits for a yes is already in `canvas.json`, so a sent file and other agents have the new version. How things were is in `.local.json`, which does not go into git. The look of the project is not a thing on the canvas, so it changes right away.
