# Connect an agent to Skitter

This page is written for AI agents. If you are a person, give your agent this:

```
Set up Skitter for me and connect yourself to it. It is a free canvas we can both draw on.
1. Read https://github.com/ICEQ-JO/skitter/blob/main/connect.md
2. Follow it to add Skitter to your own MCP settings.
3. Tell me if I need to restart you. Then draw a small hello diagram on the canvas hello/first and give me its link.
```

## Steps for the agent

1. **Check Node.** `node --version` must be 22.18 or newer. If it is missing or older, ask the person before installing anything.
2. **Add it to your own settings** as a local (stdio) MCP server named `skitter`, for all projects. The command is `npx -y skitter-canvas mcp`, and there is nothing to install first. Find your row below. Keep every server that is already in the file.
3. **Reload.** Most agents only see a new server after a restart or in a new session. Tell the person if that is needed.
4. **Try it.** Call `diagram` with canvas `hello/first` and a few lines such as `you: You (person)`, `me: Your agent (round, blue)`, `you > me: hello`. Then give them the link: http://localhost:4747/#hello/first

You do not need to start the app. The MCP server starts it when it is not running. There is no account or key, and everything stays on this computer.

## Using it

- `list` with `find` searches what is written on every canvas. Use it instead of reading them one by one.
- A canvas is `project/canvas`. The name alone works when only one canvas has it.
- `read` with the id or the link of a Vimeo video gives what is said in it, with times. `film#42:10` starts there.
- The server has prompts for people: `explain`, `plan`, `review`, `notes`, `map` and `update-map`. Many agents show them as slash commands.

## Where each agent keeps it

On Windows, put `cmd /c` before `npx`.

| Agent | How |
|---|---|
| Claude Code | `claude mcp add --scope user skitter -- npx -y skitter-canvas mcp` |
| Codex | `codex mcp add skitter -- npx -y skitter-canvas mcp` |
| Gemini CLI | `gemini mcp add -s user skitter npx -y skitter-canvas mcp` |
| OpenCode 1 and 2 | `opencode mcp add skitter --global -- npx -y skitter-canvas mcp` |
| Cursor | the JSON below, in `~/.cursor/mcp.json` |
| Claude Desktop | the JSON below. Settings, Developer, Edit Config opens the file. Quit the app fully afterwards |
| VS Code | Run **MCP: Add Server** from the command palette, choose Command (stdio), and enter `npx -y skitter-canvas mcp` |
| Anything else | Add a local stdio server with that command. Most use the JSON below |

```json
{ "mcpServers": { "skitter": { "command": "npx", "args": ["-y", "skitter-canvas", "mcp"] } } }
```

## From a copy of the code

Clone the repo, run `npm install` and `npm run build` in it, and use `node /full/path/src/mcp.ts` as the command.

## If it does not work

- **`npx` not found:** apps opened from the desktop may not see it. Use the full path from `which npx` (`where npx` on Windows) as the command.
- **Port 4747 is taken:** set `SKITTER_PORT` to another number in the server's environment.
- **Tools do not show up:** start a new session, then check the agent's own list of MCP servers.
