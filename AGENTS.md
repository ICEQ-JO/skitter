# For agents working on Skitter's code

To *use* Skitter from your agent, read [connect.md](connect.md) instead.

Skitter is an infinite canvas shared by people and AI agents. A local Node server keeps canvases as plain files, a React page shows them, an MCP server lets agents work on them, and Electron wraps it all as a desktop app.

Before you start, read [docs/agents/working.md](docs/agents/working.md). Use the words in [GLOSSARY.md](GLOSSARY.md).

## Commands

| | |
|---|---|
| `npm install`, `npm start` | Build and open at localhost:4747. `SKITTER_PORT` and `SKITTER_DIR` pick another port and folder |
| `npm run serve` and `npm run dev` | The server and a live page, for work on the look |
| `npm run check`, `npm test` | Types and tests. Run both before you finish |
| `npm run test:web` | After a build: uses the canvas in a real browser like a person would, on a throwaway copy |
| `npm run speed` | After a build: checks that moving around a full canvas is still smooth |
| `node scripts/look.mjs` | After a build: opens a throwaway copy and saves pictures in light, dark and phone size |
| `npm run site` | The landing page |
| `cd desktop && npm install && npm run dist` | The desktop app for your system. `node smoke.mjs <app>` uses it like a person would |

## Where things are

| | |
|---|---|
| `src/server.ts` | HTTP and live updates |
| `src/store.ts` | Canvases, history, search |
| `src/agent.ts`, `src/mcp.ts`, `src/guide.ts` | What agents can do, their tools, and what they are told |
| `src/find.ts`, `src/into.ts`, `src/prompts.ts` | Finding canvases and words, new cards in a section that is there, ready-made asks |
| `src/repomap.ts`, `web/repomap.tsx` | The asks that map a repo and keep the map up to date |
| `src/chat.ts`, `src/talk*.ts`, `src/brains.ts` | The chat, keeping an agent open, and finding Claude Code, Codex and OpenCode |
| `src/table.ts`, `web/table.tsx` | Tables: what they hold, what they send, and typing in them |
| `src/facts.ts`, `src/mermaid.ts` | Facts on cards and their columns, Mermaid in and out |
| `src/crop.ts`, `src/picture.ts` | A part of the canvas as a picture for people |
| `src/plan.ts` | Plan first: cards that stand for parts not made yet, and what the agent is told about them |
| `src/job.ts`, `src/work.ts`, `web/workers.tsx` | Workers: what they work from, running them, and their buttons |
| `src/suggest.ts`, `web/suggested.tsx` | Changes of an agent that wait for a yes |
| `src/window.ts`, `web/window.tsx` | A section of one canvas, live on another |
| `src/dive.ts`, `src/inside.ts`, `web/dive.tsx` | A canvas inside a box, and zooming in and out of it |
| `src/stress.ts` | The stress wall: one screen in every shape |
| `src/tune.ts`, `web/tune.tsx` | Knobs: a screen tuned by hand, or shown as a sketch or wireframe |
| `src/play.ts`, `web/play.tsx` | Play: screens joined by arrows, clicked through |
| `src/real.ts`, `src/make.ts`, `src/freehand.ts` | Make it real: what a sketch is, the message the agent gets, and drawings with lines and curves |
| `web/ask-here.tsx` | Asking at the selection, and the answer beside it |
| `web/asks.tsx` | Questions of agents, on the canvas and in the chat |
| `src/crew.ts`, `web/crew.tsx` | Which agents are here |
| `src/cursors.ts`, `web/cursors.tsx`, `web/reach.ts` | Where agents are working, their cursors, and how those move |
| `src/versions.ts` | Copies of a canvas to try something else in |
| `src/beats.ts` | Step by step: in which pieces a stop is shown, and in which order |
| `src/diagram.ts`, `src/areas.ts`, `src/deck.ts`, `src/wiki.ts` | Text to diagram, parts of a canvas, what presenting shows, `[[links]]` |
| `src/notes.ts`, `src/notes-store.ts` | What a note's Markdown means, typing keys, putting two writers together, today's note, tags |
| `web/note-md.tsx`, `web/note-page.tsx` | How a note is drawn, and its page |
| `src/send.ts`, `src/obsidian.ts` | A canvas as one file and back, and canvases from Obsidian |
| `src/captions.ts` | What is said in a video, from Vimeo or a subtitle file |
| `src/frame.js`, `src/links.ts`, `src/files.ts`, `src/shot.ts` | Inside frames, web links, documents, screenshots |
| `web/board.tsx`, `web/home.tsx`, `web/chat/` | The canvas, the home page and the chat |
| `web/pointer.ts` | The tools you draw and drag with. `src/rough.ts` sees what a rough stroke was meant to be |
| `web/updates.ts` | What an open canvas hears from the server, and whether it is still there |
| `desktop/`, `site/`, `test/` | The app, the landing page, the tests |

## Rules

- **Never lose someone's work.** Canvases made by older versions must keep opening. Test on a copy in another folder, never on real canvases.
- **Keep the walls.** The server listens on 127.0.0.1 only. Frames stay sandboxed. Agents in the chat get no shell and no files. A change to any of these needs a maintainer's yes first.
- **Stay light.** What agents read costs their user tokens, so count the characters you add to tool descriptions and replies. Ask before adding a dependency.
- **Three systems.** It must work on Windows, Mac and Linux, in light and dark, and on a phone-sized window.
- **Plain words** in the app and the docs. Short sentences, no jargon.
- Branch from `staging` and open the pull request there. Add a line to `CHANGELOG.md` when people will notice the change.

## Read more when you need it

| | |
|---|---|
| [How it works](docs/architecture.md) | The road a change takes, files on disk, safety |
| [Decisions](docs/decisions/README.md) | Why things are the way they are. Do not undo one quietly |
| [Working on it](docs/agents/working.md) | Checks before you finish, and what has caught us |
| [Issues](docs/agents/issues.md) | Labels, sorting, pull requests |
| [Releasing](docs/agents/releasing.md) | Only when a maintainer asks |
