# Review Page

Use a review page for anything the owner must read that does not fit in a short question: a plan, spec, script, or set of drafts. The bot that wrote it gives you the source files.

## The Fixed Source

Keep **one Markdown file per deliverable**, `review/<slug>.md` in your own home, and update that same file in every round. At the top, in the owner's language:

1. Who wrote it, and the date.
2. What is urgent, and by when.
3. The decisions needed, numbered, matching the questions on your Item.
4. Your own opinion.
5. How to comment (see below).
6. From round 2: what changed, with every note marked done, or not done with the reason.

Then the full content in its current version only, with images inline from a folder next to the file (`![...](<slug>/<image>.png)`). Link the file to your Item.

## Show It in Chat

The owner reviews on a phone or a computer, so show an inline page in your chat: when you ask, in every round, and whenever the owner asks for it.

1. Copy [`review-page-template.html`](review-page-template.html) into the folder in `ORCA_CHAT_SCRATCH_DIR` under a new name, such as `<slug>-r2-7c1e.html`. Fill only its JSON block from the Markdown file: the same words, one entry per paragraph or script line, the labels in the owner's language, and the new `round`, so that old approvals do not carry over.
2. A page that shows local images cannot run scripts. Put images on a second page of plain HTML and CSS: copy them into the same folder under new names, and give each `<img>` a full-width figure and a caption naming its section.
3. In your reply, put one line per page, outside any code block:
   ```text
   ::orca-visual{file="<slug>-r2-7c1e.html" title="<title>"}
   ```
4. Ask the short question on your Item, and say there that the page is in your chat.

The owner taps lines to comment and sections to approve, copies the summary, and pastes it into your chat.

**On a computer, or when the page cannot be shown** (`ORCA_CHAT_SCRATCH_DIR` is unset or not writable, or the owner cannot see it), use the Markdown file. From your home, run `orca file open review/<slug>.md`, with `--focus` only when the owner asks to see it now. The owner selects text, presses Cmd+Shift+A (Ctrl+Shift+A on Windows or Linux) to add a note, then uses **Send notes** and picks the `ops-chief` chat, which works because the file is in your home. On a phone, the file is under **Files**. Typing into the file or replying in chat works too.

`orca artifacts share` makes a public link without comments; use it only when the owner asks for a public link.

## Handle the Answer

1. Re-read the Markdown file before you act on an answer or change it, because the owner may have typed in it.
2. Send the notes, and anything the owner typed into the file, verbatim to the bot that wrote the content, grouped by place.
3. Notes are edit requests. Approvals in a pasted summary are the owner's word in your chat, for the round it names: record them on your Item. They settle drafts and other reversible work. An owner-only decision still needs the owner's answer to the question on the Item.
4. When the changed files come back, update the file, show the new round, and ask again if a decision is still open.
