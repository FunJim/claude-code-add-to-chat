# Design

How add-to-chat behaves and why. Terms (Annotation, Excerpt, Source, Comment, Citation, Annotation Template) are defined in the [glossary](glossary.md). The Claude Code behaviours this design rests on, and how they were measured, are in [claude-code-notes.md](claude-code-notes.md). Decisions with alternatives worth recording are in [adr/](adr/).

The model is Codex's "Add to chat": select text → a floating "Add to chat" button → an optional "Add an optional comment…" field → numbered bubbles ①② on the selected text → an "N annotations" chip above the input → send. In a terminal the floating parts live in a pane beside the transcript.

## Requirements

- Claude Code with function-hook mods, 2.1.337 or later ([ADR 0016](adr/0016-require-claude-code-2-1-337.md)): the mod hooks `prompt.change`, which earlier versions do not have ([ADR 0009](adr/0009-require-claude-code-2-1-300.md)).
- Fullscreen mode (`CLAUDE_CODE_NO_FLICKER=1`). Only there can a mod read the mouse selection: [ADR 0001](adr/0001-fullscreen-only-polled-selection.md).

## Collecting an Annotation

### Following the selection

`session.start` starts a 250ms `$.clock.every` poll of `$.ui.selection()` (`{ text, requestId? }`, where `requestId` is the transcript row the selection lies in). A reload fires `session.start` again and the engine drops the previous load's timers, so one poll runs at a time. When `$.ui.selection()` returns `undefined` (not fullscreen, or nothing selected) the poll judges nothing, and reads only what it keeps up to date (the draft, the pane's state): the words the pane may draw, which come from every sent prompt (`originals`), it reads only with a selection to tell them from.

A selection outlives its highlight: Esc, a click elsewhere or typing take the highlight down, but `$.ui.selection()` keeps returning it until text is selected again, a command has run or the next prompt's turn ends. So the mod remembers the `text + requestId` it last added or whose offer was dismissed (`handled`), and offers a selection only when it differs. `handled` survives a submit: between submit and the end of that turn the selection still returns what was just added.

`handled` holds only while the engine still reports that selection: once the poll sees none or another, it is forgotten, so the same text selected after a command or a turn is offered. Selecting the very same text again while the engine still reports it is no change the poll can see (there is no selection event, and a mod cannot dismiss a selection). Two consequences: a selection whose offer was dismissed, selected again at once (a double click on the same word), is not offered until another is made, though `/add-to-chat` adds it; and closing an Annotation's tab, while the engine still reports the selection it came from, forgets `handled`, so that selection is offered again at once, to be added again or dismissed.

### On the desktop app

The desktop app answers no `$.ui.selection()`; it hands the selection to the menu the person opens on it ([ADR 0014](adr/0014-the-desktop-adds-from-its-menu.md)). A `ui.render` hook on `ContextMenu` answers one row while `props.selection` holds an Excerpt not pending: a `Button`, `✚ Add to chat`, the Excerpt's preview in quotes the dim line under it. Picked, it adds that selection (as `/add-to-chat` does, a dismissal not counting) and opens the pane, which shows the new tab. On a link, on code with nothing selected, or on text already added, the menu gets no row of the mod's. The pane's first row, with nothing offered, says `Select text in the transcript, right-click it, and choose ✚ Add to chat.` there (in the terminal, `Select text in the transcript to add it.` in fullscreen, and how to get fullscreen otherwise).

Minimized to the desktop's widget (`Pane` props' `placement: "widget"`) the pane is one line, `📎 N annotations` or `Nothing added yet.`, and no control: clicks may not reach a widget.

### The pane

add-to-chat draws in a pane (`$.ui.open`, id `add-to-chat`), not in the band above the prompt. In a fullscreen terminal from 110 columns it docks beside the transcript; narrower, it is framed above the prompt.

```
                                                        ✕
[ ✚ Add to chat ] “so reading it failed” ✕
────────────────────────────────────────────────────────
1: Claude ✕   2: You ✕

② from your prompt
╭──────────────────────────────────────────────────────╮
│ Read the file missing.txt                            │
╰──────────────────────────────────────────────────────╯
Comment: Add an optional comment…
────────────────────────────────────────────────────────
[ Send ] now, or type a prompt and press ↵
```

Its first row is always there and always one row high:

- nothing selected: a dim hint, `Select text in the transcript to add it.`;
- a selection to offer: `[ ✚ Add to chat ] "<Excerpt preview>" ✕`, the preview cut to fit;
- a selection whose Excerpt is pending (`selectionNote`), dim: `"<preview>" added as ①`, right after Add too, as the selection is still reported.

A selection is readable while the mouse is still dragging, so whatever the poll sees must not move the transcript: an offer that added a row to an inline pane, or a pane that docked in the middle of a drag and narrowed the transcript, would move the text under the mouse. So, while the pane is closed, the offer takes a row on the line under the prompt — one row below Claude Code's own hint, whose growing moves nothing above it — and the pane opens only asked ([ADR 0012](adr/0012-the-pane-opens-asked.md)): `/add-to-chat`, the count on that line, a sent prompt's 📎 row. Every opening follows a release of the mouse or a key, so none narrows the transcript mid-drag. Claude Code places a pane opened asked at any width: docked beside a fullscreen transcript from 110 columns, inline above the prompt below that. If the person closes the pane (its `✕`, ctrl+x x), it opens again only asked. Outside fullscreen nothing can be selected, and the pane does not open. The offer goes when a prompt is sent or the box is cleared, and at nothing else: typing, Ctrl+C, a command, a press all leave it, a request typed after the selection still addable ([ADR 0013](adr/0013-the-offer-goes-with-the-highlight.md)). A click the engine reports nothing about leaves it until a submit or a clear, or the turn's end.

Below the first row, which change only on clicks:

- **Tabs**: one per pending Annotation, `1: Claude`, `2: You`…, the open one bold and underlined in the accent color, the rest dim. The first nine answer to their digit while the pane has the keyboard; Claude Code draws a plain `Button`'s hotkey before its label, so the label is the Source alone. From the tenth the label carries the number, `10: Claude`, with no hotkey. The open tab is the one added last, until another is picked. A tab's `✕` closes it, which removes its Annotation and renumbers the rest.
- **The open tab**: its circled number, as its marks in the transcript carry it, and where the Excerpt was selected (`② from your prompt`), the whole Excerpt, wrapped, in a dim rounded frame (no italics, no quotes: Excerpts are often code or tool output), and its Comment ([Comment](#comment)). In a docked terminal pane (or a full one), a frame that would push the view past the pane's rows (`scroll.bodyRows`, reckoned with the Excerpt wrapped to the frame) scrolls on its own (`overflowY: "scroll"`, with three cells of right padding for the scrollbar that shows on hover): the tabs above it and the Comment and footer under it stay in view, `↓ N more` counts what is below, and the wheel over it scrolls it. One that fits is drawn whole, the rest just under it; the sent view does the same. An inline pane (framed above the prompt) and other surfaces scroll the whole pane: an inline frame fits its tree, and would give the part that scrolls a single row. A selection across that frame picks up its border, which the own-words check below ignores.
- **The footer**: `[ Send ] now, or type a prompt and press ↵` with an empty prompt ([An empty prompt](#an-empty-prompt)), else `They go with your next prompt ↵`. While a dialog, a search or a field in the band holds the keys (the `Pane` props' `isPromptCovered`), the box takes no fill, and `Send is back once the prompt has the keys` stands in place of `[ Send ]`.

With nothing pending, the pane says `Nothing added yet.` under the first row. While the pane is closed, the line under the prompt carries the offer: `✚ Add to chat` (the pane's first row has it while the pane is drawn), the Excerpt in quotes cut to the room, and a `✕` that dismisses it as the pane's does. It goes on a row already there: with Annotations pending, on the count row after the count; else on Claude Code's own row, at its right end beside the hint, or in the hint's place where they do not fit together; and never on a row of its own: it comes while the mouse may still be dragging, and a row more would move the transcript under it ([ADR 0015](adr/0015-the-offer-takes-no-row.md)). A selection with no row whose lines are all the draft's, the pane's or this line's (a drag from the prompt box down onto it) is not offered, and stays so (`outside`) while the engine reports it: the engine goes on reporting a selection of the draft after the draft is edited (Backspace over it takes the selected words out), when its text is the draft's no more. While any are pending, the line also gets `📎 N annotations · hide pane` beneath Claude Code's own hint, `· show pane` while the pane is not drawn: a toggle. In shell mode (`!`, `PromptHint`'s `isShellMode`) the label says `not sent with ! commands` before the toggle: Enter runs a shell command and takes no Annotations with it, and they stay pending. Show opens the pane as `/add-to-chat` does; hide closes it as its `✕` does. The hook wraps the engine's drawing of the line (`next(e)` on `PromptHint`) as the 📎 row of a sent prompt does, so Claude Code's hint stays as it draws it. On a phone (Remote Control) the line is Claude Code's alone: no pane draws there, so nothing of the mod's on the line would answer. (`$.ui.status`, the pinned `⚠ add-to-chat: …` notice this replaced, takes text only: nothing in it can be pressed.)

The offer's `✕` dismisses it: not this time. As the engine keeps reporting the selection, the mod marks it handled, or the next poll would offer it again; that is all it means, and the first row goes back to the hint. Selected again, it is offered ([Following the selection](#following-the-selection)).

### What can be added

The Excerpt is the selection's text with the mod's own drawing removed: the marks and Citations of [Marks](#marks-in-the-transcript) (`⁽⁾⁰-⁹`, `①-⑳`, `㉑-㊿`, U+200B) and the `📎 N annotations` line of a rewritten prompt row (and any head of it), all of which get selected along with the text. The pane previews the Excerpt as it will be kept.

No offer is made, and `/add-to-chat` adds nothing, when:

- the same text from the same row is already pending;
- the selection has no `requestId` and its text comes from the prompt draft or from the pane itself.

`/add-to-chat` opens the pane (again) and adds the selection if there is one to add, from the keyboard. It is the person asking: it adds a selection last added or dismissed too, never one already pending. It answers with a toast and no output: command output enters the model's context. `ctrl+x c` at the prompt does the same when there is a selection to add: it adds it and opens the pane on it (`ctrl+x a` is already bound by Claude Code; [notes](claude-code-notes.md#the-prompt)). The `ui.key` hook takes the key at once and runs the work after it, a key waiting only 50 ms.

Adding creates the Annotation at once, with no Comment, numbered one past the pending count, and opens its tab.

## Comment

The open tab has an `Input` labelled `Comment`, holding the Annotation's Comment; it can be changed at any time before sending. What the field holds is the Comment, saved with Enter or not (empty removes it):

- Every edit is noted in `commentDrafts` (`onInput`), which no drawing reads, so typing redraws nothing. The notes are kept as the Comments when a field is left (another tab shown, one added or closed, the history or a sent prompt opened, the Annotations a recall brought back taken out) and when the prompt is sent, before the template is filled. Every edit that renumbers the Annotations or moves the tab keeps them first, so a field's text never outlives the index it was typed at: `annotations.ts` edits the list, the notes, the tab and `recalled` as one value.
- Enter saves at once. The terminal empties a field on Enter, keeps a field's text by its key, and fills it from `value` again only when `value` changes: a second Enter on an unchanged Comment would leave the field empty, and a third would save the emptiness. So each save bumps `commentSaves`, which is in the field's key (`comment-<index>-<saves>`): the field is drawn anew holding the Comment, and `$.ui.focus` gives the new key the keyboard back.

A mouse click on a `Button` does not give the pane the keyboard: `autoFocus` and `$.ui.focus` cannot move it there. After Add the mod still calls `$.ui.focus` on the new tab's field (it works when the pane holds the keyboard); mouse users click the field.

## Source

| The selection lies in | Source |
|---|---|
| a reply (`AssistantMessage`) | `assistant` |
| a prompt the person typed: a `UserMessage` from the terminal, Remote Control or the SDK (`origin.kind` `composer`, `bridge`, `sdk`) | `user` |
| a tool's row: `ToolUse`, `ToolResult`, `ToolGroup`, `ToolProgress`, `AskUserQuestion` | `tool` |
| a row of Claude Code's own: `TurnDuration`, `CommandOutput`, `InfoNotice`, a `UserMessage` a notification, a plugin, a schedule or another session sent | `system` |
| no single row, or one no hook sees (bash mode, `/command` lines) | `transcript` |

Render hooks see each row's component; they record `requestId → role` in a module-level cache (`roles` in `register.tsx`), because render hooks may not write state. It is a derived cache, not drawing state: after a reload every row in view draws again and refills it, and a selection in a row out of view carries no `requestId` anyway. `requestId === "placeholder"` (a prompt row's first draw, before it has an id) is ignored.

An Annotation is `{ index, text, source, requestId?, comment? }`, where `requestId` is the row's: what `$.ui.selection()` and the row's render hook both call it (a message's uuid in the session's JSONL, a tool row's `tool_use_id`). The model cannot resolve it; the mod uses it for marks and to refuse duplicates. No surrounding context is attached.

## Marks in the transcript

While an Annotation is pending, the render hooks of `AssistantMessage` and `UserMessage` rows find its Excerpt in the row's markdown (`props.text`) and insert `⁽ⁿ⁾` after the first occurrence. Where it can't be found, the row starts with `ⁿ` (①②…) instead.

A selection is rendered text, so matching goes through a projection: the markdown is projected to the text the terminal draws, keeping each character's offset in the source, and the Excerpt is searched for whitespace-insensitively. Plain `indexOf` matched 11 of 17 measured selections; the projection matched all 17 ([notes](claude-code-notes.md#matching-excerpts-against-markdown)).

- `AssistantMessage`: drops `` ` ``, `*` and `_` at word edges; `[text](url)` → `text`.
- `UserMessage`: drops only `` ` `` and `*`; links stay as written.
- Code spans follow CommonMark: opening and closing backtick runs of equal length, never across a paragraph; an unmatched backtick is a literal.
- `~~strike~~` is drawn with its tildes, so `~` is kept.
- `_` inside a word (letters or digits on both sides) is literal.

The mark goes after the match's end, past closing markup right after it (`` ` ``, `**`, `](url)`), so it never lands inside inline code or a link. In a fenced code block it falls back to the row's start. Marks are wrapped in inline code (`` `⁽ⁿ⁾` ``) to take the terminal's code colour; next to another backtick a U+200B keeps the two spans apart. In a prompt pasted inside `<pasted_content>` tags, which Claude Code draws raw, the mark is bare.

After the prompt is sent the marks go and numbering restarts at 1.

## Style

The accent colour (Claude orange) marks the open tab, whose label is bold and underlined, and the circled number before its Source; Claude Code draws each tab's hotkey digit in it too. The offer's preview is italic in curly quotes; the open tab's Excerpt is upright and unquoted in a dim rounded frame. Where an Excerpt was selected, hints, the Comment placeholder, secondary actions and tabs not open are dim.

## Sending: the Annotation Template

On `prompt.submit` with Annotations pending, from a prompt the person typed (`origin.kind === 'composer'`), the Annotation Template is rendered in the prompt's place (`next({ ...e, text })`) and the list cleared.

- In the transcript the row would show the whole rendered template, so the `UserMessage` render hook draws the typed text plus a `📎 N annotations` line instead; with ctrl+o (`isExpanded`) the full text shows.
- The row's `props.text` is byte-identical to the rewritten text, so the typed text is found by content: a map from the rewritten text's hash to `{ text, count }`. It lives in `$.store`, one record per prompt (`original:<hash>`), so it survives `--resume` and sessions running at once never write over each other's; it is loaded into state on `session.start` and keeps the latest 200. A sent prompt's Annotations leave pending before the store is written: a write the store refuses (another session holding its lock too long) leaves the record in this session's state alone, and never sends them again with the next prompt ([ADR 0004](adr/0004-originals-in-store.md)).
- Each `<annotation index="N" source="…" requestId="…">` holds its `<excerpt>` and, with a Comment, its `<comment>`; their text and attributes escape `&`, `<`, `>` and `"` as entities, so an Excerpt cannot close the tags around it.

The wording is fixed: a template of the person's own, which earlier versions read from `templatePath`, could drop the request or the Annotations without a word, leave the prompt out of the 📎 row, the history and a recall, and let an Excerpt close tags of its own ([ADR 0010](adr/0010-no-custom-templates.md)).

The template puts the data first and the request last, as Anthropic's long-context guidance has it; each Annotation carries its own `index`, so the model never counts from zero; and it says what the directive is for and to use it instead of writing "Annotation N", the labels the earlier wording ("Treat items as Annotation 1, Annotation 2…") drew out. How the wording and the format were chosen (an eval of formats and markers over haiku and sonnet) is in [ADR 0007](adr/0007-xml-default-template.md).

```
<annotations>
<annotation index="1" source="…" requestId="…">…</annotation>  (one per Annotation)
</annotations>

These are passages the user selected from earlier in this conversation (source: assistant = your reply, user = their own prompt, tool = a tool call or result, system = a Claude Code notice), each with the user's comment when they wrote one; their request below refers to them. Take every annotation into account and answer every comment.
When a sentence of your reply addresses an annotation, end it with :annotation{index="N"}, N being that annotation's index; the user's screen shows it as that annotation's number (①). Write it instead of naming "Annotation N" in prose, and keep it out of code blocks.

<request>
(the prompt as typed)
</request>
```

## An empty prompt

Enter on an empty (or all-blank) draft does not raise `prompt.submit`, and a prompt sent with `$.prompt.submit` skips the mod's own hooks. So with Annotations pending and an empty draft, the head row shows `[ Send ]`, which fills the draft with `(see annotations)` via `$.prompt.fill`; the person presses Enter and the prompt goes the normal way ([ADR 0003](adr/0003-send-fills-the-draft.md)). A fill the box refuses all the same (a dialog came up since the pane drew) says so in a toast. The poll reads `$.prompt.read().text` to know whether the draft is empty, writing state only on a change.

## Citations

The `AssistantMessage` render hook replaces `:annotation{index="N"}` in a reply with a coloured `ⁿ` (①…⑳㉑…㊿); directives inside code stay as written, as does one whose N names no Annotation: 0, or more than the prompt it answers was sent with. Which prompt a reply answers: a reply row first drawn after a prompt sent with Annotations, until the next prompt the person types (or another session), is noted with its text; the noting goes on past the turn's end, since a short reply can first draw after `turn.complete`. A row known to answer a prompt (in `replyCounts`) draws to that prompt's count, an older reply scrolled to included; a noted row known to answer none draws to the last prompt's count until the check lets it go. Once the main loop's turn has ended (`turn.complete` without an `agentId`), the noted rows are checked against the transcript, then and at each poll that finds rows noted since: those whose text is in an assistant message after the prompt and before the next one are kept with its original (`replies`), in `$.store`, so a resumed session knows them; the others are let go. The e2e `model` scenario checks that a reply row's text is found there: the row draws one text block, the message joins them. Reply rows read `replyCounts` (this conversation's reply rows → their prompt's count), never `originals`, and only a row with a directive reads it at all: `session.start` writes `originals`, and every reply redrawing, or drawing slower, just after a launch moved the transcript under a drag about to start ([notes](claude-code-notes.md#lifecycle)). `replyCounts` and `sessionPrompts` are written only when they change. A reply not known to answer one has every N from 1 drawn. Citations stay for good, unlike marks; a number refers to the Annotations of the prompt that reply answers. `turn.complete` calls `$.ui.invalidate('ui.render')`, since a long reply's row can stay as drawn mid-stream, before its directives were complete.

## Sent prompts

A prompt sent with Annotations keeps them: `originals` holds `{ text, count, annotations, replies }` by the hash of the rewritten text, mirrored in `$.store` a record each, with a key of its own for each reply kept with it ([ADR 0004](adr/0004-originals-in-store.md)), the latest 200. Nothing is read to be set again, so sessions running at once never drop each other's records or replies; 0.4.0's single map is read under them and never written. The Original goes into state before the prompt reaches the engine, so its row finds it when it first draws the rewritten text, and into the store once the engine has taken the prompt: one another plugin drops is taken out of state again and lets no record go. State lets go of exactly the prompts the store lets go past the 200; one only 0.4.0's map holds stays. A prompt sent again keeps the replies kept with it. `originals.ts` holds these rules and hands register.tsx the store's writes in their order. A prompt kept without them (sent before 0.3.0) draws the text-only row, with no `📎` button.

### The 📎 row

In the terminal the `UserMessage` hook does not rewrite a sent prompt's row into text: it hands Claude Code the prompt as typed (marks drawn) and wraps the engine's drawing, `next(e)`, with a row of its own beneath ([ADR 0006](adr/0006-wrap-the-prompt-row.md)):

```
❯ why does the parser fail here?         ← Claude Code's own row, its look and theme
  📎 2 annotations ↗                     ← the mod's: a Button
```

- **Hover**: the pointer anywhere on the `📎` row reveals a card of its Annotations (circled number, Source, Excerpt preview, Comment), up to six, then `+N more`. It is a `position: "absolute"` Box drawn `display: "none"` with `hover: { display: "flex" }`: no hook runs, nothing moves. It opens upward, over the prompt and the rows before it, since the rows drawn after this one would paint over a card below. It has the theme's `userMessageBackground`, so the rows beneath do not show through its blank cells.
- **Press**: opens the pane on that prompt (below). A press is the person's ask, so the pane is placed at any width.
- ctrl+o (`isExpanded`) shows the full rewritten text, as before. On other surfaces the row stays text: the prompt as typed and the `📎 N annotations` line.

### The pane's history

Below its first row (the offer, always one row) the pane shows one of three views, `paneMode`:

- **pending**: the tabs of the Annotations to send ([The pane](#the-pane)); under them, once a prompt has been sent with Annotations, `History (N) ›`.
- **history**: `← back`, `Sent with annotations`, and this conversation's prompts sent with them, newest first, the first nine answering to their digit.
- **sent**: `← back`, `You sent “…”`, the prompt's Annotations in tabs as in the pending view, read-only (the Comment as text, `No comment` without one), and `↑ jump to prompt`, which `$.ui.scroll`s the transcript to the prompt's row. The jump needs the row's requestId: known when the view was opened from the row, or once the row has drawn in this load (`promptRows`, a cache like `roles`); without one there is no jump.

The store keeps prompts from every session; the history lists those in this conversation's transcript. `sessionPrompts` holds their hashes: the user messages of `$.session.messages()` whose `hashText` is a key of `originals` (the text is the rewritten prompt byte for byte). It is read at `session.start`, after each `turn.complete` and when the history opens, and a prompt is added to it once sent. A `/branch` copies the transcript, so the fork's history still lists the prompts sent before it; `/clear` empties it.

`← back` goes from sent to the history, and from the history to pending. Adding a selection shows the pending view with the new tab, whatever the pane showed. The pane's own words are one list, `ownWords` in `pane.tsx` beside the view that draws them: every line it can draw but the offer's preview, arrows included, whatever the mode. The selection rule ignores that list ([selection](#the-selection)), so a word the pane draws is never offered as an Excerpt; adding words to the view means adding them to the list beside it.

### Back in the prompt box

A rewind (Esc Esc) or a step through the prompt history (↑ ↓, its search or picker) puts a sent prompt back in the box as it was sent: for a prompt add-to-chat rewrote, the whole rendered template. Left there, sending it would wrap the template in the template again, and its Excerpts, now in the draft, would not be offered when selected (a selection that is the draft's own text is not). Claude Code raises `prompt.change` for both, with who changed the box: `engine` for the rewind, `history` for the history. The mod's own fill (`plugin`) it leaves alone.

- A sent prompt with Annotations back in the box (its `hashText` a key of `originals`) gets what was typed in its place (`$.prompt.fill`, replace), and its Annotations, Comments and all, are pending again after any there (one already pending is not added twice); the first of them shows.
- The history keeps an entry as the mod filled it, so stepping back to it brings what was typed: that is recognised too, as the typed text of one of this conversation's sent prompts.
- From the history, only a prompt of this conversation (in `sessionPrompts`) brings its Annotations back. The history holds the project's prompts from every session; another conversation's Annotations point at rows this transcript does not hold, so such a prompt comes back as typed and nothing more. A rewind is this conversation's.
- Annotations that came back with a prompt are that prompt's, whether a rewind or the history put it there: they are pending while the box shows it. `recalled` notes them, and the next rewind or step through the history, which puts another prompt there, takes them out of `pending` before it brings that prompt's; stepping back brings them again. Those added meanwhile stay. An emptied box (Esc Esc) shows the prompt no more either, and takes them out too, a second later: a submit empties the box (`clear`, as a clear does) before its `prompt.submit` has read `pending`, so the mod waits, and takes out only what is still noted then; a submit has sent them and forgotten `recalled`, as a `/clear` does.

## Lifecycle

- `/clear` ends the session (`session.end`, reason `clear`) with no new `session.start`; the rows the pending Annotations point at are gone, so the list and the offer are cleared.
- Pending Annotations and unsaved Comment drafts are kept with the conversation (`lasts: 'transcript'` on every write of `pending` and `commentDrafts`): a resume in a new session brings them back, a fork too, a compaction carries them, and `/clear` starts without them. A send clears them with a write of their own.
- A reload keeps `$.state` but the pane does not redraw until state changes, so `session.start` clears the offer and the first poll writes it again. The pane itself stays open.
- A turn in progress: an Annotation added then goes with the queued prompt, which Claude Code folds into the running turn.
- A compaction, `/compact` or automatic, keeps the pending list, and the prompts sent before it keep their 📎 row, their place in the pane's history and their Annotations on ↑: the session id stays, the rows stay on screen and `$.session.messages()` still holds those prompts. The prompt that sets off an automatic one has been rewritten by then, so its Annotations go with it; its summary sits between that prompt and the reply, which is still kept with the prompt it answers ([notes](claude-code-notes.md#lifecycle)).
- `/branch` and `/resume` (as `/clear`) go on under another session id with `$.state` cleared and no `session.start` ([notes](claude-code-notes.md#lifecycle)). The poll reads `$.session.id()`; on a change it reloads `originals` from the store, so sent prompt rows draw what was typed again, and reads the new transcript's prompts for the history.

## State

All in `$.state`, declared in [`add-to-chat/types/index.d.ts`](../add-to-chat/types/index.d.ts):

| Key | Holds |
|---|---|
| `pending` | the Annotations to send |
| `candidate` | the selection the pane offers, or `null` |
| `handled` | the key of the selection last added or whose offer was dismissed |
| `outside` | the key of the selection last found outside the transcript (the draft, the pane, the line under the prompt), while the engine still reports it |
| `selectionNote` | the selection reported, not offered as its Excerpt is pending (as ①), for the first row; null otherwise |
| `isPaneOpen` | whether the pane is open, as the poll last saw `$.ui.panes()` |
| `paneTab` | the index of the Annotation whose tab the pane shows |
| `isPaneDrawn` | whether the pane is drawn (open and placed), as the poll last saw; while not, the line under the prompt carries the offer and counts the Annotations |
| `commentDrafts` | each Comment field's text by Annotation index, typed since the last save; read by no drawing |
| `commentSaves` | Comments saved with Enter so far: in the Comment field's key |
| `recalled` | the Annotations the last recall from the prompt history put back; null once none is pending |
| `isDraftEmpty` | whether the prompt draft is empty |
| `originals` | rewritten prompt hash → `{ text, count, annotations?, replies? }`, mirrored in `$.store` under `original:<hash>`, each reply under `reply:<hash>:<id>` |
| `sessionPrompts` | hashes of the rewritten prompts in this conversation's transcript, oldest first |
| `replyCounts` | each reply row known to answer one of them → its Annotation count; what reply rows read to bound their Citations |
| `paneMode` | what the pane shows below its first row: `pending`, `history`, or one `sent` prompt (its hash, open tab and row) |

## Claude Code APIs used

The API (`claude-code.d.ts`, laid by the engine in `add-to-chat/.claude-plugin/types/`) is early access and is the authority over this table.

| For | Symbol |
|---|---|
| the selection | `$.ui.selection()`; on the desktop, `ui.render` on `ContextMenu` (`props.selection`), a `Button` |
| the desktop's widget | `Pane` props' `placement` |
| the poll | `$.clock.every(ms, fn)` |
| the pane | `$.ui.open`, `$.ui.panes`, `ui.render` on `Pane`, `ui.close`; `Box`, `Text`, `Button`, `Input` from `$.ui.resolve(e)` |
| the pending count, a click from the pane | `ui.render` on `PromptHint` wrapping `next(e)`; `Button` |
| marks, Citations, compact prompt rows | `ui.render` on `AssistantMessage`, `UserMessage` |
| the 📎 row and its card | `ui.render` on `UserMessage` wrapping `next(e)` (an `engine` node); `Box` `position: "absolute"`, `display: "none"`, `hover` |
| the jump to a sent prompt | `$.ui.scroll({ to: { requestId } })` |
| this conversation's prompts, and a session switch | `$.session.messages()`, `$.session.id()` |
| rewriting or adding to the prompt | `prompt.submit` |
| `[ Send ]` and the draft | `$.prompt.fill`, `$.prompt.read` |
| a sent prompt back in the box | `prompt.change` (`origin`: `history`, `engine`) |
| hiding the pane | `$.ui.close` |
| `/add-to-chat`, `ctrl+x c` | `$.command.register`, `command.run`; `ui.key` at the `Prompt` |
| redrawing after a turn | `turn.complete`, `$.ui.invalidate('ui.render')` |
| `/clear` | `session.end` |
| prompt originals across sessions | `$.store` |
| messages | `$.ui.toast`: `place: 'bar'` with a `key` for the transient notes (`add`, `send`, `jump`); a floating toast for the fullscreen notice |
| pending Annotations across a resume | `$.state` with `lasts: 'transcript'` |
