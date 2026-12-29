# How Skitter compares

Checked on 23 December 2026, from each product's own docs and code. tldraw office, OpenCove, Miro's agents and Skitter's own numbers were checked on 27 December. These products change fast. If something here is out of date, open an issue.

## At a glance

| | Runs where | An agent writes | An agent reads | Told what you changed | Your work lives in |
|---|---|---|---|---|---|
| **Skitter** | Your computer | Short text for diagrams, HTML for frames, small edits | A map first, then one section at a time | Yes, by you and by other agents | Plain files in a folder |
| Google Stitch | Google's servers | A prompt, Stitch makes whole screens | HTML or a screenshot | Not found | Cloud |
| Figma | Figma's servers | JavaScript against the plugin API | Design context, outline, screenshot | Not found | Cloud |
| Pencil | Your computer | Batches of operations | Operations, screenshot | Not found | Local `.pen` files |
| Paper | App or hosted | HTML and style changes | JSX, tree summary, screenshot | Not found | Cloud |
| tldraw office | Your computer | JavaScript, run in the canvas | An open canvas, through the same code | A script can listen for it | `.tldraw` files |
| tldraw | tldraw.com, or a starter kit you build on | Operations | Clusters, then detail, screenshot | In the starter kit | Cloud, or yours |
| Excalidraw MCP | Hosted or local | Element JSON | Your edits | Added, removed and moved. Not text changes | The chat, or exports |
| Miro | Miro's servers | SVG | Search, then scoped SVG | Not found | Cloud |

"Not found" means their docs do not mention it. It is not proof that it does not exist.

## The closest one: tldraw office

It came out in July 2026 as tldraw offline. Like Skitter, it is a free desktop app with no account and no server, it keeps your work in files on your computer, and it works with the agents you already have.

**What it does better.** An agent can do anything the canvas can do, because it runs code in it. It can also leave a script in the file, so the drawing has behavior of its own. tldraw has been made and polished for years.

**What Skitter does differently.**

- Agents write short text and small edits, not code against an editor. They get no way to run code in the app: a frame's scripts stay sealed off in that frame. tldraw office says to open only files from people you trust, because a script in one can run when it opens.
- Files can change while a canvas is open, by git or another program, and Skitter takes the change on. tldraw office asks you to close the document first.
- Skitter is open source under the MIT license. tldraw office is not open source.

## A canvas full of terminals

[OpenCove](https://github.com/DeadWaveWave/opencove) and others like it put the agents themselves on a canvas: terminals, tasks and notes side by side. For running many coding agents at once and picking up where each one stopped, they are the better tool. It is free, open source and in alpha.

In one line: there the canvas shows the agents at work, in Skitter it shows what they made.

## Newer ones

Read about on 29 December 2026, not tried. They are not in the table above.

- [Whiteboard](https://github.com/devdotfast/whiteboard) is a free, MIT, desktop app where coding agents draw diagrams so you can review a change before reading its diff. It is about code. Skitter is for any subject.
- [OpenPaper](https://github.com/arshit09/OpenPaper) is an open source design canvas where agents write HTML over MCP.
- tldraw has an [MCP server](https://tldraw.dev/blog/building-with-the-tldraw-mcp) for any agent, with a tldraw account.
- [Excalidraw+](https://plus.excalidraw.com/ai) offers MCP and an API.

## Tokens

**Connecting.** An agent may load every tool's definition before it does anything.

| | Tools | Definitions |
|---|---|---|
| Skitter | 7 | 7,160 characters, and a 3,693 character guide |
| Google Stitch | 18 | 53,027 characters, or 404,635 with output schemas |

Some clients load tools only when needed, which shrinks this gap.

**Drawing.** The same five boxes and five arrows, with one-letter names:

| Format | Characters |
|---|---|
| Skitter, Eraser | 23 |
| Mermaid | 36 |
| Excalidraw shorthand JSON, coordinates included | 929 |

Text formats are about equal here. What differs is what comes out: in Skitter each box is a live object you can drag, restyle and link to a video or a slide, and the agent can change one of them later without resending the rest.

**Speed.** The same request to Claude Sonnet, a system diagram of 18 shapes and 20 arrows. The middle of three runs each, December 2026:

| | Until drawn | Tokens written |
|---|---|---|
| Skitter | 3.9 s | 611 |
| Excalidraw MCP | 25.9 s | 4,782 |

A small follow-up edit took about the same time in both, 8.3 s and 8.1 s. Three runs is a small sample.

**Reading.** A canvas with 295 items and 265 arrows reads as a 6,600 character map. The full list was 22,600. Asking about it took about 9,000 to 10,000 new tokens in our runs with Claude Sonnet 5.6. Adding a section with three cards took 10 seconds, 8,300 new tokens and 1,200 written. These are single runs, so expect them to vary.

Figma's docs show a read of 351,378 tokens failing against Claude Code's limit of 25,000. Miro warns that reading a whole board past a few hundred widgets gets expensive.

## Memory

- **What changed.** Every reply carries what you and other agents changed since this agent last looked, so it does not read everything again.
- **No silent overwrites.** If you edited something an agent has not seen, its edit is refused and it is told what you did.
- **Decisions.** Each project has a `notes.md` with lasting choices, such as "storage is always green". Agents read it first. You can see and edit it in the app. It is kept short on purpose, because studies find that long memory files raise cost without raising success.
- **One step back.** Everything an agent did in one turn can be undone at once.
- **Your yes, if you want it.** Changes to your own things can wait for you to keep or reject each one. tldraw's kit can do this too.

## Where others are better

- **Agents inside a team.** Miro's Sidekicks ask questions, show a plan and wait for a yes before they build, with what your team has in Jira, Slack or GitHub at hand. Miro announced this in May 2026. Skitter has Plan first, for one person, and knows only the canvas and the web.
- **Working together.** Figma, Miro, FigJam and tldraw have live teams. Skitter is one person and their agents on one computer.
- **Design tools.** Figma, Paper and Pencil have components, layout and precise type controls.
- **Whole app screens from one prompt.** This is what Stitch is made for.
- **Open on any device.** Hosted products work in any browser.

## Sources

- Stitch: [MCP setup](https://stitch.google.com/docs/mcp/setup), tool list read from its public endpoint
- Figma: [tools](https://developers.figma.com/docs/figma-mcp-server/tools-and-prompts/), [client issues](https://developers.figma.com/docs/figma-mcp-server/mcp-clients-issues/), [limits](https://developers.figma.com/docs/figma-mcp-server/rate-limits-access/)
- Pencil: [AI integration](https://docs.pencil.dev/getting-started/ai-integration), [sharing](https://docs.pencil.dev/core-concepts/sharing)
- Paper: [MCP](https://paper.design/docs/mcp)
- tldraw office: [announcement, 16 July 2026](https://tldraw.dev/blog/tldraw-offline), [read me](https://github.com/tldraw/tldraw-office)
- OpenCove: [read me](https://github.com/DeadWaveWave/opencove)
- tldraw: [board tools](https://github.com/tldraw/tldraw/blob/main/apps/dotcom/sync-worker/src/routes/tla/boardTools.ts), [change tracking in the starter kit](https://github.com/tldraw/tldraw/blob/main/templates/agent/client/agent/managers/AgentUserActionTracker.ts)
- Excalidraw: [edit tracking](https://github.com/excalidraw/excalidraw-mcp/blob/main/src/edit-context.ts)
- Miro: [canvas tools](https://developers.miro.com/changelog/canvas-tools-replace-layout-tools), [Sidekicks, May 2026](https://miro.com/blog/whats-new-may-2026/)
- Memory files: [arXiv 2602.11988](https://arxiv.org/abs/2602.11988)
- Claude Code: [MCP limits](https://code.claude.com/docs/en/mcp)
