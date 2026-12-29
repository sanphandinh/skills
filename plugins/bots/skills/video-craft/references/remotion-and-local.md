# Remotion and the Local Build

The local build is HTML/SVG frames captured in headless Chrome and joined with `ffmpeg`.

## Which one

| | Remotion (React, TypeScript) | Local build |
|---|---|---|
| **Strength** | Smooth motion (springs, 3D tilt, camera moves, moving text), effects timed to the frame, reusable components | Full control of each still state, a slow clear pace, few packages |
| **Use for** | Introductions, before and after, app footage, moving text, and the text, product, and closing card around Flow clips | Slow how-tos that hold each step, exact diagrams and tables, a quick fix to one scene of a video built this way |
| **Watch for** | A heavier setup | Looks flat when stills are only cut together |

Measured 2026-12-25: Remotion rendered a 1080p video in about 15 seconds on our machine. Before first use for a business, check Remotion's current licence terms; if a paid licence applies, it needs the owner's approval.

## Set up Remotion

- Create the project in a scratch folder or a separate workspace, with `remotion`, `@remotion/cli`, and `@remotion/transitions`. Remotion's official agent skills (`npx remotion skills add`) may help; add them to that project only.
- Keep assets in `public/` (logo, fonts, captures, voice `.wav` files, music, effects), and text and timings in data files, apart from the components. Never reuse creative layouts or visual templates across videos, **but reuse technical utility scripts** (F0/loudnorm/whisper checks, contact-sheet builders, red-frame coordinate/safe-area validators).
- **Compute every position from its index and `frame`.** `Math.random()` flickers, because frames render in parallel.

## Motion

1. **Springs, not linear moves,** for cards, text, labels, and buttons: `spring({ frame, fps, config: { damping: 14, stiffness: 120 } })`, with damping 14 to 16 and stiffness 105 to 140.
2. **Depth.** `perspective: 1800` with a light `rotateY` of 6 to 12 degrees at a transition or for two cards side by side. A diagonal sheen across a product or logo card, over the logo and never altering it. A brand background with a soft gradient, slow pattern, and faint dust.
3. **Smooth zooms** to the spot that matters, rather than sudden cuts, above all for older viewers.
4. **Clear actions.** Show the whole screen with the spot circled, then zoom. The pointer arrives first, then clicks with a ripple. Build this only from real captures of each state.
5. **Voice first, light effects.** Set each `<Sequence>` from the measured length of its line. Use 3 to 5 soft effects (a whoosh at a transition, a chime at the logo, a pop at a click), below the voice and with a licence that covers the use.
6. **One composition per frame shape,** 1920×1080 and 1080×1920, sharing `public/`. In the vertical one, keep important text inside x 120 to 840 and y 288 to 1108.

## Flow clips with Remotion

The strongest mix for a story with a product:

- **First part, the feeling:** play the 1080p Flow clip with `<OffthreadVideo>`. A `playbackRate` of 0.71 to 0.85 gives gentle slow motion and avoids a frozen end on a 4-second clip.
- **Text over it:** a soft dark gradient at the top, with the hook and speech in the empty space above the heads, inside the safe area, clear of faces, eyes, and hands.
- **Last part, the answer:** a smooth move to the product's real interface or output, then the closing card.

## Lift a local build

- Replace a plain background with a gradient and a light brand pattern.
- Use captures at 2x to 3x and ease the zooms (cubic ease-in-out).
- Check a `tile` sheet made with `ffmpeg` from the exported MP4 for cut text and lost corners.
