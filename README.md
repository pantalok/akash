# Ak@sh

A private canvas for notes, images, to-dos and files. Open <https://pantalok.github.io/akash/> in Chrome or Edge (Mac, Windows or Linux), or open `index.html` from disk (keep the `css` and `js` folders beside it), and pick a folder. Your notes stay in that folder. The page's security policy blocks it from sending data anywhere; the only outside request is for Google Fonts.

## See it first

**[Watch the 85-second tour](https://pantalok.github.io/akash/welcome.html)**, or open the app and click **See an example**: it builds a made-up week of notes in your browser, with nothing to set up and nothing uploaded.

| | |
|---|---|
| ![Write a note](media/loop-1-note.gif)<br>**Write a note.** Press `N`. Start a line with `?` for a question, add `@name` for who to ask. | ![Mark a picture](media/loop-2-mark.gif)<br>**Paste a picture, mark what is unclear.** Double-click it and box the part you did not get. |
| ![Link workspaces](media/loop-3-link.gif)<br>**One workspace per topic.** A link on one canvas jumps to a note on another. | ![Park it](media/loop-4-park.gif)<br>**Park it for later**, with a link back to where it came from. |
| ![Follow-ups](media/loop-5-follow-ups.gif)<br>**Everything you asked, by person**, from every workspace. | ![Search](media/loop-6-search.gif)<br>**Find anything.** `Ctrl + Shift + F` searches every workspace by word, `#tag` or `@name`. |

The previous version is the git tag `v1`.

v2 reads your existing workspaces as they are. It also adds a `backups/` folder to each workspace (one copy per day, newest 14 kept).

**Going back to v1:** v1 still opens files saved by v2, but shows to-dos without their checkboxes and ignores frame names. Avoid having the same workspace open in both at once: v2 notices outside changes and asks, v1 silently overwrites.

## What is different from v1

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
| Clear-canvas button in the top bar | In the Tidy menu, with a confirmation |

## Keyboard and mouse

Press `?` in the app for this list. `Cmd/Ctrl` means Cmd on a Mac and Ctrl on Windows or Linux; the app shows the right one for your computer.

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
| Zoom to 100% | `Cmd/Ctrl + 0` |
| Command palette / jump to anything | `Cmd/Ctrl + K` |
| Search this canvas | `Cmd/Ctrl + F` |
| Search all workspaces | `Cmd/Ctrl + Shift + F` |
| Back | `Alt + ←` |
| Forward | `Alt + →` |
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

## Tag and format bar

Selecting a note shows a bar for tags, fonts and colors. If the Mac Dock or the Windows taskbar covers it, click the up/down arrow at its right end to move it to the top, or press `?` and set **Tag and format bar** to **Top**. The choice is remembered in this browser.

## Long notes

Pasting a long text shapes the note to your screen: a comfortable column first, then a wider one, then two or three columns. If it still can't fit, it becomes a screen-high page: scroll over it to read.

- Right-click a note and choose **Best fit for reading** to do the same for any note, for example tall ones from v1.
- Right-click and pick 1, 2 or 3 **Columns** to choose yourself.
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
- Marks are saved in `canvas.json` beside the picture. The image file itself is never changed, and marks stay in place when you resize the image.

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

- Notes, images and files stay in the folder you picked. The page's security policy blocks it from contacting any site; the one exception is Google Fonts, which supplies the typefaces.
- Text you paste, or a `canvas.json` you got from somewhere else, is cleaned before it is shown: scripts, forms, embedded pages, remote images and layout tricks are removed.
- Attached files: PDFs, plain text and common images open in a new tab. Anything else, such as a saved web page or an SVG, is downloaded instead of opened, because opened from here it would run as part of this app and could read your folders.
- Undo history keeps up to 100 steps, fewer on very large canvases so it stays within about 100 MB of memory.

## Files in a workspace

`canvas.json` (everything you wrote), `keys.json` (your shortcuts, optional), `images/`, `files/`, `backups/`.

## The code

No build step and nothing to install. `index.html` holds the page and loads the rest with relative paths, so it works the same from GitHub Pages, any other web folder, or straight from disk.

| File | What is in it |
|---|---|
| `index.html` | The page layout |
| `welcome.html`, `media/` | The introduction page with the tour video and short loops |
| `css/app.css` | All styling |
| `js/core.js` | Settings, dialogs, saving, workspaces, history |
| `js/data.js` | Search index, links, HTML and Markdown, to-dos, tags, people, follow-ups |
| `js/canvas.js` | Pan, zoom, drawing items, toolbar, locks, undo |
| `js/editor.js` | The note editor |
| `js/input.js` | Commands, keys, mouse, clipboard, files, image marks, menus |
| `js/sample.js` | The example workspaces behind "See an example" |
| `js/panels.js` | Outline, daily log, search, tour, start-up |

The seven scripts are plain scripts loaded in that order, and they share their top-level names. After an update, the browser may keep old copies of some files for about ten minutes; a hard refresh (`Ctrl+Shift+R`, `Cmd+Shift+R` on Mac) loads the new ones at once.
