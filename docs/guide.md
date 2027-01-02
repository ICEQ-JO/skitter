# Using Skitter

[Agents](#agents) · [Diagrams from text](#diagrams-from-text) · [Linking](#linking) · [What can go on a canvas](#what-can-go-on-a-canvas) · [Files](#files) · [Keys](#keys)

## Agents

### Chat inside the app

Pick who answers next to the message box: [Claude Code](https://claude.com/claude-code), [Codex](https://developers.openai.com/codex/cli) or [OpenCode](https://opencode.ai) (1 or 2), and any model it offers you. You can switch in the middle of a thread. This runs the program already on your computer, so install one and sign in to it once. Skitter never sees your account. In the chat, the agent can use the canvas and search the web, but it cannot run commands or read your files. Ask from the bar at the bottom. It stays one line, with at most one more above it for what needs you first. Press `/` or the button at its end and the same box moves to the side, with everything that was said. What you were writing goes along. `Esc` brings it back. On a phone the chat is a sheet you can pull down.

A reply starts with what the agent did: a small picture of it, to go there or to **Undo** it. Names in a reply take you to that place too. Press the steps and time under a reply to see each step, who answered, and the tokens it took. Long replies further up are cut, **Show all** opens them.

#### Asking about something on the canvas

Select one or more things, or an arrow, and press **Ask** in the toolbar or `/`. A field opens beside them. Write what you want and press `Enter`, or press one of the buttons, such as **Simplify**. `Shift+Enter` makes a new line.

- `Esc` closes the field. What is selected stays selected, and your words are still there when you open it again. A small dot on **Ask** says so.
- A line beside the things shows what the agent does, then the start of its answer. Press **Stop** to end it, **Undo** to take back what it drew, or **Read all** to open the thread in the chat.
- If the agent is busy, your message is next. Press **Change** to get it back.
- It goes to the thread that is open in the chat, so you can go on there at any time. The button with the panel takes your words along.

With nothing selected, `/` opens and closes the chat.

#### While it works

- `Enter` puts your next message in line. Open the chat beside the canvas to change it, remove it, or send it now.
- `Ctrl+Enter`, or **Say now**, steers: the agent reads it in the middle of its work and changes course. If it was already finishing, your message is simply next.
- **Stop** ends the turn. What was in line waits until you press Send.
- Paste, drop or add pictures. Any other file you drop on the chat goes on the canvas, and the agent is told about it.

#### Going another way

- **Try something else from here**, in the menu of the round arrow under a reply, opens a copy of the canvas, with a chat that remembers everything up to that point. **Edit** and **Try again** do the same, and start from the canvas as it was at that message. You can try again with another agent, also after an error. The original is never touched.
- The copies stand as tabs above the canvas. Click one to look, click its name again to rename it. **Use this one** puts it in the place of the original, and **Go back to the original** undoes that. The `×` deletes a copy.
- **Undo** beside what a reply made takes back that one reply, also an older one. What you and others did since stays. It works for the last eight replies that drew something, until Skitter restarts.
- **Plan first**, in the menu **One answer** under the message box, shows the parts of something big as numbered cards before anything is made. Rename, move, delete or add cards: their order on the canvas is the order they are made in. Press **Go**, above the cards or in the chat, and each finished part takes the place of its card. If you stop halfway, the other cards stay and **Go on** makes the rest.
- **Ask before changing my things** is a switch in the same menu. With it on, what the agent changes, moves or deletes is marked, with the old one faded. Press ✓ or ✕ on each, or **Keep all** and **Reject all** in the chat. Hold the eye to see how it was. You can go on working meanwhile: what you change yourself stays, also when you reject. New things appear right away, and so does a new look of the project. An agent that works from its own program does not ask.
- **2 ways** and **3 ways**, in the same menu, ask two or three agents at once. Their drawings stand side by side, each with a name that says how it differs. **Keep** the one you like, and bring the others back if you change your mind. Or ask for a mix. Three agents also use three times the tokens.

#### Showing it a picture

Paste a picture into the chat box, drop it there, or press the picture button. This works on the first page too. Up to six go with one message. Then say what it is for, or pick one of the buttons:

- **Use this style** takes its colors, type, shapes and mood, and gives the whole project that look. You can also start from **Look**, then **Take it from a picture**.
- **Rebuild it here** makes what the picture shows out of real things you can change.

A picture that is on the canvas already works too: select it and ask. Pictures you send are kept in the project's `assets` folder, and go to the agent you use.

### Seeing agents at work

An agent that works on the canvas has a cursor with its name: the one in the chat, each of the **3 ways**, and agents connected through MCP. It goes to what the agent reads, writes and changes, and an outline in its color marks what just changed. New things show up as it gets there, and things it moves come along with it. Its name is full in color while it changes something, and light while it only reads or thinks.

Press its name to follow it: the view moves along until you press `Esc` or move the canvas yourself. When it is out of sight, a small tag at the edge points to it. Press that to go there.

An agent from outside cannot say that it is done, so its cursor fades a little after its last request. To hide all cursors, open the canvas menu, **Settings**, **Hide agent cursors**. They are never in pictures, talks or sent files.

### Any agent through MCP

The easy way is to let the agent do it. Paste this into any agent that can run commands:

```
Set up Skitter for me and connect yourself to it. It is a free canvas we can both draw on.
1. Clone https://github.com/ICEQ-JO/skitter into my home folder. Run npm install, then npm run build in it.
2. Follow connect.md in that folder to add Skitter to your own MCP settings.
3. Tell me if I need to restart you. Then draw a small hello diagram on the canvas hello/first and give me its link.
```

[connect.md](../connect.md) has the exact step for Claude Code, Codex, Gemini CLI, OpenCode, Cursor, VS Code and Claude Desktop.

**Connect an agent** on the home page adds Skitter to Claude Code, Codex or OpenCode with one click, for all your projects. By hand, for Claude Code:

```sh
claude mcp add --scope user skitter -- node /path/to/skitter/src/mcp.ts
```

Other agents need the same command, `node /path/to/skitter/src/mcp.ts`. **Connect an agent** also has a message to paste to any other agent, with your own path filled in. The MCP server runs on your computer and starts the app if it is not running.

| Tool | Does |
|---|---|
| `list` | All canvases, or the places on any of them where some words are written |
| `read` | A short map of the canvas, or the full content of chosen sections and items, including text inside PDFs and Word files |
| `write` | Adds frames, links, files and notes |
| `diagram` | Draws a whole diagram of native, editable shapes from a few lines of text |
| `edit` | Small find and replace edits, arrows, layout, and the project's look |
| `see` | A screenshot, so the agent can check its work |
| `changes` | What you changed since it last looked. Can wait for you |

An agent can name a canvas without its project, such as `servers`, when only one canvas is called that.

Agents like Claude Code also show ready-made asks as slash commands: `explain` a topic, `plan` a goal, `review` a canvas and pin questions on it, organise `notes`, `map` a repo and `update-map` after the code has changed. In Claude Code they are `/mcp__skitter__explain` and so on. The chat in Skitter does not have them.

If you edit something the agent has not seen yet, its edit is refused and it is told what you changed.

### Memory

Agents keep lasting decisions in `notes.md`, one per project, and read it before they start. See and edit it from the canvas menu under **What agents remember**. Several agents can work on one canvas: each is told what you and the others changed since it last looked.

[How this compares with Figma, Stitch, tldraw, Excalidraw and others](compare.md), with token counts.

### Marks

Press `C`, then click anything or drag around an area, and write what should change. Inside a slide or page, a mark lands on the exact heading, button or picture. Make as many as you like and send them together from the chat, or send one straight away with `Ctrl+Enter`.

It also works the other way around. When a choice is really yours, an agent pins a question to the thing it is about. Click one of its choices, write your own answer, or press **You decide**. The same question stands in the chat, and at the top of the list of agents.

The agent gets each mark with what it is pinned to, makes the change and clears it. Marks follow what they are on when you move it. Agents connected through MCP see them too, in `read` and `changes`.

## Diagrams from text

The agent writes this, and Skitter lays it out. Every shape stays movable and editable.

```
direction right
app: App server (round, green, tint)
hit: In cache? (diamond, orange, dither)
db: Postgres (cylinder, blue)
group Your servers (gray): app, hit, db
app > hit
hit > db: no (dashed red)
```

The first line can name the kind. Each line under it is one step. `timeline down` stacks the moments. `mind Canvas` puts the center on the first line.

```
sequence
You (person) > App: asks
App > You: shows

timeline
Idea | Write it down
Share | Send one file

mind
Canvas
  Shapes
  Frames

er
Note | title, words
Tag | name
Note > Tag: has

gantt
Write
Review after Write

funnel
See it
Try it
Keep it

2x2
Value | Effort
Do now | Plan it
Let it go | Think again
```

Paste a Mermaid flowchart on the canvas and it becomes shapes and arrows too. To take one out, select shapes and choose **Copy as Mermaid** in their menu; colors and places are not kept.

## Cards that know their facts

A card can hold small facts, such as `status: todo` and `owner: Sam`. Select one card or many, or a section with cards in it, and press **Facts** in the bar above them. Agents write facts in braces: `Fix login | Fails on Safari {status: todo, owner: Sam}`.

From two cards on, you can:

- **Put them in columns** by any fact. Drag a card to another column and its fact changes. Change the fact and the card moves. Give a column a new name and its cards follow.
- **Color them** by any fact. The colors follow when a fact changes. A color you pick yourself stays.
- **Show only** the cards with one value, such as `owner: Sam`. The others fade until you press **Show all**. Only you see it, and nothing on the canvas changes. It is also in the search with Ctrl K.

Write a date as `due: 2027-01-31`. The card shows it short, like 31 Jan. When the day has gone by and the card is not done, it is marked.

One undo takes back a whole regroup. The sections the cards came from go when nothing is left in them, and each card keeps the name of its old one as a fact, so you can group by `section` to go back.

## Tables

Press **Add**, then **Table**. Or copy cells in Excel, Google Sheets or a web page and paste them on the canvas. A small `.csv` file that you drop becomes a table too. A big one, over 500 rows or 60 KB, stays a file.

- Click a cell and type. `Tab` goes on, `Enter` goes down and adds a row at the end, arrow keys move around, `Shift` + `Enter` starts a new line in the cell, `Esc` stops. Undo works for each edit.
- Paste several cells into a cell and they fill the table from there.
- While you are in a table, the arrow at the top of a column changes it: its kind, sorting, moving, adding, deleting, and a sum or count at the bottom. The dots beside a row do the same for rows.
- A column is text, number, checkbox, date or choice. Skitter guesses from what is in it, and you can change it.
- **Copy as** in the menu copies the table as table text, to paste in a spreadsheet, or as Markdown.
- Agents read and write a table as CSV.

**Chart** above a table makes a chart beside it, with an arrow between. It redraws while you type.

## A canvas that runs

Arrows between frames carry values. Ask for something you can try, such as "teach me photosynthesis", and the agent draws controls, a model and readouts, joined by arrows. Move a slider and everything after it follows.

- Sliders, boxes and answers work right away. Drag the frame by any other part.
- The value is written on the arrow, or how many values when there are several. Delete the arrow and the frame goes back to its own starting value. Draw it from somewhere else and it takes that value.
- An arrow from a single control can be labelled with another name. A CO₂ slider with an arrow labelled `light` drives `light`.
- `{rate}` in a note or shape shows the value called `rate`, if an arrow brings it.
- A table sends what is in it: `rows`, and each column as a list under its name. An empty `<sk-chart>` draws it by itself. A very big table sends the first rows that fit, and says so under itself.
- What you set or answer is saved, and agents can read it.

## Workers

A worker is a box with a job in plain words. Press **W**, or pick **Worker** under Add.

1. Write what it should do: "Pull out the 5 key ideas", "Turn this into a slide", "Find what is missing".
2. Point arrows at it, from notes, PDFs, pictures, sections, frames or other workers. With things selected, **W** draws the arrows for you. A worker knows only what its arrows bring, so you can see on the canvas what it works from. A word on an arrow says what that thing is for.
3. Press **Run**. What it makes appears beside it, or under it when the next worker stands there.

- Point one worker at another to make a chain. Run the last one, and the ones before it that are not up to date go first. So one press on the last is enough, and its button says how many go: **Run all 3**. "Run it and what comes after" is in its menu.
- When something it worked from changes, it says **Something changed since**. Nothing runs by itself, because each run uses your tokens. Run again brings what it made up to date, and keeps what you changed in it.
- **Run it 3 ways** puts three answers side by side, to keep one.
- Click the line beside Run to see how it went and go on talking about it. "Take back its last run" undoes only that.
- It can add things and change what it made itself. The rest of your canvas is safe from it.
- Agents can draw workers for you. Only you can start them. The chat knows how each one stands, so ask it when something is not clear.
- It uses the agent and model that are picked in the chat.

## Notes

A note is plain Markdown: `#` headings, `**bold**`, `*italic*`, `==highlight==`, `~~struck~~`, lists, `- [ ]` boxes, quotes, code, tables, `[[links]]` and `#tags`. What you type is what is saved. One line break is one line break. While typing, Enter goes on with a list or box, Tab and Shift+Tab move lines in and out, and Ctrl+B and Ctrl+I make words bold or italic. Click a box to check it.

Notes made before this stay plain words, so they look as they did. One becomes Markdown when you add to it, if nothing already in it would change.

**As a page.** Press **Open** above a note, the small arrows in its corner, or Shift+Enter. It saves as you write. What someone else writes in the same note meanwhile is put together with yours, and where you both changed the same words, both stay. **Ctrl+E** switches between reading and writing, Esc goes back to the canvas where you were. Under the note is what links to it. A link to something that is not there yet offers to make it.

**Today's note.** Press **J**, or **Today's note** under **Add** or on the home page. It lives on the canvas `daily-notes` of the project, a column for each weekday and a row for each week. `[[2026-12-29]]` links to a day.

**Tags.** Click a `#tag` to list everything that has it, on every canvas. `#work` also finds `#work/meetings`. Colors such as `#fff` are not tags.

**Outlines.** Meeting, Daily, Idea and Reading under **Add**, or on the page of an empty note.

**In and out.** **Copy as Markdown** is on the page and under **Copy as**. Paste Markdown onto the canvas and it arrives as a note. Notes that agents write are Markdown too.

## Linking

Type `[[` in a note, box or heading and pick from the list. What is on this canvas comes first and lights up as you move through the list. Under it are your other canvases, each with what is on it. `[[Name]]` links to that item, section or canvas. Add `#p3` for a PDF page or `#1:30` for a moment in a video, or write `[[Name|words to show]]`. It works in Markdown files and frames too, and frames can use `data-link="Name"` on a button.

Select a video, sound or PDF and press **Note at 0:42** or **Note on page 3** to get a note with that link already in it. To take a piece out, press **Save frame** on a video, **Cut out** on a picture, or mark words in a PDF and press **Quote**. Select two videos or two pictures and press **Compare** to see them side by side, moving together.

A heading or note that is only a link becomes a card, with a small picture of what it leads to. Click it to select it, and once more to go there. **Words** above it turns it back into plain words, **Card** does the opposite, and Enter lets you change the text.

Inside a sentence, a small icon says what a link leads to: a canvas, a note, a frame and so on. Rest the pointer on a link to see what is there before you go. A dashed grey link leads to something that is not made yet. Click it, and a note with that name appears beside it.

A link to a section can show the section itself. Put the link in a note or text of its own, select its card and press **Show live**. When the original changes, so does what you see here. It is to look at: a click leads to the original, and that is where you change it. Press **Live** to go back to a small card.

A link never changes where it leads by itself:

- Rename something and every link to it follows, on every canvas. Links that show their own words keep them. Links inside uploaded files are the exception: Skitter never changes your files, so those stay as written.
- Make something new with a name that is already linked to, and those links still lead to the first one. They then say which one they mean, like `[[animals#Cell|Cell]]`.
- Delete something and its links turn dashed. Bring it back and they work again.

Select an item to see dotted lines to what it is linked with on this canvas.

The number on the toolbar shows everything tied to the selected item: arrows, its links and what links back to it. Click it or press `B` for the Links panel: each link with the sentence it is in, and places that mention the name without linking it. **Link** turns a mention into a link. With nothing selected, the panel is about the whole canvas, with a list of what is not made yet. `Shift` + `B` opens the link map: this canvas and what it touches, this project, or everything.

Press `F` to follow a link. `#project/canvas/item` in the address bar leads straight to one item. Agents read and write the same links.

## Make it real

Draw a screen roughly: boxes, pen strokes, notes or a picture. Select it and press **Make it real**. It shows for pen strokes, or two or more shapes.

A picture of the sketch and a short message go to the agent. The answer shows beside the sketch, and the chat has all of it, to go on talking. Choose what it becomes:

- **A working screen**: a frame beside the sketch, with an arrow to it. Buttons and fields work.
- **A drawing you can edit**: the same thing drawn cleanly with shapes, lines, curves and words. You can move, recolor and delete each piece. Good for a chart, a diagram or an idea.

Notes and marks next to the sketch are read as instructions. To change that screen, select it with your new notes or strokes and press **Make it real** again. When you like the screen, press **Remove the sketch** under the reply, or in the menu of the screen. Your drawing goes, the screen and the notes beside it stay, and undo brings it back. It needs Claude Code, Codex or OpenCode on this computer.

## Knobs

Select a screen and press **Knobs** to tune it by hand. Sliders change its spacing, corners and text size as you drag, and you can pick its background, surface, text and accent colors. At the top, switch between **Sketch**, **Wireframe** and **Finished**. All of it changes only this screen. Its code and the project look stay as they are, and undo takes each change back.

Sketch and wireframe are drawn over the finished screen: grey boxes, plain or hand-drawn lines and crossed boxes for pictures. They keep the layout. They do not redraw charts or what is painted on a canvas element. Colors reach only what uses the look's colors.

## Stress wall

Select a screen (a frame) and press **Stress wall**. A section beside it shows the same screen nine ways: phone (390 wide), tablet (820 wide), dark, light, empty, loading, error, very long text, and right to left with made-up Arabic words. Every one is live and shows your changes to the screen. To change something, change the screen itself. One undo removes the wall. Agents can ask for it too, with `edit`.

Dark and light are what the screen's own code does when asked. Empty, loading and error cannot be made up from outside, so a screen has to have them: Skitter sets `data-state="empty"`, `"loading"` or `"error"` on `<html>`, and the screen styles it or reads it. A copy that has nothing to show for it says so.

```css
html[data-state=empty] .list { display: none }
```

## A canvas inside a box

Right-click a box, note or section and choose **Open inside**. That makes a new canvas for it, named after it, in the same project. The box shows a small picture of what is there.

- Zoom in on the box until it nearly fills the window, and you are inside. Zoom out until what is there is small, and you are back at the box. The small sign in its corner goes in too.
- The path at the top, such as **Shop > Payments**, shows the way you came. Back and Forward work with it.
- It is an ordinary canvas. Agents, search, versions and files work on it as on any other.
- Deleting the box keeps the canvas. Deleting the canvas leaves a plain box. A copy of the box leads to the same canvas.
- A sent file of one canvas does not take the canvases inside along.

## What can go on a canvas

- **Shapes and arrows**: hand-drawn or clean, nine shapes, five fills. Arrows connect to anything, including frames, videos and files.
- **Sections**: move a section and its contents move too. See [Presenting](#presenting).
- **Frames**: anything HTML, CSS and JavaScript can draw. Each runs sandboxed, away from the app and your files. Small ones move a little less often to save power, and what you look at or use runs at full speed. To turn that off, press `Ctrl K` and choose "Let every frame run at full speed".
- **Links**: YouTube, X, LinkedIn posts, Vimeo, Loom, Figma, Spotify, SoundCloud, TikTok, Instagram, Reddit, Google Maps, Google Docs, CodePen. A PDF link becomes the PDF. Any other website is a page you click and use: scroll it, follow its links, fill in its forms. **Card** makes it small, and **Reader** keeps a copy of its words beside it. Many sites refuse to be shown inside another page. The desktop app opens them anyway, and in a browser you get a picture that scrolls. Videos, embeds and websites load only when you click them, so many of them stay light.
- **What is said in a video**: ask the agent to map, sum up or take notes of a Vimeo video, on the canvas or linked in the chat. It reads the captions. For your own video or sound, drop an `.srt` or `.vtt` file with the same name on the canvas. YouTube does not give the words to other programs: open the video there, press **Show transcript**, copy the words and paste them in the chat or a note. With the video on the canvas, notes can still lead back to its moments.
- **Files**: PDF with selectable text, DOCX, images, video, audio, HTML, Markdown, CSV tables, text and code. PPTX and XLSX need LibreOffice installed. Search looks inside them.
- **Notes, text and pen drawings.** Draw a rough box, circle, diamond, arrow or line with the pen and hold still at the end: it becomes a real one. An arrow is tied to what it starts and ends on. Undo once for the pen line. Let go without waiting and it stays a drawing.

LinkedIn profiles block previews, so they show as a simple name card. LinkedIn posts must be public.

![One canvas about Apollo 11: 196 things and 144 connections](canvas.webp)

## Files

```
projects/
  biology/              a project
    design.css          the look shared by every frame in it
    notes.md            what agents remember about it
    assets/             uploaded files
    photosynthesis/     a canvas
      canvas.json       positions, notes, arrows
      hero.html         one file per frame
```

Deleted canvases go to `projects/.trash`.

## Keys

Press `?` in the app for all of them. The ones worth learning first:

- `Ctrl+K` finds anything: a tool, a canvas, or something you drew.
- `R` box, `D` decision, `A` arrow, `P` pen, `T` text, `S` section.
- `Ctrl` + arrow key adds the next box, already linked. `Tab` does it while you type.
- Drag a dot on any side to connect. Drop it on empty space to make a new box there.
- `N` note, `J` today's note, `Shift+Enter` opens a note as a page.
- `0` shows everything, `Shift+P` presents (see [Presenting](#presenting)), `/` asks about what is selected, or goes to the chat, `C` marks something for the agent.

### Play

Join screens with arrows, select the first one and press **Play**. It fills the window, and pressing a button goes where the arrow leads. **Back** (or `Alt` + left arrow) goes back, `Esc` stops.

- A screen is a frame, a picture, or a section you drew boxes in. In a section, click a shape to follow its arrow.
- A button follows the arrow whose label is the same as its words, such as **Sign in**. Without one, it follows the arrow to the screen with that name.
- If a screen has just one arrow with no label, any button follows it.
- In a frame, `data-go="Home"` on anything says where it goes, whatever it says.
- What you type in a named field shows on the next screen through the arrow, as [values](#a-canvas-that-runs) do.

### Presenting

Press `Shift+P` or Present. The canvas itself becomes the plan: every stop has a number, a line shows the way, and all stops stand in a strip below. Choose the slides, everything, or what you had selected. `Enter` starts.

- Two or more slides of the same size are the talk, in reading order. Without slides, each stop is a section, a diagram, a frame, or a set of frames that share values. It goes topic by topic: everything under one big heading, then the next.
- `→`, `Space`, a click or a clicker goes on, `←` goes back. When something is too small to read, the talk first shows all of it and then goes along it up close.
- `↓` looks closer at what stands beside a slide: an article, a post, a diagram. `↑` comes back.
- `G` shows all slides. A number and `Enter` goes to one. `B` makes the screen dark. `Esc` leaves. On a phone, swipe.
- In the plan, click a stop to start there, drag it in the strip to move it, and use its × to leave it out. What is left out is faded: click it to put it in. With keys: `←` and `→` choose where to start, with `Shift` they move the stop, `Delete` leaves it out.
- Everything works while you present: videos play, posts can be clicked, PDFs, documents and websites scroll, sliders move. In a browser, some websites do not allow themselves to be shown inside another page. Those are a picture that scrolls; the desktop app shows them for real.
- Click into a website and it gets your keys, so you can type. Move the pointer off it and the arrow keys and clicker turn slides again.
- **Step by step.** The button with the numbers on a stop, or `S`, lets it build up: each press of `→` brings the next arrow and what it leads to. Click things on the canvas to put them in another step, drag the steps to move them, or join two. Without an order of your own it follows the arrows, also when you change the diagram later.
- An agent can set up the talk for you: ask it what to show and in which order.
- An agent can keep working on the canvas meanwhile. A slide that listens for clicks keeps them.

### Books

Open a project from the first page to see its canvases as chapters. Drag them into order, or use `Alt` + left and right arrow. **Present all** goes through every chapter as one talk, and a small bar on each canvas leads to the one before and after.

### Sending a canvas

Press Share on a canvas, or on a project for all of its chapters. You get one HTML file to mail, message or put on any website. It opens in a browser without Skitter: look around, use the frames, present. Nothing in it can be changed.

- Your chats, your notes for agents and your marks are not in it. Everything else on the canvas is, so look at it before you send it.
- YouTube plays on its own page, a Word file is a download, and websites and posts need the internet.
- To change it, drop the file on the first page of Skitter. It becomes a new project of your own. Frames in it run sealed off, as they always do.

### From Obsidian

Drop a `.canvas` file on Skitter, or press Open a file on the first page. It becomes a new project, and your Obsidian file stays as it is.

- Short cards become boxes. Cards with headings, lists or a lot of text become pages that scroll, as they do in Obsidian.
- Groups become sections. Links, colors and arrows come along. Only pages of text do not show their color.
- A card that shows a file from your vault becomes a dashed box with its name, because the file itself is not in the canvas. Skitter tells you which ones. Drop those files on the canvas to add them.

### A picture of it

Select things, open their menu and choose **Copy as picture** or **Save as picture**. In the menu of the canvas itself you get all of it. The picture is twice the size, so it stays sharp, and has nothing of Skitter in it: no marks, no handles. **See-through instead** leaves out the color behind it. A very large canvas comes out smaller, so it can still be opened.

In the browser this needs Chrome, Chromium or Edge on your computer. The desktop app needs nothing.

### Finding your way

Big headings and sections become a map of the canvas by themselves. Zoom out and their names stay readable.

The bar at the top works like a browser's address bar. It says where you are, goes back and forward, and finds things.

- `Ctrl+F` opens it. Type to search, use the arrow keys to look at each match, `Enter` to stay or `Esc` to return to where you were. `F3` goes to the next match.
- `Alt` + left and right arrow go back and forward, also between canvases. So do the side buttons of a mouse.
- `1` to `9` jump to a part of the canvas, `Page Down` and `Page Up` go through them in order, and `0` shows everything.
- `F` follows a connection from the selected item to what it links to.
- Small pointers at the edges show what is just out of sight. If you end up in empty space, one button brings you back.
- **The small map** in the corner shows the whole canvas with its colors, pictures and names, and the part you see as a red box. Drag the box, scroll to zoom, or click a part to go there. Point at it for its name, and for the buttons that make it larger or put it away. It also shows where an agent works, what it just changed, what you selected and what a search found. It steps aside when everything is in view.
- `M` opens the map at the side: the same picture, with a list of all places under it. On a phone the map button does this. **Save this view** keeps a spot you return to often.

Click a page, video or document to use it: scroll it, press its buttons, follow its links. Drag it as usual, or by its name while it is in use. `Esc` lets go.

Getting around depends on what is in your hand:

- **Mouse**: the wheel zooms where you point. Hold the right or middle button and drag to move. `Shift` + wheel moves sideways. A right click that does not move opens the menu.
- **Touchpad**: two fingers move, a pinch zooms.
- **Pen**: hold its side button and drag to move, `Ctrl` + `Space` and drag to zoom. The other end rubs out. On a screen you draw on, fingers move the canvas while you use the pen, and a resting hand does nothing.
- **Fingers**: one moves, two move and zoom.

`Space` and drag always moves, and `Ctrl` + scroll always zooms. If Skitter takes your device for the wrong one, press `Ctrl` + `K` and search for "scrolling" to choose what it does.
