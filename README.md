# Ak@sh

A private canvas for notes, images, to-dos and files. Open <https://pantalok.github.io/akash/> in Chrome or Edge (Mac, Windows or Linux), or open `index.html` from disk, and pick a folder. Your notes stay in that folder. The page's security policy blocks it from sending data anywhere; the only outside request is for Google Fonts.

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
| View image full size | Double-click image |
| Rename frame | Double-click its title |
| Open link while writing | Cmd/Ctrl + click |
| Menu | Right-click |

### Tools

| Action | Keys |
|---|---|
| Select tool | `V` |
| Hand tool (drag to pan) | `H` |
| New note at the pointer | `N` or `T` |
| Draw a frame | `F` |

### Edit

| Action | Keys |
|---|---|
| Undo | `Cmd/Ctrl + Z` |
| Redo | `Cmd/Ctrl + Shift + Z` or `Cmd/Ctrl + Y` |
| Cut | `Cmd/Ctrl + X` |
| Copy | `Cmd/Ctrl + C` |
| Paste at the pointer (text, images, files, items) | `Cmd/Ctrl + V` |
| Duplicate | `Cmd/Ctrl + D` |
| Delete | `Delete` or `Backspace` |
| Select all | `Cmd/Ctrl + A` |
| Edit note / name frame / open file | `Enter` or `F2` |
| Open the right-click menu | `Menu` key or `Shift + F10` |
| Nudge (Shift = 10×). Nothing selected: pan | `Arrow keys` |
| Bring to front | `]` |
| Send to back | `[` |
| Frame the selection | `Cmd/Ctrl + Alt + G` |
| Lock | `Cmd/Ctrl + Shift + L` |

### Organize

| Action | Keys |
|---|---|
| Edit tags | `#` |
| Mark as action item | `A` |
| Mark action done | `Cmd/Ctrl + Enter` |
| Set due date… | `Shift + D` |
| Bookmark | `P` |
| Best fit for reading (long notes) | `Shift + F` |
| Collapse / expand note | `C` |
| Copy link to item (paste in any workspace) | `Cmd/Ctrl + Shift + C` |

### View

| Action | Keys |
|---|---|
| Zoom in | `Cmd/Ctrl + =` |
| Zoom out | `Cmd/Ctrl + -` |
| Zoom to 100% | `Cmd/Ctrl + 0` |
| Fit everything | `Shift + 1` |
| Zoom to selection | `Shift + 2` |
| Minimap | `M` |
| Outline panel | `\` |
| Daily log | `D` |

### Find & go

| Action | Keys |
|---|---|
| Command palette / jump to anything | `Cmd/Ctrl + K` |
| Search this canvas | `Cmd/Ctrl + F` or `/` |
| Search all workspaces | `Cmd/Ctrl + Shift + F` |
| Back | `Alt + ←` |
| Forward | `Alt + →` |
| Open or create a workspace folder… | `Cmd/Ctrl + O` |
| Shortcuts & settings | `?` |

### File

| Action | Keys |
|---|---|
| Save now (it also saves by itself) | `Cmd/Ctrl + S` |

### Writing

| Action | Keys |
|---|---|
| Finish editing | `Esc` |
| New line inside a bullet | `Shift + Enter` |
| Indent | `Tab` |
| Outdent | `Shift + Tab` |
| Move line up | `Alt + Shift + ↑`, on Windows also `Alt + ↑` |
| Move line down | `Alt + Shift + ↓`, on Windows also `Alt + ↓` |
| Tick to-do (elsewhere: finish) | `Cmd/Ctrl + Enter` |
| Bold | `Cmd/Ctrl + B` |
| Italic | `Cmd/Ctrl + I` |
| Underline | `Cmd/Ctrl + U` |
| Strikethrough | `Cmd/Ctrl + Shift + X` or `Cmd/Ctrl + Shift + S` |
| Inline code | `Cmd/Ctrl + E` |
| Link | `Cmd/Ctrl + K` |
| Numbered list | `Cmd/Ctrl + Shift + 7` |
| Bullet list | `Cmd/Ctrl + Shift + 8` |
| To-do list | `Cmd/Ctrl + Shift + 9` |
| Normal text | `Cmd/Ctrl + Alt + 0` |
| Heading 1 | `Cmd/Ctrl + Alt + 1` |
| Heading 2 | `Cmd/Ctrl + Alt + 2` |
| Heading 3 | `Cmd/Ctrl + Alt + 3` |
| Clear formatting | `Cmd/Ctrl + \` |
| Paste without formatting | `Cmd/Ctrl + Shift + V` |

### Typing shortcuts inside a note

| Type | Get |
|---|---|
| `/` at the start of a line | Menu of block types, today's date, time |
| `#`, `##`, `###` then space | Headings |
| `-` or `1.` then space | Bullet or numbered list |
| `[]` then space | To-do |
| `>` then space | Quote |
| `---` then Enter | Divider |
| `**bold**`, `*italic*`, `` `code` ``, `~~strike~~` | Formatting |
| `#word` | Tags the note. Tab completes an existing tag. |

## Long notes

Pasting a long text shapes the note to your screen: a comfortable column first, then a wider one, then two or three columns. If it still can't fit, it becomes a screen-high page: scroll over it to read.

- `Shift + F` does the same for any selected note, for example tall ones from v1.
- Right-click a note and pick 1, 2 or 3 **Columns** to choose yourself.
- A size you set by hand is kept.

## Tracking work

- **To-dos** inside notes are collected in the Outline (`\`), under Actions. Tick them there or on the note.
- **Action items**: press `A`. Tags `p1`, `p2`, `p3` set priority, `1:1/name` sets the owner, `done` closes it.
- **Due dates**: press `Shift + D`, or use a tag such as `due:fri`, `due:+3d` or `due:2026-12-25`.
- **Daily log**: press `D`. Unfinished entries carry over from the last day you logged. Add `#followup` to keep an entry in view.
- **Frames** tab: named frames act as the table of contents.

## Search

`Cmd/Ctrl + F` searches this canvas, `Cmd/Ctrl + Shift + F` searches every workspace you have opened. Words are combined with AND.

| Filter | Finds |
|---|---|
| `#tag` | Items with that tag |
| `"exact phrase"`, `-word` | Phrase, exclusion |
| `todo:open`, `todo:done` | Notes with open or finished to-dos |
| `action:open`, `action:done` | Action items |
| `due:overdue`, `due:today`, `due:week` | By due date |
| `type:note`, `type:image`, `type:file`, `type:frame` | By type |
| `recent:7d`, `after:2026-01-31`, `before:2026-02-28` | By date edited |
| `pinned:yes` | Bookmarks |
| `/pattern/` | Regular expression |

After a browser restart Chrome may forget access to other folders. Search then shows a "Reconnect" row for each; click it to refresh that workspace.

## Files in a workspace

`canvas.json` (everything you wrote), `images/`, `files/`, `backups/`.
