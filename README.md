# Roleplay video editor

Builds the HRM668 roleplay video from separately recorded clips, following the script:
simple cuts in script order, with subtitles burned in at the bottom.

```bash
pip install faster-whisper
python3 tools/transcribe.py small.en clips/*.MOV > transcript.json
python3 tools/roleplay_edit.py align  script.md transcript.json edl.json
python3 tools/roleplay_edit.py render edl.json roleplay_edit.mp4
```

- `align` matches each clip's speech to the script's `**Name:** line` entries. It keeps the
  last complete take of each line and drops false starts, fillers before a line, mic checks
  and anything off-script. It writes `edl.json` with the cut list, the script lines that have
  no clip (`missing_lines`) and the clips that were not used (`unused_clips`).
- `render` cuts the clips, joins them in script order (1920x1080, 30 fps, loudness
  normalised), and burns in the subtitles. It also writes the subtitles as `.srt` and `.ass`.
- Subtitles use the script's wording when the line was read as written (80% or more of its
  words heard). Otherwise they use the words actually spoken.
