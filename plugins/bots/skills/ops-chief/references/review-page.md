# Review Page

Use a review page for anything the owner must read that does not fit in a short question: a plan, spec, script, or set of drafts. The bot that wrote it gives you the source files.

## Write the Page

Keep **one Markdown file per deliverable**, `review/<slug>.md` in your own home, and update that same file in every round. It must be inside your home, because the owner's notes can only go to an agent in the same workspace.

At the top, in the owner's language:

1. Who wrote it, and the date.
2. What is urgent, and by when.
3. The decisions needed, numbered, matching the questions on your Item.
4. Your own opinion.
5. How to comment: select the text, press Cmd+Shift+A (Ctrl+Shift+A on Windows or Linux), and write a note. When done, use **Send notes** and pick the `ops-chief` chat. Typing into the file or replying in chat works too. To approve, answer the question on the Item.
6. From round 2: a short list of what changed, with every note marked done, or not done with the reason.

Then the full content in its current version only, with images inline from a folder next to the page (`![...](<slug>/<image>.png)`).

## Open and Ask

1. From your home, run `orca file open review/<slug>.md`. Add `--focus` only when the owner asks to see it now.
2. Link the file to your Item, and ask the short question there, naming the page.

`orca artifacts share` makes a public link without comments; use it only when the owner asks for a public link.

## Handle Notes

Notes arrive in your chat. They are edit requests, not approval: approval is the owner's answer on the Item.

1. Re-read the file before you act on an answer or change the page, because the owner may have typed in it.
2. Send the notes verbatim to the bot that wrote the content, grouped by place in the page.
3. When the changed files come back, update the page, open it again, and ask again if a decision is still open.
