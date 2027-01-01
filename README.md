# Ak@sh

A private canvas for notes, images, to-dos and files, with whiteboards you can draw on and share live with one other person. Open <https://pantalok.github.io/akash/> in Chrome or Edge (Mac, Windows or Linux), or open `index.html` from disk (keep the `css`, `js` and `fonts` folders beside it), and pick a folder. Your notes stay in that folder. The page contacts no other site. Only when you choose **Share** does anything leave your computer: one whiteboard, sent directly to the one person you invite.

## See it first

Two short videos on the [welcome page](https://pantalok.github.io/akash/welcome.html), both silent, both with made-up people and projects:

| A week of notes (85 seconds) | Two people, one whiteboard (100 seconds) |
|---|---|
| [![The Ak@sh tour](media/poster.jpg)](https://pantalok.github.io/akash/welcome.html) | [![A shared session: Maya and Sam on one whiteboard](media/poster-together.jpg)](https://pantalok.github.io/akash/welcome.html) |
| Meeting notes, pictures, follow-ups and search on one canvas. | Maya invites Sam with a link. They draw, chat, talk and Maya shows a screen. Then the whiteboard is erased. |

Or open the app and click **See an example**: it builds a made-up week of notes in your browser, with nothing to set up and nothing uploaded.

## What it does

**On your own**

- **Notes on a canvas.** Double-click to write. Headings, lists, to-dos, quotes and code; paste or drop pictures and files. Frames group things and act as a table of contents. See [Keyboard and mouse](#keyboard-and-mouse).
- **Follow-ups and people.** Start a line with `?` to mark a question, name who to ask with `@name`, and get them all back in one list. Draw boxes, highlights and arrows on a picture to ask about one part of it. See [Follow-ups, people and marks on images](#follow-ups-people-and-marks-on-images).
- **Tracking work.** To-dos, action items with priorities and due dates, and a daily log. See [Tracking work](#tracking-work).
- **Search.** Across one canvas or every workspace, with filters such as `@sarah followup:open`. See [Search](#search).
- **For a local AI agent.** Every image gets a short name, and an `agent/` folder in the workspace says in plain files what you wrote, marked and ticked, as you work. Write `@agent` to hand something over; what the agent answers comes back as notes. The agent can also build a whole canvas of frames, tables and pictures from a plan it writes. See [Working with a local AI agent](#working-with-a-local-ai-agent).
- **Small on disk.** Pasted screenshots are stored as WebP with every pixel kept, the same picture is stored once, and **Free up space** removes what nothing uses. See [Disk space](#disk-space).
- **Your own keys.** A small set of familiar shortcuts to begin with, a command palette for everything else, and every key can be changed. See [Your own keys](#your-own-keys).

**New: whiteboards**

- **Tabs.** A workspace can hold several tabs, one for each chapter or side of a project, each with its own view and undo history. Any tab can be a whiteboard.
- **Drawing tools.** Rectangles, ellipses, diamonds, cylinders, lines, a pen and an eraser. Arrows join to what they touch and follow it when it moves. See [Tabs and whiteboards](#tabs-and-whiteboards).

**New: working together (beta)**

- **Share a whiteboard** with one other person, live. You send an invite link (or show a QR code), they send back a reply code. They need no install, no account and no folder, and can join from a phone.
- **See each other.** Each person's pointer is shown on the other's screen with their name.
- **Chat, voice and screen.** Messages beside the whiteboard, microphones, and either person can show a window or screen.
- **No server, nothing kept.** The two browsers talk directly and encrypted. The shared whiteboard is erased on both sides when the session ends, unless the person who started it keeps a copy. See [Sharing a whiteboard](#sharing-a-whiteboard-beta) and [Privacy and safety](#privacy-and-safety).

## Versions

Each step is a git tag, so you can get the app as it was before a feature arrived.

| Tag | The app as it was |
|---|---|
| `v1` | The first version: one file, one canvas |
| `v2` … `v2.3` | v2 as it grew: a new canvas and editor, your own keys, follow-ups, people, marks on images |
| `v2.4` | With whiteboard tabs and drawing tools, before sharing |
| `v2.5` | With sharing, names on pointers, QR invites and the phone layout, before chat, voice and screen |
| `main` | Everything above, plus chat, voice and screen in a shared session |

## Keyboard and mouse

Press `?` in the app for this list. `Cmd/Ctrl` means Cmd on a Mac and Ctrl on Windows or Linux; the app shows the right one for your computer. To read the keys for the other kind of computer, for someone you are helping on Windows, say, click **Show them for Windows and Linux** (or **Show them for a Mac**) above the list. It changes no key, and the list is back to your own the next time you open it.

**Using a mouse?** Every action works without a touchpad: the wheel moves the canvas, Ctrl + wheel zooms, and holding the middle or right button drags it. To make the plain wheel zoom, press `?` and change **Scroll wheel**.

On keyboards with an AltGr key, AltGr always types its character. If `Ctrl + Alt + 1` types a symbol on yours, type `#` and a space for a heading instead.

### Mouse and trackpad

| Action | How |
|---|---|
| New note | Double-click empty space |
| Edit note at that word | Double-click a note |
| Select area | Drag empty space |
| Add to / remove from selection | Shift or Cmd/Ctrl + click |
| Pan | Space + drag, middle or right drag |
| Pan | Two-finger scroll or wheel |
| Pan sideways | Shift + wheel |
| Zoom | Pinch or Cmd/Ctrl + wheel |
| Duplicate | Alt/Option + drag |
| Move in a straight line | Shift while dragging |
| Move without snapping | Cmd/Ctrl while dragging |
| Move a frame without its contents | Cmd/Ctrl + drag |
| Resize image freely | Shift + drag corner |
| Resize frame and its contents | Alt/Option + drag handle |
| Fit note to its text | Double-click a handle |
| Move note while writing | Drag its “Move” tab |
| Scroll a long note | Scroll over it, or drag its scrollbar |
| Back / forward | Mouse side buttons |
| Open an image large and draw on it | Double-click the image |
| Rename frame | Double-click its title |
| Write in a shape | Double-click it |
| Connect two things | Arrow tool: drag from one to the other |
| Arrow that stays free | Cmd/Ctrl while drawing it |
| Square or circle, straight line | Shift while drawing |
| Rename a tab | Double-click it |
| Move a tab | Drag it along the strip |
| Open link while writing | Cmd/Ctrl + click |
| Menu | Right-click |

### Shortcuts

Only familiar shortcuts are on to begin with. There is nothing else to learn: `Cmd/Ctrl + K` finds any action by name, and right-click shows what you can do with a note.

| Action | Keys |
|---|---|
| New note at the pointer | `N` |
| Undo | `Cmd/Ctrl + Z` |
| Redo | `Cmd/Ctrl + Shift + Z` or `Cmd/Ctrl + Y` |
| Cut | `Cmd/Ctrl + X` |
| Copy | `Cmd/Ctrl + C` |
| Paste at the pointer (text, images, files, items) | `Cmd/Ctrl + V` |
| Duplicate | `Cmd/Ctrl + D` |
| Delete | `Delete` or `Backspace` |
| Select all | `Cmd/Ctrl + A` |
| Edit note / name frame / open file | `Enter` or `F2` |
| Zoom in | `Cmd/Ctrl + =` |
| Zoom out | `Cmd/Ctrl + -` |
| Zoom to 100% | `Cmd/Ctrl + 0`, or click the percentage at the bottom right |
| Show the whole canvas | the button beside the percentage |
| Command palette / jump to anything | `Cmd/Ctrl + K` |
| Search this canvas | `Cmd/Ctrl + F` |
| Search all workspaces | `Cmd/Ctrl + Shift + F` |
| Back | `Alt + ←` |
| Forward | `Alt + →` |
| Next / previous tab | `Alt + ]` / `Alt + [` |
| Go to tab 1 to 9 | `Alt + 1` … `Alt + 9` |
| Open or create a workspace folder… | `Cmd/Ctrl + O` |
| Shortcuts & settings | `?` |
| Save now (it also saves by itself) | `Cmd/Ctrl + S` |
| Finish editing | `Esc` |
| New line inside a bullet | `Shift + Enter` |
| Indent | `Tab` |
| Outdent | `Shift + Tab` |
| Move line up | `Alt + Shift + ↑`, on Windows also `Alt + ↑` |
| Move line down | `Alt + Shift + ↓`, on Windows also `Alt + ↓` |
| Bold | `Cmd/Ctrl + B` |
| Italic | `Cmd/Ctrl + I` |
| Underline | `Cmd/Ctrl + U` |
| Link | `Cmd/Ctrl + K` |
| Paste without formatting | `Cmd/Ctrl + Shift + V` |
| Nudge (Shift = 10×). Nothing selected: pan | `Arrow keys` |
| Open the right-click menu | `Menu` key or `Shift + F10` |

### More shortcuts (off by default)

Press `?` and set **Shortcuts** to **All** to turn these on. Single letters work while you are not typing in a note.

| Action | Keys | Name in `keys.json` |
|---|---|---|
| Select tool | `V` | `select` |
| Hand tool (drag to pan) | `H` | `hand` |
| Draw a frame | `F` | `frame` |
| Draw a rectangle | `R` | `rect` |
| Draw an ellipse | `O` | `ellipse` |
| Draw a diamond / a cylinder | none | `diamond` / `cylinder` |
| Draw an arrow, or connect two things | `L` | `arrow` |
| Draw a plain line | none | `straight` |
| Pen (draw freely) | `B` | `pen` |
| Eraser (shapes, pen strokes, lines and arrows) | `E` | `eraser` |
| New tab | none | `newTab` |
| Rename this tab | none | `renameTab` |
| Move to another tab… | none | `moveToTab` |
| Bring to front | `]` | `front` |
| Send to back | `[` | `back` |
| Frame the selection | `Cmd/Ctrl + Alt + G` | `frameSel` |
| Lock | `Cmd/Ctrl + Shift + L` | `lock` |
| Edit tags | `#` | `tags` |
| Mark as action item | `A` | `action` |
| Follow up (whole note or image) | `Q` | `followUp` |
| Mark as done | `Cmd/Ctrl + Enter` | `doneTag` |
| Set due date… | `Shift + D` | `due` |
| Bookmark | `P` | `pin` |
| Collapse / expand note | `C` | `collapse` |
| Best fit for reading (long notes) | `Shift + F` | `bestFit` |
| Copy link to item (paste in any workspace) | `Cmd/Ctrl + Shift + C` | `copyLink` |
| Fit everything | `Shift + 1` | `fit` |
| Zoom to selection | `Shift + 2` | `fitSel` |
| Minimap | `M` | `minimap` |
| Outline panel | `\` | `outline` |
| Daily log | `D` | `daily` |
| Tick to-do or follow-up (elsewhere: finish) | `Cmd/Ctrl + Enter` | `check` |
| Strikethrough | `Cmd/Ctrl + Shift + X` or `Cmd/Ctrl + Shift + S` | `strike` |
| Inline code | `Cmd/Ctrl + E` | `code` |
| Numbered list | `Cmd/Ctrl + Shift + 7` | `numbers` |
| Bullet list | `Cmd/Ctrl + Shift + 8` | `bullets` |
| To-do list | `Cmd/Ctrl + Shift + 9` | `todo` |
| Normal text | `Cmd/Ctrl + Alt + 0` | `body` |
| Heading 1 | `Cmd/Ctrl + Alt + 1` | `h1` |
| Heading 2 | `Cmd/Ctrl + Alt + 2` | `h2` |
| Heading 3 | `Cmd/Ctrl + Alt + 3` | `h3` |
| Clear formatting | `Cmd/Ctrl + \` | `clearFmt` |
| New note / search, extra keys | `T` / `/` | `note` / `find` |

### Your own keys

Press `?`, then **Choose your own keys…**, click an action and press the new key. Your keys are kept in this browser and work in every workspace.

To keep them in a file instead, choose **Save them as keys.json in this folder**, or write the file yourself next to `canvas.json`:

```json
{
  "preset": "simple",
  "wheel": "zoom",
  "drag": "select",
  "keys": {
    "frame": "F",
    "daily": ["Ctrl+J", "F4"],
    "save": ""
  }
}
```

- `preset` is `simple` or `all`; `wheel` is `pan` or `zoom`; `drag` is `select` or `pan`. Everything is optional.
- Give an action one key, a list of keys, or `""` for none. `Ctrl`, `Cmd` and `Mod` all mean Cmd on a Mac and Ctrl elsewhere.
- While a workspace with a `keys.json` is open, that file decides the keys. Changes you make in the app are written to it, and edits you make to the file are picked up when you return to the page.
- A file saved from the app lists every action name under `_actions`.
- Entries that can't work are skipped with a message: unknown names, keys the browser keeps for itself (such as `Ctrl + W`), and keys used twice. Cut, copy, paste and Esc are fixed.

### Typing shortcuts inside a note

| Type | Get |
|---|---|
| `/` at the start of a line | Menu of block types, today's date, time |
| `#`, `##`, `###` then space | Headings |
| `-` or `1.` then space | Bullet or numbered list |
| `[]` then space | To-do |
| `?` then space | Follow-up: something to ask or look into |
| `@name` | A person. Tab completes a name you have used before. |
| `>` then space | Quote |
| `---` then Enter | Divider |
| `**bold**`, `*italic*`, `` `code` ``, `~~strike~~` | Formatting |
| `#word` | Tags the note. Tab completes an existing tag. |

## Tabs and whiteboards

A workspace can have several tabs, for instance one for each chapter or side of a project. The first one, **Notes**, is the canvas you already have. Click **+** beside it in the top bar for another: an empty canvas of its own, with its own view and its own undo history. Type its name straight away and press Enter. Every tab takes notes, pictures and drawings alike.

- **Switch** with a click, with `Alt + 1` to `Alt + 9` for the first nine tabs, or with `Alt + ]` and `Alt + [` for the next and the previous one. The command palette finds a tab by its name, and Back returns to the tab you came from. Each tab stays where you left it.
- **Rename** a tab with a double-click: the name is typed in the tab itself. Enter keeps it, Esc leaves it as it was. The Notes tab can be renamed too.
- **Move** a tab by dragging it along the strip; the first tab stays first. Right-click a tab to duplicate, move or delete it. A deleted tab is copied to `backups/` first; **File → Restore a backup…** brings it back.
- **Move things to another tab**: right-click what you selected, then **More → Move to tab**, and pick a tab or **A new tab**. They land below what is already there and keep their ids, so links to them still arrive. Undo on the tab they left brings them back. Arrows to things that stayed behind are let go.
- The strip on the left edge holds the tools, and they work on every tab: select, hand, note, rectangle, ellipse, diamond, cylinder, arrow, line, pen, eraser and frame.
- **Shapes**: drag to draw, or click for a standard size, then type the label. Enter finishes, Shift + Enter starts a new line. Double-click a shape to change its label. A box drawn around other things goes underneath them.
- **Arrows**: start or end the drag on a note, picture, file or shape and that end is joined to it, and follows it when it moves. Drag an end of a selected arrow to join it somewhere else. Hold Cmd/Ctrl to leave an end free.
- **Pen** and **eraser** stay on until you press Esc. The eraser removes shapes, pen strokes, lines and arrows that are on top where you drag; notes, pictures and frames are left alone.
- **Clear this whiteboard…** empties the whiteboard you are on, after asking. It is the bin at the foot of the tool strip, in the File menu and in the tab's right-click menu, and only on whiteboard tabs: the Notes tab is never touched by it. Undo brings everything back.
- Select anything drawn to change its line colour, width, dashes, arrowheads or shape in the bar. The dot at the foot of the tool strip sets the colour and width for what you draw next.
- Copy and paste works between tabs. Search across workspaces, the command palette and links between canvases find things on every tab and switch to it. The outline, bookmarks and “Search this canvas” look at the tab you are on.

All tabs are saved in the same `canvas.json`. Older copies of the app (v1, or v2 from before tabs) open the file and show the Notes tab; v2 keeps the other tabs when it saves, v1 drops them.

## Sharing a whiteboard (beta)

Sharing is new and marked **beta** in the app: it has been tried between two computers that could reach each other directly, not yet across many kinds of network. The tag `v2.4` is the app as it was before sharing was added.

For talking something through with one other person. Both of you see and edit the same whiteboard, live, and it is gone when the session ends. The [welcome page](https://pantalok.github.io/akash/welcome.html) has a 100-second video of a whole session, from the invite to the end.

1. Open a workspace and click **Share**. The first time, you are asked for your name. A new tab, **Shared whiteboard**, opens, with an invite link and a QR code of it.
2. **Copy link** and send it to the other person, by text or chat. If they are next to you, they can point a phone camera at the QR code instead. They open it in their browser; there is nothing to install and they need no folder.
3. Their page shows a **reply code**. They send it back to you (**Send…** on a phone picks the app to send it with), you paste it in, and you are connected.

**Names.** Each of you is asked for a name once. It is the label on your pointer on the other person's screen. It is remembered in your own browser only and sent to nobody but the person you share with. Change it at the foot of the share panel; **Skip** leaves the labels at "Host" and "Guest".

**On a phone**, the person who joins gets a layout for a small screen: the tools are in a row along the bottom (swipe the row for more), undo and redo are at the top right, and the workspace buttons that mean nothing in a shared session are left out. One finger draws with the tool that is picked, or moves things with the arrow tool. Two fingers move and zoom the whiteboard.

On a phone, the page is paused while its owner is in another app, for instance to send you the reply code. So the connection is made when they are back on the whiteboard page: paste the code and wait, it connects by itself. The same goes for a pause in the middle of a session: your side says it is waiting, and carries on when they return. After five minutes of silence the session treats them as gone.

Your own workspaces use the same kind of layout in a narrow window: one row at the top, the tools along the bottom, and the Outline opens over the canvas.

Then both of you can draw, write notes, paste pictures, move and delete things. You see where the other person is pointing.

**Add a demo whiteboard**, in the share panel while the whiteboard is still empty, puts a few made-up things on it to try together: a welcome note, a list of things to try, a small plan to fill in, a diagram and a game of tic-tac-toe. Undo takes it away again.

### Chat, voice and screen

Once you are connected, three buttons appear next to **Share**. They are there only while the other person is connected.

- **Chat.** A panel for messages between the two of you. Enter sends, Shift+Enter makes a new line, and code keeps its line breaks. Messages are plain text: a web address can be read and copied, not clicked. A number on the button counts what you have not read. The messages are gone when the session ends.
- **Microphone.** Click it to talk; the browser asks for permission the first time. The other person is asked first (**Listen** or **Not now**); nothing is played on their side until they say yes, once per connection. They click their own microphone to talk back. Click again to turn it off, which lets go of the microphone. If a phone shows **Tap to hear**, tap it: some browsers play sound only after a tap.
- **Screen.** Click it and pick a window, a browser tab or the whole screen in the browser's own picker. The other person is asked every time (**Show** or **Not now**) and sees nothing until they say yes; then it opens in a panel over the whiteboard that they can drag, make larger, open full screen or hide. If they said not now, the offer stays next to their buttons. Click the button again, or use the browser's own **Stop sharing**, to stop. Both of you can show a screen at the same time. A phone can watch a screen but cannot show its own.

**A session is closed off.** While it is on, nothing on the shared whiteboard or in the chat opens another page: links in notes are shown but a click does nothing, on both sides. A microphone and a screen are the only things that reach beyond the whiteboard, and each needs a yes from the person who turns it on (the browser's own prompt) and from the person who receives it.

Sound and screen go the same way as the whiteboard: directly between the two browsers, encrypted, with no server in between, and nothing is recorded. Everything is switched off when the session ends or the other person leaves. On a phone, sound stops while its owner is in another app or the screen is locked.

The tag `v2.5` is the app as it was before chat, voice and screen were added.

- **It is not kept.** The shared whiteboard is never written to `canvas.json`, and its pictures stay in memory. When you end the session it is erased on both screens. If the other person closes their tab, their copy is gone; yours stays until you end the session, and **New invite** lets them back in. Closing your own tab ends it for both.
- **Keep a copy** when you end the session, if you want it after all: the whiteboard becomes a normal tab in your workspace. The other person never keeps one.
- **Who can get in:** only someone who has the link, and only one person. The link works once, and for 10 minutes: an invite nobody used is replaced by a new one in the share panel. **New link** makes a fresh one at any time. A reply code that answers an older link is refused, and says so; the person who opened an old link is told to ask for a new one. Anyone who can read the message you sent the link in could use it first, so send it the way you would send anything private.
- **Other tabs are not shared.** Only the Shared whiteboard tab. Copy things into it to show them. Attached files and links to other canvases are not sent.
- **When it won't connect:** first make sure the other person has the whiteboard page on screen. If it still does not connect after five minutes, a network is in the way: the two browsers connect directly, and some company, hotel and mobile networks do not allow that. There is no relay server to fall back on. Try another network (a phone hotspot often works).
- **Copy debug info**, at the foot of the share panel on both sides, copies a short technical report for when sharing does not work: the browser, the connection states, which kinds of route were tried and a diary of what happened. It contains kinds of address (for example "ipv4 public"), never the addresses themselves, and no codes or whiteboard content.
- **What the other person can and cannot do.** They can add, change and delete anything on the shared whiteboard, send chat messages, and turn on their own microphone and screen. They cannot reach your folder, your other tabs or other workspaces, and they cannot turn on your microphone or screen. Everything their browser sends is rebuilt before it is used: only known kinds of item with the expected kinds of value get through, note text is cleaned when it is drawn, names and chat are shown as plain text, and the page's security policy does not run scripts that are not part of the app. A picture is only sent out if you put it on the shared whiteboard yourself, so a file cannot be asked for by its name. Pictures that arrive must be real PNG, JPEG, GIF or WebP files (SVG pictures are not passed on), and with **Keep a copy** they never replace a file that is already in your folder.
- **Safety number.** Once connected, the share panel on both sides shows a 30-digit number worked out from the two one-time certificates of the connection. If you are talking to each other, compare it: the same number on both screens means nobody is sitting in between. Each connection has a different one.
- **View only.** In the share panel, untick **… can edit** to let the other person only look. Your own changes still reach them; theirs are put back on their screen and are refused on yours. Chat, voice and screen go on as before.
- **Saved point.** The share panel keeps one copy of the shared whiteboard: it is saved when someone connects and when you switch editing back on, and **Save now** replaces it. **Restore** puts the whiteboard back to it on both screens, for when something was erased or drawn over. Undo takes a restore back.
- **What remains.** The other person's browser learns your public IP address, as in any direct call, and so does anyone who sees the invite link or the reply code. Whoever is in the session can copy or photograph what is on it. Links in the chat and on the shared whiteboard cannot be clicked during a session, but an address can still be copied and opened by hand. The checks above were written for this app and have had no outside review.
- If both of you change the same note or shape at the same moment, the later change wins. Undo also takes back what the other person did since your last step.
- Works in current Chrome, Edge, Firefox and Safari for the person who joins; the person who starts needs Chrome or Edge, as for the rest of the app. Tested between two Chrome windows on one computer, between a Mac and a Windows computer, and with the Safari engine as the one who joins; a phone-sized screen with touch was tried in Chrome's phone mode, not yet on many real phones. Chat, voice and screen were tested with a simulated microphone and screen, in Chrome on both sides and with the Safari engine as the one who listens and watches.
- The invite link and the reply code are short (about 200 characters) because they hold only what differs from one session to the next: a one-time name and password, the fingerprint of a one-time certificate and the addresses the browser can be reached at. The page writes the rest back in on the other side. A browser whose connection details look unusual gets the older, longer form instead, and both forms are accepted. A QR code is shown when the link is short enough for one.

## Tag and format bar

Selecting a note shows a bar for tags, fonts and colors. If the Mac Dock or the Windows taskbar covers it, click the up/down arrow at its right end to move it to the top, or press `?` and set **Tag and format bar** to **Top**. The choice is remembered in this browser.

## Long notes

Pasting a long text shapes the note to your screen: a comfortable column first, then a wider one, then two or three columns. If it still can't fit, it becomes a screen-high page: scroll over it to read.

- Right-click a note and choose **More**, then **Best fit for reading**, to do the same for any note, for example tall ones from v1.
- Right-click, choose **More** and pick 1, 2 or 3 **Columns** to choose yourself.
- A size you set by hand is kept.

## Follow-ups, people and marks on images

Things you want to ask or look into later are collected in one list, wherever you wrote them.

**Mark something to follow up**

| What | How |
|---|---|
| One line of a note | Start the line with `?` and a space. Or select lines and click **?** in the bar, or type `/` and pick Follow-up. |
| A whole note or image | Right-click it and choose **Follow up** (this adds the tag `followup`). |
| Part of an image | Double-click the image and drag a box, pen line or arrow over the part that is unclear, then type your question. |
| Finish one | Click its **?**. It turns into a tick and fades, and stays where it is as a record. |

**Say who to ask**

- Type `@Sarah` anywhere in a line. Names you have used before are suggested; press `Tab` to accept. A name applies to the line it is on.
- For an image or a whole note, add `@Sarah` in the tag bar. The older `1:1/sarah` tags count as the same person.
- In the question of a mark on an image, write `@Raj`.

**Find them again**

- Open the Outline and choose **Follow-ups**. Group **By person**, **By meeting** (the frame each one is in) or **By date**. **All workspaces** looks in every workspace you have opened; **Done too** brings back finished ones.
- Click a row to go to the exact line or mark; it is ringed for a moment. Marks show a thumbnail of the marked part.
- Click any `@name` on the canvas, or the arrow beside a name in the list, to see only that person. Useful before a 1:1.
- In search: `@sarah` finds everything that names her, `followup:open` finds everything still open, and they combine: `@sarah followup:open`.

**Marks on images**

- Tools: Box, Highlight, Pen, Arrow and Pin. Highlight lays a see-through yellow band over text or an area in the picture; it starts as a plain note, and **Follow up** turns it into a question. Each mark gets a number, shown on the picture and in the list beside it.
- A mark is a follow-up unless you switch **Follow up** off; then it is only a label.
- Each image has a name (`image-1`, …) shown above it; click the name at the top of the list of marks to change it.
- Marks are saved in `canvas.json` beside the picture. The image file itself is never changed, and marks stay in place when you resize the image.

## Working with a local AI agent

The app talks to no AI itself. It writes files that an agent running on your own computer can read, so the agent can follow your work and help in the background. They are in the `agent/` folder of the workspace, next to `canvas.json`, and are rewritten a few seconds after each change.

| File | What is in it |
|---|---|
| `agent/README.md` | The instructions for the agent: what each file is, and how to answer. Point your agent at this first. |
| `agent/inbox.md` | Everything that waits for the agent, in full: standing instructions, requests and notes that say `@agent`, each with the text and pictures it is about. |
| `agent/brief.md` | The short version: open requests, what was handed to the agent, open follow-ups, open actions and to-dos, the images and their marks, what changed lately, today's log. |
| `agent/workspace.json` | Everything as data: notes as Markdown, images, files, frames, shapes and arrows, every task with its priority, due date and people, and the daily log. |
| `agent/events/DATE.jsonl` | One line per change, in order: something added, changed or removed, a mark drawn, a task opened or done, something handed over. |
| `agent/marked/NAME.jpg` | Each image that has marks, with the marks and their numbers drawn in, for a model that looks at pictures. |
| `agent/replies.jsonl` | Written by the agent. Each line becomes a note beside what it answers, or ticks a task off. |
| `agent/build.json` | Written by the agent. A plan for a whole canvas: frames, notes, tables and images, which the app lays out. See **Letting the agent build a canvas** below. |
| `agent/canvas-format.md` | What `canvas.json` holds, field by field, and how an agent changes it safely. See **Letting the agent change the canvas itself** below. |
| `agent/notes.md` | The agent's own notebook, to remember things between runs. The app never touches it. |

**Names for images.** Every image gets a name that no other image has: `image-1`, `image-2` and so on. It is shown above the picture, found by search, and is how the files above refer to it. Right-click an image and choose **Rename…** to give it a better one. A box, highlight, pen line, arrow or pin drawn on an image is saved with the image it is on, its number, what you wrote and the part of the picture it covers, in fractions and in pixels.

**You just work; the folder says the rest.** You never have to select or point at anything for the agent. Give it the workspace folder and it has what it needs: what you wrote, where, what lies beside it, what you drew on which picture, and what changed since it last looked.

When you do want to tell it something, write it on the canvas like anything else:

| What you write | What the agent gets |
|---|---|
| A note that says `@agent` (right-click empty space → **Note for the agent**, or type `@agent` in any note) | The whole note as an instruction, with what is around it: everything in the same frame, or else the closest notes and images. |
| `@agent` in a to-do, a follow-up line, the text of a mark on an image, or a line of the daily log | That one line, with the note or image it is in. |
| A note tagged `agent-rules` (`Cmd/Ctrl + K` → **New standing instructions for the agent**) | Standing instructions, followed every time something changes: for example "summarise each new meeting note and list what is overdue". |

All of it is written out in full in `agent/inbox.md`, so that one file is enough to act on. In the Outline, **Follow-ups → By person** shows what you are waiting for under @Agent.

**Letting the agent watch.** `tools/akash-watch.sh` watches one workspace folder and starts the agent whenever you changed something and there is something for it to do:

```
sh tools/akash-watch.sh /path/to/workspace
```

- It waits until you have stopped changing things for 45 seconds, runs one agent at a time, and does not start again because of the agent's own answers.
- By default it runs Claude Code, allowed to read the folder, to write inside `agent/`, and to add pictures and files for a canvas it builds to `images/` and `files/`. For Devin or another agent, set `AKASH_AGENT` to the command that takes the prompt as its last argument; the comments at the top of the script show how.
- Without the script, start your agent in the workspace folder and tell it: "read agent/README.md and do what agent/inbox.md asks". The app also puts a short `CLAUDE.md` and `AGENTS.md` in the workspace folder once, which Claude Code and Devin read by themselves and which say the same. Files with those names that are already there are left alone, and if you delete them they are not written again.

**Pointing at things, when you want to.** Select notes or images, right-click and choose **Ask the agent about this…**, and fill in what to do and the context. The request is numbered (`ask-1`, …) and names exactly what you selected. **Save and copy prompt** also copies it as a message to paste into an agent by hand.

**What comes back.** The agent appends a line to `agent/replies.jsonl`, for example `{"id": "1", "re": "image-3", "note": "…", "done": true}`. Within about 15 seconds its note appears beside that item, tagged `from-agent`, and the task is ticked. Undo takes it back. Search `#from-agent` to see everything it wrote.

- In a background run the agent writes only `replies.jsonl`, `notes.md` and, when it builds a canvas, `build.json`. It changes `canvas.json` only when you ask it to: see below.
**Letting the agent build a canvas.** A reply is one note. For a whole canvas (a cheat sheet, a summary of a pile of documents, a page per topic) the agent writes a plan, `agent/build.json`, and puts its pictures into `images/`. The plan says what belongs together; the app places it, measuring every note in the fonts on your screen, so nothing overlaps and the agent never guesses a size.

```json
{ "id": "cheatsheets-1",
  "tabs": [ { "name": "Cheat sheets", "replace": true, "layout": { "col": [
    { "note": "# Cheat sheets\nShortcuts worth remembering.", "width": 420 },
    { "row": [
      { "frame": "Finder", "color": "sky", "in": { "col": [
        { "note": "| Keys | What it does |\n| --- | --- |\n| **⌥⌘C** | Copy the path |", "width": "auto" },
        { "image": "finder-path.png", "width": 420, "caption": "Where the path bar is" } ] } },
      { "frame": "Terminal", "color": "sage", "in": { "noteFile": "agent/build/terminal.md", "width": 640 } }
    ], "gap": 48 } ] } } ] }
```

| In a layout | What it makes |
|---|---|
| `row`, `col`, `grid` (with `cols`) | Things side by side, under each other, or in columns. `gap` sets the space between them. |
| `frame`, with `color` and `in` | A titled, coloured area around what is inside. Frames are the table of contents in the Outline. |
| `note` or `noteFile` | A note from Markdown, written in the plan or kept in a file of the workspace. `width` in pixels or `"auto"`, `color`, `tags`. |
| `image` | A picture from `images/`, with `width`, `caption` and `name`. |
| `file` | A file from `files/`. |
| `space` | Empty room. |

- **A new workspace.** The agent makes a folder with `agent/build.json` and `images/`, and you open that folder in Ak@sh: the canvas is built as it opens, and `canvas.json` is written from then on. To have an agent make one, give it the section "Building a canvas" of `agent/README.md` from any workspace (the same text is in `js/agent.js`).
- **In a workspace you already use.** `name` picks a tab, or makes a new one. What a plan builds is added below what is there; nothing of yours is moved or removed.
- **A new version.** A plan is used once, by its `id`. A plan with a new `id` and `"replace": true` takes away what earlier plans built on that tab and puts the new version in the same place, so a canvas made from a file can be made again when the file changes. Notes you added yourself stay; changes you made inside built notes do not. Undo brings the old version back.
- The plan is read when the folder is opened, and within about 15 seconds while it is open. What was made, and what could not be (a picture that is not there, an entry the app did not understand), is written to `agent/events/` as `build-used`.
- Notes understand Markdown tables, in a plan, in a reply and when you paste: rows written as `| a | b |` with a `| --- | --- |` line under the headings.

**The app from the web, the agent on your computer.** The app at <https://pantalok.github.io/akash/> is only a page. It has no server and no API, and the agent never talks to it: the two meet in the folder. The agent runs on your computer and writes ordinary files into a folder on your disk. When you open that folder, the page reads them through the browser's folder access, the same way it reads your notes, and nothing is sent anywhere. So it makes no difference whether the page came from the web or from `index.html` on disk.

To get a canvas from a prompt:

1. Start your agent in a terminal (Claude Code, Devin or another one) and say what to build and where, for example:

   ```
   Build an Ak@sh canvas from ~/notes/trip.md in the new folder ~/canvases/trip.
   The format is the section "Building a canvas" in
   https://raw.githubusercontent.com/pantalok/akash/main/js/agent.js
   Write agent/build.json, put pictures into images/, and do not write canvas.json.
   ```

2. In the app press `Cmd/Ctrl + O` and choose that folder. The canvas is built as it opens.
3. To change it, ask the agent again. It writes the plan with a new `id` and `"replace": true`, and the open canvas shows the new version within about 15 seconds.

If the canvas stays empty, look into the folder. Within a second or two of opening, the app writes `agent/README.md` there; when that file is missing, the page is an older release (reload it) or **Files for an AI agent** is off (press `?`). When it is there, the `build-used` line in `agent/events/` says what went wrong. A plan that was not used is still waiting: open the folder again and it is built.

**Letting the agent change the canvas itself.** Replies and plans only add. To change what is already there (rewrite or move a note, set a priority or due date, rename a frame, join two things with an arrow, mark a picture, add to the daily log) an agent changes `canvas.json`. [`canvas-format.md`](canvas-format.md) describes the file field by field; the app also writes it into each workspace as `agent/canvas-format.md`.

- **The agent may leave the hard parts out.** A note can give its text as `"markdown"` with no height, an image no size, an arrow only what it joins (`fromId`, `toId`), anything no position. When the folder is opened the app converts, measures and places what is missing and saves the complete form. Everything the app wrote itself is complete already and is not touched, so nothing changes in how you work.
- **While the folder is open.** The app looks at `canvas.json` about every 15 seconds. If you have no unsaved change, it shows the new version. If you do, it asks which version to keep, as it does for a synced drive, and puts the other into `backups/`. The agent is told to copy `canvas.json` into `backups/` before it changes anything.
- **When to use which.** Replies and plans are safe while you write, so background runs (`tools/akash-watch.sh`) use only those. Changing `canvas.json` is for when you ask an agent for such a change.

- To stop writing the files, press `?` and set **Files for an AI agent** to **Off**. Plans and replies are then not read either. An `agent/` folder that exists is left as it is; delete it if you don't want it.
- A shared whiteboard is never written to these files.

## Disk space

- **Pasted pictures are stored smaller.** A screenshot arrives as a PNG and is stored as WebP with every pixel kept, usually at a fraction of the size. Press `?` and change **Pasted pictures** to store them smallest (a photo may lose a little) or exactly as they arrive, for example when another program that reads the folder can't open WebP. JPEG, GIF and SVG files are kept as they are.
- **The same picture is stored once.** Pasting a picture that is already in the workspace adds another image on the canvas that uses the same file.
- **File → Free up space…** deletes the files in `images/` and `files/` that nothing uses any more, and stores the PNG pictures you already have again as WebP. It says how much there is before it does anything. A file that one of the daily backups still names is left alone, so every backup can be restored whole; run it again two weeks later and those go too.

## Tracking work

- **To-dos** inside notes are collected in the Outline (top-left button), under Actions. Tick them there or on the note.
- **Action items**: right-click a note and choose **Mark as action**. Tags `p1`, `p2`, `p3` set priority, `1:1/name` sets the owner, `done` closes it.
- **Due dates**: right-click and choose **Set due date**, or use a tag such as `due:fri`, `due:+3d` or `due:2026-12-25`.
- **Daily log**: a tab in the Outline. Unfinished entries carry over from the last day you logged. Add `#followup` to keep an entry in view.
- **Frames** tab: named frames act as the table of contents.

## Search

`Cmd/Ctrl + F` searches this canvas, `Cmd/Ctrl + Shift + F` searches every workspace you have opened. Words are combined with AND.

| Filter | Finds |
|---|---|
| `#tag` | Items with that tag |
| `"exact phrase"`, `-word` | Phrase, exclusion |
| `todo:open`, `todo:done` | Notes with open or finished to-dos |
| `followup:open`, `followup:done` | Notes and images with follow-ups |
| `@name` | Everything that names that person |
| `action:open`, `action:done` | Action items |
| `due:overdue`, `due:today`, `due:week` | By due date |
| `type:note`, `type:image`, `type:file`, `type:frame` | By type |
| `recent:7d`, `after:2026-01-31`, `before:2026-02-28` | By date edited |
| `pinned:yes` | Bookmarks |
| `/pattern/` | Regular expression |

After a browser restart Chrome may forget access to other folders. Search then shows a "Reconnect" row for each; click it to refresh that workspace.

## Privacy and safety

- Notes, images and files stay in the folder you picked. The page's security policy blocks it from loading from or posting to any site, without exception: the typefaces are part of the app (in `fonts/`, with their licences).
- **Share** is the only thing that sends content out, and only while a session you started is on. The shared whiteboard goes straight to the other person's browser, encrypted; it does not pass through a server. To let the two browsers find each other, each asks a public address-lookup (STUN) server run by Google for its own internet address: that server sees the two IP addresses and nothing of the whiteboard. Your other tabs, notes and files are never sent.
- What arrives from the other person in a shared session is rebuilt and cleaned before it is used; see **What the other person can and cannot do** under [Sharing a whiteboard](#sharing-a-whiteboard-beta).
- Sharing is switched off when the page is shown inside another site's frame.
- Text you paste, or a `canvas.json` you got from somewhere else, is cleaned before it is shown: scripts, forms, embedded pages, remote images and layout tricks are removed.
- Attached files: PDFs, plain text and common images open in a new tab. Anything else, such as a saved web page or an SVG, is downloaded instead of opened, because opened from here it would run as part of this app and could read your folders.
- The `agent/` folder is written into your own workspace folder and nowhere else. What an agent on your computer does with it is up to that agent: the app sends nothing to it and only reads `agent/replies.jsonl`, whose text is cleaned like any pasted text.
- **Without a folder:** choose **Start without a folder** and the workspace is kept in this browser's private storage, on this device only. Clearing the browser's data deletes it. Click the workspace name and choose **Copy to a folder…** to take a copy that opens as a normal workspace; browsers that can't write to folders download it as a `.zip` instead.
- Undo history keeps up to 100 steps, fewer on very large canvases so it stays within about 100 MB of memory.

## Coming from v1

The previous version is the git tag `v1`. v2 reads your existing workspaces as they are. It also adds a `backups/` folder to each workspace (one copy per day, newest 14 kept).

**Going back to v1:** v1 still opens files saved by v2, but shows to-dos without their checkboxes, ignores frame names and shows only the Notes tab. Avoid having the same workspace open in both at once: v2 notices outside changes and asks, v1 silently overwrites.

| v1 | v2 |
|---|---|
| Wheel zooms, dragging empty space pans | Wheel pans, pinch or Cmd/Ctrl + wheel zooms, dragging selects. Press `?` to switch either one back. |
| Hold Space to select an area | Hold Space and drag to pan |
| Clicking an item moves the view to it | Clicking only selects |
| Right-click creates a note | Right-click opens a menu |
| Cmd/Ctrl + K switches workspace | Opens a palette with workspaces, notes and commands |
| Esc twice to stop editing | Esc once |
| Moving a frame leaves its contents behind | Contents move with it (Cmd/Ctrl + drag moves the frame alone) |
| Resizing a frame stretches its contents | Contents stay as they are (Alt/Option + drag stretches them) |
| Clear-canvas button in the top bar | In the File menu, with a confirmation |

## Files in a workspace

`canvas.json` (everything you wrote), `keys.json` (your shortcuts, optional), `images/`, `files/`, `backups/`, and `agent/`, `CLAUDE.md` and `AGENTS.md` (a copy of what you wrote in a form an AI agent can read, and two pointers to it; see [Working with a local AI agent](#working-with-a-local-ai-agent)).

## The code

No build step and nothing to install. `index.html` holds the page and loads the rest with relative paths, so it works the same from GitHub Pages, any other web folder, or straight from disk.

| File | What is in it |
|---|---|
| `index.html` | The page layout |
| `welcome.html`, `media/` | The introduction page with the two videos |
| `css/app.css` | All styling |
| `css/fonts.css`, `fonts/` | The three typefaces and their licences (SIL Open Font License) |
| `js/core.js` | Settings, dialogs, saving, workspaces, history |
| `js/data.js` | Search index, links, HTML and Markdown, to-dos, tags, people, follow-ups |
| `js/canvas.js` | Pan, zoom, drawing items, toolbar, locks, undo |
| `js/editor.js` | The note editor |
| `js/input.js` | Commands, keys, mouse, clipboard, files, image marks, menus |
| `js/board.js` | Tabs, shapes, arrows, pen strokes and the drawing tools |
| `js/share.js` | Sharing a whiteboard with one other person |
| `js/sample.js` | The example workspaces behind "See an example", and the demo whiteboard for sharing |
| `js/agent.js` | Names for images, and the `agent/` folder: manifest, brief, inbox, events, marked images, replies |
| `js/build.js` | Canvases an agent builds: turns the plan in `agent/build.json` into frames, notes and images, and completes a `canvas.json` an agent wrote |
| `canvas-format.md` | The description of `canvas.json` for agents (a copy of the text in `js/build.js`) |
| `tools/akash-watch.sh` | Optional: watches a workspace folder and starts your AI agent when there is something for it |
| `js/panels.js` | Outline, daily log, search, tour, start-up |

The eleven scripts are plain scripts loaded in that order, and they share their top-level names. `index.html` loads them with a `?v=` marker that is changed with every release, so a browser never runs a new page with old cached scripts. The page itself may still be an old copy for about ten minutes after an update; a hard refresh (`Ctrl+Shift+R`, `Cmd+Shift+R` on Mac) loads the new one at once.
