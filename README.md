# Roleplay video editor

Builds the HRM668 roleplay video from separately recorded clips, following the script:
simple cuts in script order, with subtitles burned in at the bottom.

```bash
pip install faster-whisper
python3 tools/transcribe.py medium.en clips/* > transcript.json
python3 tools/roleplay_edit.py align script.md transcript.json edl.json [sources.json] [overrides.json]
python3 tools/cards.py cards/
python3 tools/render_full.py edl.json cards/ work/ roleplay_final.mp4   # finished video + .srt
```

`roleplay_edit.py render edl.json out.mp4` is the plain version: cuts and subtitles only.

To check the result line by line against the source clips (audio offset in ms, picture
offset in frames, longest frozen stretch in the output and in the source):

```bash
python3 tools/verify_sync.py roleplay_final.mp4 edl.json work/timeline.json
```

- `sources.json` maps each clip to a camera (`{"clip path": {"src": "A"}}`). Each camera's
  speaker is worked out from the lines its clips match, and each clip is then matched only
  against that speaker's lines. This settles lines that two people both say ("Yes, I agree.").
- `overrides.json` corrects a line's subtitle by hand (`{"36": "full corrected text"}`), and
  keeps the timing of every unchanged word.
- `render_full.py` adds the title card, a card for each scene, the props the script asks for
  (Nadiah's message, the task board, the action plan), the "One week later" card and the end
  card. It also adds a name-and-role chip for each speaker, a scene chip, the strategy labels
  as banners, and the subtitles. HDR phone clips are tone-mapped to SDR. Small clips are
  denoised, upscaled with Lanczos and lightly sharpened, and narrower clips get a blurred fill
  at the sides. Every line's loudness is matched to -16 LUFS.

- `align` matches each clip's speech to the script's `**Name:** line` entries. It keeps the
  last complete take of each line and drops false starts, fillers before a line, mic checks
  and anything off-script. It writes `edl.json` with the cut list, the script lines that have
  no clip (`missing_lines`) and the clips that were not used (`unused_clips`).
- `render` cuts the clips, joins them in script order (1920x1080, 30 fps, loudness
  normalised), and burns in the subtitles. It also writes the subtitles as `.srt` and `.ass`.
- On clean phone audio, subtitles follow the words actually spoken, so they never contradict the audio, but use the
  script's spelling. Misheard names and numbers ("Dinesh", "1%") are replaced by the script
  words they stand for, ad-libs ("So,", "I see.") are kept, and script words that weren't said
  are left out. Each segment in `edl.json` lists its `subtitle_words`. To correct a line by
  hand, set its `subtitle_override` to the full text, then run `render` again.
- On clips re-sent through a messaging app, the audio is too compressed for reliable
  transcription, so subtitles use the script's wording. Lead-in words such as "Yeah," and
  "So," are still kept.

## Single talking-head clip with HyperFrames

`tools/hyperframes_edit.py` writes a [HyperFrames](https://hyperframes.heygen.com) `index.html` for
one clip: subtitles that light up word by word, zooms only at the moments listed in `plan.json`,
and sound effects under the voice. The video plays muted and the cleaned voice (-16 LUFS) is its own
track at volume 1, so each effect's `volume` in the plan is relative to the voice (about 0.1-0.16,
i.e. roughly 15 dB under it). Sound effects come from `tools/sfx.py` (whoosh, thump, chime).

```bash
npx hyperframes init proj --example blank --non-interactive --skip-skills --skip-transcribe
python3 tools/hyperframes_edit.py stt.json plan.json proj/index.html   # stt.json: ElevenLabs Scribe
cd proj && npx hyperframes check && npx hyperframes render -q standard -o out.mp4
```
