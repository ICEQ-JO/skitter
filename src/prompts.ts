// Ready-made asks, shown as slash commands by Claude Code and others. They cost nothing until someone picks one.
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'
import { mapAsk, updateAsk } from './repomap.ts'

// One argument each, so all that is typed after the command goes into it.
const PROMPTS = [
  { name: 'explain', title: 'Explain on a canvas', description: 'Explain a topic with a diagram', arg: 'topic', about: 'What to explain', text: (v: string) => `Explain ${v} on a Skitter canvas. Use a new canvas with a fitting name, unless one is named. One flow that ties it together, then only what helps. Reply with the link and one sentence.` },
  { name: 'plan', title: 'Plan on a canvas', description: 'Turn a goal into task cards', arg: 'what', about: 'What to plan', text: (v: string) => `Plan this on a Skitter canvas: ${v}. Make task cards in sections by stage, each with a status fact, and arrows where one waits for another. Do not invent owners or dates. Then ask me what to change.` },
  { name: 'review', title: 'Review a canvas', description: 'Pin questions and marks on what needs work', arg: 'canvas', about: 'project/canvas', text: (v: string) => `Review the Skitter canvas "${v}". Read it, then pin at most 3 questions with edit(ask) on things that are unclear, missing or contradict each other. Change nothing else. Then list what you found in a few short lines.` },
  { name: 'notes', title: 'Organise notes', description: 'Turn loose notes into something organised', arg: 'canvas', about: 'project/canvas with the notes', text: (v: string) => `Organise the notes on the Skitter canvas "${v}". Read them, then draw the same content beside them as cards in named sections, with arrows where one leads to another. Keep my words and facts, invent nothing, and leave the notes as they are.` },
  { name: 'map', title: 'Map a repo', description: 'Draw your code as a map you can zoom into', arg: 'repo', about: 'folder or name. Left out: this one', optional: true, text: (v: string) => mapAsk(v || undefined) },
  { name: 'update-map', title: 'Update a repo map', description: 'Mark what is new, changed or gone', arg: 'canvas', about: 'project/canvas of the map', optional: true, text: (v: string) => updateAsk(v || undefined) },
]

export function prompts(server: McpServer) {
  for (const p of PROMPTS) server.registerPrompt(p.name, { title: p.title, description: p.description, argsSchema: { [p.arg]: (p.optional ? z.string().optional() : z.string()).describe(p.about) } }, (args: Record<string, string | undefined>) => ({ messages: [{ role: 'user', content: { type: 'text', text: p.text(args[p.arg] ?? '') } }] }))
}
