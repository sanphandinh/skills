---
name: video-craft
description: "Video formats and production tools for brand-marketing. Use when choosing the format of a marketing video, or when making its pictures, voice, motion, or export with Google Flow, Google Vids, Remotion, or a local HTML/SVG and ffmpeg build."
---

# video-craft

How `brand-marketing` picks a video's format and runs the tools that make it. **Never depend on one tool:** pick the format for the goal and the viewer, then give each tool the part it does best.

This skill holds formats and tool technique only. The `brand-marketing` skill's `references/video-standard.md` sets the order of work, the rules of each video type, the approvals, and the quality bar, and wins wherever the two differ. Without that skill, stop and tell the requester.

Disclosed references, read when the step needs them:
- [`references/formats-matrix.md`](references/formats-matrix.md): nine formats with length, tools, and structure, and which suit which viewer; read before the outline.
- [`references/google-flow.md`](references/google-flow.md): keeping one face across scenes, prompts, and what AI video gets wrong; read before scripting or making an AI scene.
- [`references/google-vids.md`](references/google-vids.md): AI voices, spoken scripts, and the sound checks; read before making or checking a voice.
- [`references/remotion-and-local.md`](references/remotion-and-local.md): Remotion or a local build, motion technique, and mixing with Flow clips; read before building motion.

## Before using a tool

- **Read this product's values from its profile** in the bot's memory (`memory/products/<product>.md`): the tools and accounts allowed, approved voices, viewer, customs, words and images to avoid, and logo files. Use only the account the profile names, and check which one is active before you make anything. Ask through `ops-chief` for a missing value.
- **Tool facts go stale.** Every limit, credit cost, price, model name, and plan feature in the references was gathered on 2026-12-25. Recheck it in the tool or on its official page before you plan around it, and keep the newer value, with its date, in the bot's memory. Confirm with the tool's own credit counter before a large batch.
- **Work outside the bot's home & split sessions cleanly.** Create projects and install packages in a scratch folder or a separate workspace. Scope each browser/video worker to **1 tool and 1 coherent batch** (Flow alone, Vids alone, or Drive alone; e.g., 1 video or 3–4 scenes). At batch end, write a manifest of output file paths in scratch and close the session. Soft runaway check only: if a worker runs unusually long without nearing the goal, hand off at a clean boundary, never mid-step.
- **No polling & 2-strike circuit-breaker:** Never poll in loops; wait for async completion and stop after 3 repeated status checks. If the same tool, CLI, or browser error repeats **2 times in a row**, stop trial-and-error, verify syntax/state once, and if it still fails, capture the state and report back to Home.
- **Creative variety vs. technical utility reuse:** Never repeat creative formats, layouts, or templates across videos, **but reuse technical utility scripts** (F0/loudnorm/whisper audio checks, contact-sheet builders, red-frame coordinate/safe-area validators) so you do not rewrite tooling every run.
- Give AI tools synthetic data only, never a customer's.

## Which tool for which part

| Tool | Give it | Keep away from it |
|---|---|---|
| **Google Flow** | People, places, and mood in stories; background shots | Any text, sign, or number; the product's interface or output |
| **Google Vids** | AI voices and background music | Product pictures; avatars that speak Vietnamese |
| **Remotion** | Text, real product captures, comparisons, transitions, closing card; the final assembly over Flow clips | Realistic people and places |
| **HTML/SVG + headless Chrome + ffmpeg** | Slow, even steps; exact diagrams and tables; a quick fix to one scene of a video built this way | Stories, above all for older viewers: flat drawings carry less feeling |
| **Real recording** | The product's actions, and first-person shots | |

Text in the viewer's language, people's names, and everything the product shows come from real captures or the assembly tool, never from an AI picture or video. Any film showing an AI person or scene must carry a readable on-screen label in the viewer's language saying so; a generator's own watermark does not count.

## Where it fits in the order of work

The steps are those of `video-standard.md`; this is what to add at each.

1. **Outline:** choose the format, and note it and the tools on the video's Item. Check that the story could happen in real life. Plan AI scenes as short separate episodes, around the weak points in `google-flow.md`.
2. **Script:** for each scene add the shot size and angle, and the colour and light.
3. **Stills:** for AI people, make the identity card first, then each scene's start frame from it. For product UI highlights, capture every target element's `getBoundingClientRect()` at screenshot time and compute every red box mathematically from `(rect, crop, scale)` with 6–10 px clearance, zero text clipping, zero neighbor overlap, and pointer tips at the bottom-right corner of buttons. Put all stills on one overview sheet with the safe area drawn on it (in a 1080×1920 frame, x 120 to 840 and y 288 to 1108), AND open every individual still at full resolution (in small batches, ≤6 images per turn) to log one line per red box (which element it encloses, no clipped text) before sending.
4. **Voices:** make the numbered samples. After the owner chooses, make the full voice, run the sound checks in `google-vids.md`, and time every sentence; those times fix the cuts.
5. **Motion and sound:** make people and mood in Flow, one action per clip; assemble everything else in Remotion or the local build. Export captions as an `.srt` file too.
6. **Self-check:** for a one-film job in its own chat, render and self-check there (no separate render or verify worker; the sender is the second pair of eyes); otherwise run self-check on a verify worker (`lightweight` tier from `config/models.md`). Run coordinate/safe-area and audio scripts first, then make a contact sheet from the exported MP4 and inspect raw frames in small batches (≤6 images per turn) at phone size. In the draft, also name any AI watermark, that music and effects are unheard, and which AI label the owner must switch on.
