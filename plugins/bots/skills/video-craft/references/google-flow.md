# Google Flow

Images with Nano Banana, clips with Veo or Omni. From Google's documentation, users' reports, and our own runs.

## Plan facts (gathered 2026-12-25, Google AI Pro; recheck before use)

- 1,000 credits a month, plus 50 a day.
- Images with Nano Banana 3 inside Flow used no credits in our runs, so perfect the start frame before you make a clip.
- A 4-second clip (Omni 1.2 Flash or Veo 3.1) used about 12 credits. Pro can upscale to 1080p on download.
- Pro clips made in Vietnam carried a small, faint Gemini star at the bottom right, plus the invisible SynthID. Keep both, and have the AI label switched on when posting.

## Keep one face across scenes

Text-to-video alone changes the face and clothes by the second scene. For a video with more than one scene:

1. **Identity card.** Make a front half-body portrait, or a 2×2 grid with front, three-quarter, and side views, on a plain grey background in flat, even light. Leave colour mood and dramatic light to the scenes. Describe one or two small, exact **anchor traits**, such as short salt-and-pepper hair or a fixed brown collared jacket. Of the results, keep the one with the right anchor traits, not the prettiest.
2. **Ingredients.** Save the card there. One run takes up to 3 reference images: main character, second character or clothes, place.
3. **Start frame per scene.** Use the card as reference, and open every scene prompt with the same **character lock** sentence, word for word. Check the number of people, gender, clothes, and hands, and that there is no text, logo, or sign. Leave empty space above or below for text added later. For a close-up, do not ask for empty bands, because the model draws black bars; write "Fill the entire 9:16 frame, no black bars, no borders, no letterboxing, no text."
4. **Join in Scenebuilder.** **Extend** continues the same scene, action, or camera move with its light and clothes. **Jump To**, with the card in Ingredients, cuts to a new place.

## Prompts

Write in English, most important part first:

```text
[Shot size and angle] + [character lock and clothes] + [one action] + [place and light] + [camera move and style] + [ambient sound, and what to leave out]
```

For a series, use JSON. Keep `subject` identical, and change only `action`, `environment`, and `camera`:

```json
{
  "shot": "Medium close-up, vertical 9:16, 35mm film still",
  "subject": "Same 60-year-old shop owner from reference, short salt-and-pepper hair, warm laugh lines, dark brown collared jacket over beige shirt",
  "action": "Puts down a stack of receipts and gives a small relieved smile",
  "environment": "Small neighbourhood shop, winter morning sunlight, wooden counter, blurred shelves behind",
  "camera": "Slow gentle dolly push-in, 50mm lens, shallow depth of field",
  "audio": "Subtle natural shop ambience, no spoken dialogue",
  "constraints": "No text, no subtitles, no logos, natural authentic faces"
}
```

- Add the images the profile says to avoid to `constraints`.
- Describe colour temperature, light source, and contrast ("warm golden morning sunlight, soft natural shadows, authentic 35mm film grain"). A film's or director's name pulls in an actor's face or trips the filter.
- For an emotional story, plan the colours in the script: warm at the start, cooler at the problem, bright at the solution.

## Ten weak points to write around

1. Two people hugging or crossing in front of each other.
2. Hands with small, detailed objects: a writing pen, a readable phone screen, coins.
3. Any text, sign, document, or number. Add the real one in the assembly.
4. Mirrors and reflections.
5. Complex left-right asymmetry.
6. A sudden change of light inside one clip.
7. Several actions in a row. **One clear action per 4 to 8 second clip.**
8. A shot from straight above that hides the face.
9. Many extras acting close to the lens, or several people reacting in the same second. Stagger the reactions.
10. One long continuous performance. Cut it into short episodes.

## After the clip

- **Check a bad clip second by second before you make it again.** If seconds 0 to 2 are good and second 3 breaks, keep the good two and play them at 0.7x to 0.8x in the assembly.
- **Do not use Flow's speech for Vietnamese:** tones go wrong, sound gets filtered, and lips do not match. Ask for ambient sound only, or mute the clip, and add the approved voice in the assembly.
- Work at a person's pace and use no unknown third-party plugin for batches: both put the account at risk.
- Keep each Flow browser session to one small batch (max 1 video or 3–4 scenes, ≤40 tool turns, <150k tokens), write a manifest of saved clip paths in scratch, and close the session. Generate AI scenes in-house with Flow within available quota (do not outsource AI scene generation to Muse).
