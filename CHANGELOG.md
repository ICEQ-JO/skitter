# Changelog

What people will notice in each version. The newest is first.

## 0.13.0, 2 January 2027

- **The chat is one box now, in two places.** Open it beside the canvas and the box you write in moves there, with your words and the cursor still in it. Esc brings it back.
- **The bar at the bottom stays small.** It is one line, and at most one more above it for what needs you first. It no longer piles up over the thing you are asking about.
- **A reply starts with what the agent did**: a small picture of it, to go there or to undo it. While it works you see its last steps.
- **One menu says how you want the answer**: one answer, 2 or 3 ways, or a plan first. **Ask before changing my things** is in there too.
- **Try again with another agent**, also after an error. It is in one menu with **Try something else from here**.
- Long replies further up are cut, with **Show all**. The name of the model is no longer cut.
- On a phone the chat is a sheet you can pull down, and it makes room when you go to something on the canvas.
- **Ask right where you are.** Select something and press **Ask** or `/`: a small field opens beside it, in place of the toolbar. The answer shows there too, with Stop, Undo and a way to the whole thread. The chat at the side stays closed until you open it. **Make it real** and **Split up** answer there as well.
- **Ask about an arrow.** An arrow selected on its own now goes along with your message.
- The toolbar of a selection keeps clear of the tools at the left, the tabs of versions and, on a phone, the address bar.
- **Agents can read what is said in a video.** Put a Vimeo video on the canvas, or paste its link in the chat, and ask for a map, a summary or notes. It works from the captions, with times. For your own video or sound, drop an `.srt` or `.vtt` file with the same name on the canvas. YouTube does not allow this. There, press **Show transcript**, copy the words and paste them.
- **A new small map.** Sections have their color and name, pictures show as themselves, and the box of what you see never runs out of it. Drag the box, scroll over the map to zoom, or click a part to go there. It shows where agents work and what they just changed. Make it larger or put it away, and it stays that way. `M` now shows the same map above the list of places, also on a phone.
- **Links in the chat look like what they lead to**: a video with its picture and title, a GitHub repo, a post, a document, a canvas. Paste one on its own and it becomes a card, so the box stays free for your words.
- **Screenshots in the chat** are shown whole instead of cut. Click one to see it large, before or after you send it.
- On a phone, **Send** no longer hangs out of the chat bar while you type.
- **Getting around is new.** The mouse wheel zooms where you point, and holding the right button moves the canvas. A right click still opens the menu. A touchpad moves with two fingers and zooms with a pinch, as before. Prefer the old way? Press Ctrl K and search for "scrolling".
- **Pens and drawing tablets**: the side button moves the canvas, the other end rubs out, Ctrl + Space and drag zooms. On a screen you draw on, fingers move the canvas and your resting hand no longer zooms.
- Moving stops sooner after you let go, and zooming no longer jumps when the browser itself is zoomed. Zooming over a page in use zooms the canvas, not the whole app.
- **The middle mouse button only moves the canvas.** On Linux it also pasted the words you had marked last, as a new note.
- **Rename a canvas by clicking its name** at the top left. Type, then press Enter or click elsewhere. Esc leaves it as it was.
- **The cursors of agents move like a hand.** They speed up, slow down and pass from one thing to the next without jumping. What an agent makes shows up as its cursor gets there, and what it moves comes along with it. In a frame that is being written, the cursor is at the last words.
- **You see at a glance what an agent does.** A full name means it changes something, a light one that it only reads or thinks. Names keep clear of each other and of the edge.

## 0.12.1, 2 January 2027

- **Send works right after Stop.** Pressed while the agent was still stopping, it did nothing and your waiting message stayed on hold.
- **Play both** in the side by side view starts both videos, also when one of them is still loading.
- **Saving on Windows** no longer stumbles when another program, such as a virus scanner, reads the file at that moment.
- Sketch, Wireframe and Finished in **Knobs**: pressed quickly one after another, the last one counts.
- The toolbar of a selection stays on the screen when a button joins it, such as **Quote** in a PDF.

## 0.12.0, 1 January 2027

- **Delete works on boxes together with their arrows.** With both selected, Delete, Backspace and Cut said "nothing called arrow" and did nothing.
- **Make it real, as a drawing.** The button now asks what you want: a working screen, or a clean drawing of shapes, lines and curves that you can move and edit piece by piece.
- **Remove the sketch.** After **Make it real**, a button under the reply takes your drawing away and leaves the result. It is in the menu of the result too.
- **One line connects an agent.** `npx -y skitter-canvas mcp` runs Skitter for Claude Code, Codex and others, without a copy of the code.
- **The licenses of the fonts and libraries inside** now come with the app, in `licenses.md`.

## 0.11.0, 30 December 2026

- **What a worker makes stays with it.** It used to land past all the workers after it. Now it goes under its worker when the next one stands beside it.
- **The button says what it runs.** "Run 3" is now **Run all 3**, or **Run both** for two. One press on the last worker is enough.
- **Arrows in a new diagram go around the boxes on their way**, not behind them.
- **The chat knows how workers run**, and how each of yours stands. Ask it why one made nothing.
- **Knobs** for a screen: slide its spacing, corners and text size, pick its colors, or see it as a sketch or wireframe. No agent needed, the code stays as it is, and undo takes it back.
- **Map a repo.** The home page has a new button that gives you a message for your own agent. It draws your code as a map you can zoom into, with boxes that open the code. Ask for an update later and it marks what is new, changed or gone, and leaves your own changes alone. Agents that show ready-made asks have `map` and `update-map`.
- **Play.** Join screens with arrows and press **Play** to click through them like a real app. A button follows the arrow labelled like it. What you type on one screen can show on the next. Boxes and drawings in sections work too: click a shape to follow its arrow.
- **Gallery.** Open Add, then Gallery, and press Use in Skitter. The drawing lands on the canvas you have open.
- **More diagrams.** The first line can be sequence, timeline, mind, er, gantt, funnel or 2x2. They are still shapes and arrows you can move.
- **Stress wall.** Select a screen and press the button to see it beside itself as a phone and a tablet, dark, light, empty, loading, error, with very long text and right to left. They are live, follow your changes, and one undo takes them away. Empty, loading and error need a screen that has those states. A screen without one says so.
- Moving and zooming a full canvas is smoother, and there is less of a hitch when a zoom ends. Far out, the fine lines of hatched shapes show as a tint.
- A picture, video or sound that cannot be loaded says so. A dropped video takes its own shape. PDF pages stay sharp when you zoom in. A video you scroll away from pauses.
- Pin a note to a moment of a video or sound, or to a page of a PDF. Select it and press **Note at 0:42** or **Note on page 3**. The note's link takes you back there, and the moments with notes show as small buttons.
- Take a piece out: **Save frame** from a video, **Cut out** a part of a picture, or mark words in a PDF and press **Quote**. Each piece links back to where it came from.
- Select two videos or two pictures and press **Compare** to see them side by side, playing or zooming together.
- Arrow keys coast across a canvas, and Space plus an arrow moves you while something stays selected. The bar names the place you are in. Find lists other canvases and the way home. The map and the first-page search take the arrow keys.
- The chat opens and closes without the canvas jumping. Press / to open it and Esc to close it. You can scroll up while a reply is still coming. Menus and dialogs close the same way they open.

## 0.10.1, 29 December 2026

- **Run** on a worker works with the mouse. In 0.10.0 something invisible lay over it, and pressing it did nothing.

## 0.10.0, 29 December 2026

- **Workers.** A box with a job in plain words, such as "Pull out the 5 key ideas". Point arrows at it from notes, files, sections or other workers, and press **Run**. What it makes appears beside it. The workers before it go first when they need to. When something it works from changes, it says so. Try one job 3 ways and keep the best. Only you can start one, and it can only change what it made itself. Press W to add one.
- **Tables.** Add one from **Add**, paste cells from a spreadsheet, or drop a small .csv file. Click a cell and type. Columns can hold text, numbers, checkboxes, dates or choices, and can be sorted and summed.
- **Charts that follow a table.** Press **Chart** above a table. Draw an arrow from a table to any frame and it gets what is in the table, while you type.
- **Notes are written in Markdown.** Headings, **bold**, lists, quotes, code, ==highlights== and boxes you can check. Enter goes on with a list, Tab moves a line in, Ctrl+B and Ctrl+I work. Your older notes look as they did.
- **Open a note as a page.** Press **Open** or Shift+Enter for room to read and write, with what links to it underneath. If an agent writes in the same note while you type, both are kept.
- **Today's note.** Press J. Each project keeps them on a canvas of its own, a column for each weekday.
- **#tags** in notes are small chips. Click one to see everything that has it.
- **Outlines for notes** of a meeting, a day, an idea or something you read, under **Add**.
- **Copy as Markdown** takes a note elsewhere, and pasted Markdown arrives as a note.
- **See your agents at work.** Each one has a cursor with its name, in its own color. It goes to what the agent reads, writes and changes, and rests while it thinks. Press its name to follow it, until you press `Esc` or move the canvas. An arrow at the edge points to one that is out of sight. Turn cursors off under **Settings**.
- **Make it real.** Select a rough sketch, such as a few boxes or pen strokes, and press **Make it real**. An agent turns it into a working screen beside it, with an arrow from the sketch. Write notes next to the sketch to say what you want. Press it again with the screen selected to change that screen.
- **A box can hold a whole canvas.** Choose **Open inside** on a box, note or section. The box then shows a small picture of what is in it. Zoom in on it until it fills the window and you are inside. Zoom out to come back. The path at the top leads back too.
- **A calmer canvas.** Six tools stay in sight, each with its name. Everything else is under **Add**, by name too: all shapes, section, line, eraser, links, files and empty frames. A tool from there stands in the row while you use it. All shortcuts still work.
- Menus are half as long. **Copy as**, **Arrange**, **Agents** and **Settings** open to show the rest.
- **3 ways** and **Plan first** show up with their names when you go to write to the agent.
- **Share** is the new name for sending a canvas as one file.
- A canvas nobody named goes by its first heading instead of Untitled.
- The bar of a selected thing goes where it covers less of your work.
- On a phone, a canvas opens where it begins, at a size you can read.
- **Agents can search all your canvases.** Ask where you wrote something, and an agent looks on every canvas in one go.
- Agents make fewer mistakes with canvas names. A name without its project works when only one canvas has it, and a wrong name gets the close ones back.
- When an agent adds a card to a group that is there already, it goes into that section, not into a second one beside it.
- Ready-made asks for agents that show them as commands: explain, plan, review and organise notes.
- With **less motion** turned on in your system, a full canvas is as quick as without it.

## 0.9.0, 27 December 2026

- **Show only some cards.** Under **Facts**, pick a value, such as owner: Sam. Those cards stand out and the others fade, until you press **Show all**. Only you see it, and nothing changes on the canvas. Dates are now shown short, like 31 Jan, and one that has gone by is marked until the card is done.
- **Look over changes before you keep them.** Turn on **Ask before changing my things** where you pick the agent. What it changes, moves or deletes then shows as a suggestion: the new one is marked, the old one is faded. Keep or reject each one, or all. New drawings beside your work still appear right away.
- **Show a part of one canvas on another.** Link to a section, select the card and press **Show live**. You see the section itself, and when the original changes, so does this. It is to look at: a click leads to the original.
- **Agents can ask you.** Instead of guessing, an agent pins a question to the thing it is about, with up to three choices. Click one, say it in your own words, or let the agent decide. It also shows in the chat, and works for agents in other programs.
- **Step by step.** When you present, a diagram can build itself up: first what starts it, then each arrow with what it leads to. Press the steps button on a stop to turn it on and to change the order. Agents can set it too, and a sent file does the same.
- **See which agents are here.** A small list of every agent, from the chat or another program: its canvas, what it did last and when. Click one to go to what it changed.
- **Draw it rough, get it clean.** With the pen, draw a box, circle, diamond, arrow or line and hold still at the end. It becomes the real thing, and an arrow is tied to what it starts and ends on. One undo gives your pen line back.
- **Open an Obsidian canvas.** Drop a `.canvas` file and get its cards, groups, links, colors and arrows, each in its place. Your Obsidian file is only read.
- **Copy as picture** and **Save as picture**, in the menu of what is selected, or of the canvas for all of it. Sharp, in the colors you see, and see-through if you like.
- **Plan first.** Ask for something big and see its parts as numbered cards before anything is made. Rename, move, delete or add cards, then press **Go**. Each finished part takes the place of its card. Stop when you like, and **Go on** picks up from there.
- **Cards know their facts.** Give a card a status, an owner or anything else, with **Facts** in the bar above what is selected. Then put cards in columns, or color them, by any of these. Drop a card in another column and its fact changes.
- Agents change many cards with one short line, so grouping or coloring 64 cards takes about 8 seconds. They also hear when a section is left empty.
- Align right and bottom, and space things evenly, from the menu of what is selected.
- Round charts fill the space they are given, and can be read from a distance.
- Paste a Mermaid flowchart and it becomes shapes and arrows you can move. **Copy as Mermaid**, in the menu of selected shapes, writes it back for a README.
- New things use the width: what an agent adds goes beside what is there, then on a new row, so a canvas grows about as wide as a screen instead of into one tall column.
- A frame that grows a lot no longer covers what is further down.

## 0.8.1, 26 December 2026

- OpenCode in the chat: the list shows only models that can draw, says which are free, and is complete each time. OpenCode's own free models only work inside OpenCode, so they are greyed out. When your usual model is one of those, Default is too.
- When the service behind a model has a problem, the chat says so and what to do.

## 0.8.0, 26 December 2026

- Send a canvas, or a whole project, as one file. Whoever gets it opens it in any browser: they can look around, use the frames and present it, with nothing to install. Your chats, notes and marks stay with you.
- Drop a file like that on the first page of Skitter, or press Open a file, to get your own copy to change. Up to 280 MB of pictures, videos and documents fit in one.
- A project is a book: put its canvases in order as chapters, go from one to the next, and present all of them as one talk.
- Put a PDF, picture, video, website or document on an empty canvas and choose what to make of it: Explain it, Map it or Make a talk.
- Give the agent a picture: paste it, drop it on the chat box or press the picture button, on the first page too. Use this style takes its colors, type and mood for the whole project. Look can start from a picture as well, and a picture on the canvas can be selected and used the same way.
- When an agent worked while you were away, the canvas says what is new and shows it.
- Watch it being made: see a canvas come together, thing by thing.
- Canvases full of moving frames take much less power. Small ones draw less often, tiny ones rest, and what you look at or use runs at full speed. In the desktop app, frames nobody has looked at for a while leave memory and come back as you return. Ctrl K, then "Let every frame run at full speed", turns it off.
- An empty canvas uses no power when nobody is moving: the dunes lie down after 12 seconds.
- Agents can say where a diagram goes, and a section they move takes what is in it along. An arrow back goes around instead of over the first one.
- Long section names use two lines instead of being cut off.
- After a click on a slide, the arrow keys and Esc keep working.
- On a touch screen, one finger moves the canvas. It moves a thing only when that is selected first.
- The chat is new. The agent stays open between messages, so it answers sooner.
- Write while the agent works: your message waits in line, or `Ctrl+Enter` lets the agent hear it right away and change course. What waits can be changed, removed or sent at once.
- Try something else from any reply: you get a copy of the canvas with its own chat, as a tab above the canvas. The original stays as it was. Use the one you like, and go back if you change your mind. Editing a message works the same way.
- Undo what any of the last eight replies drew, not only the last one. What came after stays.
- Try 2 or 3 ways: several agents draw side by side in one reply, each with a name that says how it differs. Keep one, ask for a mix, or bring the others back.
- OpenCode's free models do not work in the chat, and it now says why instead of blaming your usage limit.
- Choose how hard the agent thinks, and see when its memory is almost full.
- Each step of a reply leads to its place on the canvas. Threads can be searched and renamed, and a deleted one can be brought back for a moment.
- What you were writing is still there after a reload.

## 0.7.0, 25 December 2026

- Presenting goes topic by topic, and says which topic and section you are in.
- Present turns the canvas into the plan of your talk: every stop is numbered, a line shows the way, and a strip below holds all of them. Choose slides, everything or what you selected, and click where to start.
- In that plan, drag to change the order, leave things out and put them back.
- A chart as wide as a slide is no longer taken for one.
- Long and wide diagrams can be read: after the whole, the talk goes along them up close.
- Agents know about presenting, and can choose what is in the talk and in which order. They are also told the right version of Skitter.
- Websites are live while you present, and a click in a video, post or document no longer stops the arrow keys and clicker.
- One slide turns into the next at once, with no empty screen in between, and the edges of the screen take the slide's color.
- `G` shows all slides as pictures. A click goes on, `B` makes the screen dark, and the talk has an end.
- Fixed: a frame as high as its window kept growing, and older slides were pushed out of their deck by it.
- Fixed: forms inside a frame did nothing when sent, with the button or with Enter.
- Fixed: `Esc` with the list open ended the talk, and keys pressed quickly were lost.
- Fixed: words typed in a frame right after another change to its text were lost, and the last keys worked as shortcuts instead.
- Fixed: a broken address opens the home page instead of an error.

## 0.6.1, 24 December 2026

- `[[Links]]` are rebuilt. A link never changes where it leads by itself, also when something new gets the same name.
- Typing `[[` lists what is on this canvas, then each of your other canvases with what is on it. What you are about to link to lights up.
- A link that stands on its own is a card: a small picture of what it leads to, with its name and where it is. Links inside a sentence have an icon that says what they lead to.
- Rest the pointer on a link to see what is there. A link to something that is not made yet is dashed and grey, and a click makes it, beside the note you are in.
- Select an item to see dotted lines to what it is linked with. The Links panel lists what is not made yet.
- The link map can show this canvas, this project or everything, and you can drag and zoom it.
- Links in frames show as links, without their brackets.
- You are told when you delete something other things link to.
- If something breaks, you get a message and a way back instead of an empty page.
- Changes made to a canvas by other programs, such as git, show up by themselves and are never written over. You can undo them.
- One broken file no longer stops every canvas. The canvas it belongs to says what is wrong, and nothing in it is changed.
- Names, diagrams and `[[links]]` work in Arabic, Chinese and every other alphabet. Uploaded files keep their names, and text that runs from right to left reads that way.
- Safer: other websites can no longer put Skitter in their pages or load your files. A link in a frame to something that does not exist yet asks before making it.
- Fixed: `Ctrl F` did not find words inside frames and files on the canvas you are on.
- Fixed: a new note had a shadow larger than itself, plain buttons in dark frames could not be read, and Undo in a message could take back a later change.
- Fixed: a text that is only a link could lead to itself, and a heading that got taller kept its old outline.
- Fixed: what could not be saved, for example on a full disk, was gone after a restart. Skitter now tells you and keeps trying.
- Fixed: when an agent's edit was refused, its note for the project was kept anyway. A copy installed as a package now connects agents to itself.
- Fixed: `C`, `C++` and `C#` became the same box in a diagram.
- Fixed: "Undo all of this" also took back what you did while the agent was working.
- Fixed: deleting a canvas while an agent was working there could keep you from getting it back.
- Fixed: words you were typing were lost when an agent changed the same thing, or when Skitter was not running. They now stay on screen until they are saved.
- Fixed: long pasted text and long project notes were cut short.
- Fixed: a seventh canvas in another tab did not open.
- Fixed: a page whose canvas was renamed or deleted, or that lost Skitter, now says so.

## 0.6.0, 24 December 2026

Websites you can use on the canvas, frames that work together, links that keep up, and much faster full canvases.

- Arrows between frames carry values. Move a slider and what it points to follows, and `{name}` in a note shows a value. What you set in a frame is saved.
- Things agents add no longer land on headings or inside sections, and arrows with values get room to be read.
- Presenting shows your slides, also when there are diagrams beside them. Press down to look closer at what stands next to a slide, and G for a list. Sliders work while you present, and frames that share values are shown together.
- The map, the number keys and the names from far away know your slides.
- Fixed: diagrams lost their words when presented from far out, and a slide that was too full was cut off without the agent being told.
- You see what Claude is drawing while it writes it, not only when a piece is finished. When it is done, the view steps back to show all of it.
- Looking at its own work takes an agent about a third of the time, and replies say if something overlaps or does not fit.
- A note that is made wider or higher keeps fitting its text.
- Fixed: on a phone the chat box covered half of the tools, and long messages were squeezed into a narrow column.
- Full canvases are much faster. With 1,000 shapes, moving around is smooth, and a new diagram settles in about a second.
- A new logo.
- In dark mode, the project list on the home page can be read again.
- Websites work on the canvas. Click one to scroll it, follow its links and fill in its forms. In the desktop app this includes sites that refuse to be shown inside another page.
- Point at a video, post, page or document to see that you can click it. When it is small, a second click goes closer.
- `Esc` leaves a website in the desktop app, also while you are typing in it.
- Rename anything and every `[[link]]` to it follows, on every canvas. Undo takes them back.
- A Links panel (`B`) shows what links to an item, in which sentence, and where its name is mentioned but not linked yet. One click links it.
- A link map (`Shift+B`) shows how your canvases connect.
- A mouse wheel moves and zooms smoothly instead of in jumps, and a drag with the hand glides when you let go. The canvas menu can make the wheel zoom.

## 0.5.0, 24 December 2026

The first public version of the desktop app.

- A new home page. Say what you want and watch it get drawn on a canvas.
- Download links for Windows, Mac and Linux.

## 0.4.1

- Choose Claude Code, Codex or OpenCode in the chat, and the model. Switch in the middle of a thread.
- Connect an agent with one click.
- No title bar on the desktop app.

## 0.3.0

- `[[Links]]` between items, sections and canvases, with links back.
- Search looks inside PDFs, documents and other files.
- Reader keeps a page's words beside it. Embeds load only when you click them.

## 0.2.0

- An update button in the app when there is a new version.
