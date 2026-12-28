# The canvas file

`canvas.json` in a workspace folder is the whole canvas: every tab, every item on it, and the daily log. Ak@sh reads it when the folder is opened and writes it again after every change. This file describes it so that an AI agent can read and change a canvas directly.

There are three ways for an agent to change a canvas. Use the first one that can do the job.

| Way | Use it for | Safe while the owner is working |
|---|---|---|
| `agent/replies.jsonl` | Answering: one note beside something, or ticking a task off | Yes |
| `agent/build.json` | Building something new and letting the app lay it out | Yes |
| `canvas.json` itself | Everything else: changing, moving, retagging or removing what is there, shapes, arrows, marks on images, the daily log | Only with the steps below |

## Changing canvas.json safely

1. Copy `canvas.json` to `backups/agent-YYYY-MM-DDTHH-MM-SS.json` first. The owner can bring it back with File → Restore a backup.
2. Read the file again right before you write, change only what you mean to change, and write the whole file back as valid JSON in one go. Keep every item and every field you do not understand.
3. Do it when the owner is not in the middle of writing. The app looks at the file about every 15 seconds: when the owner has no unsaved change it shows your version, otherwise it asks the owner which version to keep and puts the other one into `backups/`.
4. Never touch `backups/` otherwise, and never change or delete a file in `images/` or `files/` that an item still uses.

## What you may leave to the app

You cannot know how tall a note is in the app's fonts, and you do not have to. When the folder is opened, the app fills in what is missing and saves the complete form. An item the app wrote already has everything, so it is left as it is.

| You leave out | The app does |
|---|---|
| A note's `contentHtml` and `content`: write `"markdown": "..."` instead | Turns the Markdown into the note, and reads `#tags` from it |
| A note's `height` | Measures the text at the note's `width` |
| A note's `width` | 340 |
| An image's `width`, `height`, `naturalWidth`, `naturalHeight` | Reads them from the picture (shown at most 480 wide unless you give `width`) |
| `x` and `y` of anything | Puts it in a column under what is on that tab |
| `x`, `y`, `width`, `height` of a line that has `fromId` and `toId` | Draws it from the one item to the other |
| `width`, `height` of a shape, frame or file | A usual size for its kind |
| `id`, `tags`, `createdAt`, `modifiedAt` | A new id, no tags, now |

So a new note can be as short as `{ "type": "text", "x": 120, "y": 140, "width": 340, "markdown": "## Plan\n[ ] Call Sam" }`.

To change the text of a note that exists, replace its `contentHtml` and `content` by `"markdown"`, and delete its `height` so that it is measured again. To move a shape that arrows are joined to, delete `x`, `y`, `width` and `height` of those arrows and they are drawn again.

Because you cannot measure, leave room when you place things yourself: about 22 pixels per line of text plus 24 for a note, and 30 below anything that has tags. When exact layout matters and everything is new, use `agent/build.json` instead: there the app places everything.

## The file

```
{
  "version": 2,
  "items": [ ... ],                       the items of the first tab
  "pan": { "x": 0, "y": 0 }, "zoom": 1,   the view of the first tab
  "mainName": "Notes",                    the name of the first tab; left out when it is "Notes"
  "boards": [ { "id": "b_k2j4", "name": "Whiteboard 1", "items": [ ... ], "pan": { "x": 0, "y": 0 }, "zoom": 1 } ],   the other tabs
  "board": "main",                        the tab that is open: "main" or the id of one in "boards"
  "dailyNotes": { "2026-12-28": { ... } },
  ...                                     other keys belong to the app (agentSeen, agentBuilt, agentPointers): keep them
}
```

Positions are in canvas pixels; `x` grows to the right and `y` downwards. An item later in `items` is drawn over an earlier one, so frames come first. Times are milliseconds since 1970.

## Every item

| Field | What it is |
|---|---|
| `id` | Text that no other item in the workspace has. Other items point at it. |
| `type` | `text`, `image`, `file`, `frame`, `shape`, `line`, `draw` or `canvaslink` |
| `x`, `y`, `width`, `height` | Where it is and how big |
| `tags` | A list of words. Some have a meaning: see "Tags that mean something". |
| `createdAt`, `modifiedAt` | Times. Set `modifiedAt` to now when you change an item. |
| `locked` | `true`: it cannot be moved or edited by hand until unlocked |
| `pinned` | `true`: bookmarked. It carries a pin in the Outline. |
| `built` | Set on what a build plan made. Leave it. |

## A note: `"type": "text"`

| Field | What it is |
|---|---|
| `markdown` | Only in a file you write: the text as Markdown. The app replaces it by the two fields below. |
| `contentHtml` | The text as the app keeps it. See "The HTML of a note" if you must read or change it. |
| `content` | The same text without formatting, for search |
| `bgColor` | `cream`, `peach`, `pink`, `sage`, `sky` or `lavender`; left out for white |
| `autoSize` | `true`: the note is as wide as its text (160 to 560). `false`: it keeps its `width`. |
| `manualH` | `true`: the height was set by hand and is kept; longer text scrolls |
| `cols` | 2 or 3: the text runs in columns |
| `collapsed` | `true`: only the first line shows |
| `fontSize`, `fontFamily` | Size in pixels (14 when left out) and typeface |
| `linkedImageId` | The id of the image this note is about; that image has `noteItemId` pointing back |
| `inlineTags` | The tags that came from `#words` in the text. The app keeps it. |

Markdown in a note: `#` to `###` headings, `-` and `1.` lists (indent by two spaces to nest), `>` quotes, fenced code blocks, `---` for a line, `**bold**`, `*italic*`, `~~struck~~`, code between backticks, `[text](https://...)` links, and tables written as `| a | b |` rows with a `| --- | --- |` line under the headings.

Tasks are lines in a note:

| Line | What it is |
|---|---|
| `[ ] text` | A to-do, open |
| `[x] text` | A to-do, done |
| `[?] text` | A follow-up (a question to someone), open |
| `[x?] text` | A follow-up, done |

`@name` anywhere in the text names a person: the line shows up under that person in Follow-ups. `#word` in the text becomes a tag of the note.

## An image: `"type": "image"`

| Field | What it is |
|---|---|
| `file` | The file name in `images/` (PNG, JPEG, GIF or WebP). No folders in the name. |
| `name` | A short name no other image has, such as `image-3` or `floor-plan`. The app gives one when it is missing. |
| `originalName` | The name the file had, shown as its title |
| `naturalWidth`, `naturalHeight` | The size of the picture in its own pixels |
| `noteItemId` | The id of the note written for this image |
| `marks` | What is drawn on it: see below |

A mark: `{ "id": "m1", "k": "box", "p": [0.42, 0.30, 0.61, 0.44], "text": "Why is this 10%?", "ask": true, "done": false }`

- `k`: `box`, `hi` (highlight), `arrow`, `pen` or `pin`.
- `p`: points as fractions of the picture, 0 to 1, as `x, y` pairs. A box or highlight has two corners, an arrow its start and its tip, a pin one point, a pen stroke any number.
- `text`: what is written for it. `ask: true` makes it a follow-up, `done: true` ticks it off.

## A file: `"type": "file"`

`file` is the name in `files/`, `originalName` the name shown. Usually 260 by 60.

## A frame: `"type": "frame"`

An area with a `title` and a `bgColor` (the note colours; `cream` when left out). Whatever lies wholly inside its box belongs to it and moves with it: there is no list of members. Frames are the table of contents in the Outline. The title is drawn above the box, so leave about 26 pixels free there.

## A shape: `"type": "shape"`

| Field | What it is |
|---|---|
| `kind` | `rect`, `round`, `ellipse`, `diamond` or `cylinder` |
| `text` | The label in it, plain text |
| `bgColor` | A note colour for the fill; left out for none |
| `stroke` | The outline: `ink`, `gray`, `red`, `orange`, `green`, `blue` or `purple` |
| `sw` | The line width: 1.5, 2.5, 4 or 8 |
| `dash` | `dashed` or `dotted`; left out for a solid line |

## A line or arrow: `"type": "line"`

| Field | What it is |
|---|---|
| `fromId`, `toId` | The ids of the items its ends are joined to. A joined end follows the item when it moves. |
| `head` | `end` (an arrow), `both` or `none` (a plain line) |
| `x`, `y`, `width`, `height`, `flip` | The line is the diagonal of this box. `flip` says in which corner it starts: 0 top left, 1 top right, 2 bottom left, 3 bottom right. Leave all five out for a joined line. |
| `stroke`, `sw`, `dash` | As for a shape |

An arrow between two items is therefore `{ "type": "line", "fromId": "a", "toId": "b" }`.

## A pen stroke: `"type": "draw"`

`pts` is the stroke as `x, y` pairs in fractions of its box, with `stroke` and `sw`. Rarely worth writing by hand.

## A link to another canvas: `"type": "canvaslink"`

`targetWorkspaceName` (the folder name), `targetItemId`, `targetItemPreview` (the text shown) and `targetItemType`. `targetWorkspaceId` is known only to the owner's browser: copy it from a link that exists, or leave it out and the folder name is used.

## Tags that mean something

| Tag | Meaning |
|---|---|
| `action` | The item is an action: it is listed under Actions |
| `p1`, `p2`, `p3` | Its priority, `p1` highest |
| `due:2027-01-15` | Its due date. This alone also makes it an action. |
| `done` | The action or follow-up is finished |
| `followup` | The whole item is a follow-up |
| `@sam`, `1:1/sam` | The person it belongs to or is waiting for |
| `self` | It is the owner's own |
| `@agent` | Handed to the agent |
| `agent-rules` | A note of standing instructions for the agent |
| `from-agent` | A note the agent wrote as a reply |

Any other word is a plain tag for search (`#word`).

## The daily log

```
"dailyNotes": { "2026-12-28": { "date": "2026-12-28", "createdAt": 0, "modifiedAt": 0, "summary": "",
  "entries": [ { "id": "e1", "time": "09:40", "text": "Called Sam about the cutover", "done": false, "tags": [] } ] } }
```

One entry per day, keyed by the date. `time` is `HH:MM`. Set the day's `modifiedAt` when you add or change an entry.

## The HTML of a note

You only need this to read a note exactly or to change one line of it without rewriting the rest; otherwise write `markdown`. A note is a flat list of blocks:

| Block | What it is |
|---|---|
| `<div>text</div>` | A line. An empty line is `<div><br></div>`. |
| `<h1>`, `<h2>`, `<h3>` | Headings |
| `<ul><li>text<ul><li>nested</li></ul></li></ul>`, `<ol>` | Lists; a nested list sits inside its `<li>` |
| `<div class="cb-line">text</div>` | A to-do. Add the class `done` when ticked, `q` for a follow-up, and `data-indent="1"` to `"4"` to indent. |
| `<blockquote>`, `<pre>`, `<hr>` | Quote, code block, line |
| `<table><tbody><tr><th>…</th></tr><tr><td>…</td></tr></tbody></table>` | A table |

Inside a block: `<strong>`, `<em>`, `<s>`, `<u>`, `<code>`, `<a href="https://…">`. Scripts, styles, forms and other markup are removed when the note is shown. When you change `contentHtml`, change `content` to the same text without tags, and delete `height`.

To tick a to-do: add `done` to the class of its `cb-line`. To tick a whole action: add the tag `done`.
