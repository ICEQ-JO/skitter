# Glossary

One word for each thing, in the code, the app, the docs and issues. If the right word is missing, add it here.

**Canvas**: one endless page of items and arrows. Written `project/canvas`, such as `biology/photosynthesis`. In code, `Board` is a canvas that is open. Not "file", "document" or "whiteboard".

**Version**: a copy of a canvas to try something else in, with its own chat. A tab above the canvas. Written `project/canvas~2` in code. Not "fork" or "branch" in anything people read.

**Way**: one of two or three drawings made side by side for the same message, to keep one of.

**Plan**: numbered cards that stand for parts not made yet. **Go** makes them, one after the other.

**Project**: a folder of canvases that share a look and a memory. Not "workspace".

**Book**: a project seen as canvases in an order. Each of them is a **chapter**. Not "playlist" or "collection".

**Sent canvas**: one HTML file with a canvas or a book in it, and what is needed to look at it. The button is called **Share**. Not "export".

**Item**: anything placed on a canvas: a shape, note, frame, video, PDF. It has an id, a type, a place and a size. Not "node", "element" or "block".

**Table**: rows and columns you type in, on the canvas. Each column has a kind: text, number, checkbox, date or choice. Arrows from it carry what is in it. Not "database", "grid" or "spreadsheet".

**Note**: an item of words on a colored square. It is written in Markdown. Opened large it is the note's **page**. Not "sticky" or "document".

**Today's note**: the note of one day, on the project's `daily-notes` canvas. Not "journal".

**Tag**: a `#word` written in a note. Not a fact, and not the name shown above an item (`.tag` in code).

**Shape**: a native drawn item, such as a box, diamond or cylinder. Diagrams are made of shapes.

**Arrow**: a line that ties two items together, or an item and a point. Not "edge" or "connector".

**Value**: a named number, word or choice that a frame sends along its arrows, such as `light` 70. Not "variable" or "state".

**Fact**: a small named thing a card knows, such as `status: todo`. Shown under its text. Not "property", "field" or "tag".

**Column**: a section that stands for one fact. A card dropped in it takes the fact.

**Suggestion**: a change by an agent to something that was there already, until a person keeps or rejects it. Not the list that opens when you type `[[`.

**Inside**: a canvas that a box, note or section holds, made with **Open inside**. An ordinary canvas. In code, the `inner` field of an item. Going in by zooming is a **dive**, only in code.

**Window**: a link card that shows the section it leads to, live. Only in code and docs, people read "Show live".

**Question**: a mark the other way around. An agent pins it to one thing and waits for your answer.

**Worker**: a box with a job, which an agent does when a person presses Run. It works from what its arrows bring, and what it made hangs on it. Not "node", "step" or "automation".

**Section**: a named area. What is inside moves with it, and it is one stop when you present, unless the canvas has slides.

**Talk**: what is shown when you present, made of **stops**: a slide, a section, a diagram or a frame. Not "slideshow" or "deck", which is only in code. A stop can build up in **steps**, each with the next key.

**Part**: a piece of a canvas people can jump to. Big headings and sections become parts by themselves.

**Play**: screens joined by arrows, clicked through like a real app. A **screen** is a frame, a picture or a section of boxes. Not "prototype mode" or "demo mode".

**Knobs**: sliders for one screen: spacing, corners, text size and colors, and whether it is shown as a sketch, a wireframe or finished. Its code does not change. In code, `tune`.

**Stress wall**: a section that shows one screen as a phone, dark, empty, right to left and more. Its copies follow the screen. In code, `stress`.

**Frame**: an item made of HTML, CSS and JavaScript, run in a sandbox. For what shapes cannot do. Not "iframe" or "widget" in anything people read.

**Embed**: a page from another site shown on the canvas, such as a YouTube video.

**Cursor**: the pointer with a name that shows where an agent is working. Only agents have one. **Follow** one and the view moves with it.

**Mark**: a request pinned to something, for an agent to do and then clear. Not "comment" or "annotation".

**Link**: `[[Name]]` in text, leading to an item, section or canvas. A web address is a "web link".

**Link map**: the picture of how canvases link to each other. Not "graph".

**Memory**: what agents remember about a project, kept in `notes.md`.

**Look**: a project's colors and fonts, kept in `design.css`. In the app it is called Look. Not "theme", which is only light or dark.

**Agent**: an AI that works on the canvas, in the chat or over MCP. Not "bot" or "assistant".

**Brain**: only in code. The program that answers in the chat: Claude Code, Codex or OpenCode. People see "agent".

**Repo map**: a canvas an agent draws of a person's code, with cards that lead to the files.

**Map**: two things. The short text an agent gets from `read`, and the small picture of the canvas in the corner or at the side. Say which one.

**News**: only in code. What changed since an agent last looked.
