# Video Standard

Read this before you write or build any video. It covers the order of work, the four video types, then the rules every type shares. Lengths and paces are starting points: a value in the product profile that rests on that channel's own numbers wins.

This file says what a video must be and in what order it is made. The `video-craft` skill says which format fits and how to run the tools; where the two differ, this file wins.

## Order of work

Finish each step before the next one, and record it on the video's Item.

1. **Brief.** You have the video type (story, product introduction, how-to, or knowledge), goal, viewer, one main idea, wanted action, and deadline from `ops-chief`. Ask it for a missing one.
2. **Outline.** Choose the format with the `video-craft` skill, then build the outline by the rules of the video's type. Done when you can say it in three sentences and, for a story, name where the moment comes from; for an introduction, the notes on the 3 videos are on the Item; for a knowledge video, the real question and the source of every claim are on the Item.
3. **Opening.** Settle the first 3 seconds: the hooks for a story, the real result for an introduction, the task for a how-to, the question, belief, or promise for a knowledge video.
4. **Script.** One table: time, picture, spoken words, on-screen text. Time the spoken words, and time them again once a voice is approved. Check who takes part, how people greet, and how they address each other against the owner's word or a cited source; ask about anything neither settles before you draw a picture.
5. **Stills and voices.** One still per scene, at final size, with its real on-screen text, plus the first frame of every opening you kept, side by side; replace a weak one now. For each role with no approved voice in the profile, prepare two or three short numbered samples of the same line. Make everything with tools the profile allows, run as the `video-craft` skill describes; ask before using another. Product scenes use real captures: get the demo through the **Demo Environment Request Workflow** in `SKILL.md`, and record the actions for step 6 in the same session, because a demo server is gone before the owner answers. Send the script, stills, and samples through `ops-chief`, and wait for the owner's approval of the pictures and choice of voices.
6. **Motion and sound.** Build only what the owner approved. Lay the voice first, cut the picture to it, then add music and effects. Export a version without music too, and make the cover.
7. **Self-check.** Pass every line of [`self-check.md`](self-check.md).
8. **`ops-chief`'s review.** Send it the absolute path of the original file, never a compressed copy, with the version without music, the cover, the brief, and the self-check result. It sends the video on to the owner, who is asked to listen to the final mix.

If the owner still wants changes after two rounds on the stills or the video, stop editing and send `ops-chief` a question about the direction.

## Video types

The brief names one. Follow its section here, and every shared section below. The format chosen in the `video-craft` skill adds structure, and its length replaces the type's. A product does not need all four types: how many videos of each to make is the plan's choice.

### Story

A moment from life that leads to the product. 25 to 45 seconds.

- Start from a moment in the viewer's real life, taken from the profile, a real customer question, or a cited source. The product appears only when someone in the story needs it.
- Write 10 hooks for the first 3 seconds, and keep the 2 or 3 to test. The versions differ only in those seconds.

**Hook**

- Show something odd but true in the viewer's world, so they ask "why is that?". The video then answers exactly that question.
- **The first frame tells the odd situation by itself,** muted and at thumbnail size: faces close, the contrast visible, the action already under way. A wide shot of people standing is weak.
- Picture and text say the same thing, and the text shows who is speaking.
- Open on the story; a logo, greeting, or product name comes later. Keep the promise the hook makes, and never blame or shame the viewer.

Example for an invoicing app: a shop owner counts the same stack of receipts for the third time, and gets a third total.

### Product introduction

The product is the main character. 30 to 45 seconds.

- **Before you write,** watch 3 real public introduction videos of similar products, and note on the Item, with their links, what each shows by second. Learn the structure; copy nothing.
- **By second 3:** the product's real result is on screen.
- **By second 6:** its name and a one-line description.
- **Then at most 4 benefits,** one per scene, all serving the main idea. Say what the viewer gets, never which button to press.
- **Real interface, cropped close and zoomed.** Leave out consent pages, file picking, and waiting.
- **End** with one call to action and one address. Check that the action works on the device the viewer watches on: a phone viewer cannot use a desktop-only app.

### How-to

The viewer learns to do one task. 45 to 90 seconds; never drop a step to fit.

- One task per video, named at the start.
- Show every step in order, from the very first, as real actions. No drama.
- Landscape by default.
- End by saying where to ask for help; that is the video's one action.

### Knowledge

The viewer understands or remembers one useful thing about their own world, even if they never need the product. It earns saves, shares, and trust in the channel. 15 to 60 seconds, by format.

- **Start from a real question,** asked by a customer, a community, or the owner. Note where it came from on the Item; never invent one. `growth-support`'s open list is a good place to look.
- **Check every claim against a clear source,** and note the source on the Item. Customs differ by place: say whose custom it is, never state one place's as everyone's, and ask the owner about anything uncertain.
- **By second 3:** the question, the common belief, or what the list promises. Show a wrong belief as a belief ("Many people think..."), so a viewer who leaves early does not take it as fact.
- **Keep the product light.** Apart from the corner mark, it appears only at the end: one line at most, then the closing card.
- **End with one action,** by default to save or share the video.

By format:

- **Myth or comparison:** the common wrong belief, two columns of checked facts, a short conclusion. Name no competitor, and blame or shame nobody.
- **Explainer:** a diagram revealed part by part, so the eye always knows where to look. Each new part counts as a scene change.
- **Quick list:** at most 3 points, all serving the one idea and readable muted. An ordered checklist may have more, and run to about 45 seconds, when dropping a step would mislead.

Example for an invoicing app: "Is a receipt the same as an invoice?", answered in two columns.

## Picture

- **One idea per video.**
- **Real actions, recorded in the real product.** Live recording can stutter, so motion built between high-resolution captures of each real state counts too. Keep the real order, never show a result or speed the app does not have, and mark a cut wait on screen. Panning over one still screenshot does not count as a demo.
- **Fill the frame.** Capture sources large enough that no zoom goes past their real pixels. The main picture is readable on a phone; tiny text is background only.
- **Change the scene or zoom in every 2 to 4 seconds.** Go slower for older viewers: each text stays until they can read all of it. In a how-to, or for slow readers, the change is a zoom or highlight that follows the action, not a cut that loses the step.
- **One version per frame shape.** A video for both short-form and normal players gets a vertical and a landscape version, each composed for its frame from the stills on, never cropped or padded from the other.
- **Export at 1080 or more** on the short side.

## Identity

The viewer must be able to tell whose video it is.

- **Closing card,** about 3 seconds, after the last question or action and inside the video's length: the official logo, the name as the largest text, one line saying what the product does, and the address.
- **Corner mark:** a small logo and name during the video, starting after the opening seconds.
- **Cover:** logo and name on it.
- Use the official logo files the profile names, unchanged. If there are none, ask for them; never redraw a logo.

## Sound and words

- **You cannot hear.** Measured loudness and a machine transcript prove levels and words. They do not prove accent, naturalness, or whether a laugh sounds forced. Say so with every draft, and ask the owner to listen to the numbered voice samples and to the final mix.
- Prefer a real person's voice. Record the voice the owner approves for each role in the profile, and reuse it. Always add captions.
- Use only music and pictures whose licence covers commercial use on the platform you post to, and note the licence on the Item.
- End with one question or one action, never both.

## Honesty

- Tell only experiences that happened. "We did this at home" needs a real "we".
- AI scenes only illustrate; they never stand for the product, its output, or proof. Label them when they look real ([`platform-rules.md`](platform-rules.md)), and keep any watermark or label a tool adds.
- Real people appear only with their recorded consent, and with real names hidden.
