# Google Vids

Use it for AI voices and background music. The video standard prefers a real person's voice; use an AI voice the owner approved for that role, or offer AI samples for the owner to choose from.

## Plan facts (gathered 2026-12-25, Google AI Pro; recheck before use)

- AI voice in Vietnamese and English: no limit on runs, up to 2,500 characters per scene and 50 audio clips per project.
- Built-in music: 50 clips of 30 seconds and 20 tracks of about 3 minutes a month. Check that its licence covers commercial use on the platform you post to, and check again before any paid ad.
- Avatars did not speak Vietnamese reliably: stiff lips and intonation.

## Voices

Take each role's voice from the product profile's **Approved voices**. For a new product or role, make the numbered samples the standard asks for, every one with the same line. An approval for one product or role does not carry over to another.

## Control the reading

1. **Accent.** Put an accent tag right before the line, such as `[northern Vietnamese Hanoi accent]`. It prevents drift that changes words. Take the accent from the profile.
2. **Feeling and pauses.** Type `[` in the script box for tags such as `[laughs]`, `[giggles]`, `[pause]`, `[serious]`, `[enthusiastic]`. Full stops, commas, and `…` give natural breaths.
3. **One sentence per scene,** so you can redo one line without exporting everything.
4. **Keep the spoken script apart from the on-screen text.** Spell web addresses, abbreviations, and foreign words as they sound: in Vietnamese, "example chấm com" for `example.com`, and "pê đê ép" for "PDF". Test each one. The screen keeps the correct spelling.
5. **Export.** Put the lines on scenes in one file, download the MP4, extract the sound with `ffmpeg`, and cut it at the silences into one `.wav` per line.

## Sound checks

You cannot hear, so measure. Run all of these on the voice before you cut the picture to it, and measure loudness again on the final mix:

1. **Pitch (median F0) of every line.** Vids sometimes jumps to a higher or female voice. Compare each line with the approved sample of the same voice. Our male voices sat at 100 to 150 Hz, and a line at 180 to 220 Hz was a jump: make that line again.
2. **Loudness.** With `ffmpeg` (`loudnorm`, `ebur128`), bring the voice and the final mix to -15 to -17 LUFS, with peaks below -1.5 dBFS and no line louder or softer than the rest.
3. **Transcript.** Run speech-to-text and compare it with the script word by word: dropped words, wrong numbers, badly read foreign words.
4. **Say what is unchecked,** as the standard's **Sound and words** section asks.
