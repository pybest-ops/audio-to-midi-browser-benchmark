# Audio to MIDI Browser Benchmark & Comparison (2026)

> **Disclosure:** This repository is maintained by the developer of [SoundMIDI](https://soundmidi.com). Feature tables are compiled from each tool's publicly accessible pages as of December 2026 and may change over time. Pull requests correcting outdated limits or adding reproducible test clips and measurements are welcome.

Online audio-to-MIDI converters vary widely on four things musicians actually care about:

1. **Where the audio goes** — local in-browser inference (zero upload) vs. cloud upload with temporary storage.
2. **What is truly free** — whether raw `.mid`, edited `.mid`, and MusicXML (`.musicxml`) exports are free or gated behind accounts / paid export packs.
3. **File limits & quotas** — file size caps, duration caps, and daily conversion limits.
4. **Honest accuracy boundaries** — solo instruments vs. dense multi-instrument mixes with drums and reverb.

This repo documents those trade-offs transparently and provides a zero-dependency Node.js inspection script (`scripts/inspect-midi.mjs`) to verify Standard MIDI (`.mid`) track structure, PPQ, note-on counts, pitch ranges, and MusicXML 4.0 structure locally.

---

## 1. Free Online Audio-to-MIDI Converters Compared (December 2026)

| Tool | Processing | Account Required | Free Daily Limit | Free Raw `.mid` | Free Edited `.mid` | Free MusicXML | Published Free Limits | Best Fit |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **[SoundMIDI](https://soundmidi.com)** | Browser-local (Spotify Basic Pitch) | No | Unlimited (1 file at a time) | Yes | Yes ([Online MIDI Editor](https://soundmidi.com/midi-editor-online)) | Yes (MusicXML 4.0) | 100 MB / 5 min per file | Private local conversion, millisecond tuning, free edited MIDI & MuseScore-ready MusicXML |
| **[Spotify Basic Pitch](https://basicpitch.spotify.com/)** | Browser-local (open source, Apache-2.0) | No | Unlimited | Yes | No built-in editor | No | Browser memory | Clean open-source reference implementation |
| **[Stayput](https://stayput.dev/tools/mp3-to-midi)** | Browser-local (open source) | No | Unlimited | Yes | No | No | Device RAM / 5 min | Minimalist offline-friendly local MP3 to MIDI |
| **[SoundToMIDI](https://soundtomidi.com/)** | Browser-local | No | Unlimited | Yes | Paid export pack | Paid export pack | 100 MB / Browser RAM | Browser conversion with mic recording & passage selection |
| **[Audio-2-MIDI](https://audio-2-midi.com/)** | Browser-local | No | Unlimited | Yes | No | No | 40 MB | Quick no-login browser conversion |
| **[Audio-to-MIDI.io](https://audio-to-midi.io/)** | Cloud upload (24h expiry) | No | 10 / day | Yes | Browser refine | No | 50 MB / 5 min | Cloud-hosted quick conversions |
| **[ToMIDI](https://tomidi.org/)** | Browser / hybrid | Yes for `.mid` download | Unlimited preview | Account required | Browser editor | No | 10 min | Online preview before signing in |
| **[Klangio Piano2Notes](https://klang.io/piano2notes/)** | Cloud AI | Yes for full export | Short preview only | Paid for full | Paid | Paid for full | Short preview free | Dedicated commercial piano-to-sheet transcription |

*Note: SoundMIDI's browser-local Audio to MIDI, Online MIDI Editor, and MIDI to Sheet Music tools are 100% free with no account. Optional paid credits on soundmidi.com apply only to its separate server-side Optical Music Recognition tool ([Sheet Music to MIDI](https://soundmidi.com/sheet-music-to-midi)) for printed PDF/photo scores.*

---

## 2. How to Verify "Zero Upload" Privacy Yourself

A privacy policy saying *"files are deleted after conversion"* is not the same as *"files never leave your device."* For any converter claiming browser-local processing (including SoundMIDI, Spotify Basic Pitch, and Stayput), you can verify it in under 60 seconds:

1. Open the converter page in Chrome, Safari, Edge, or Firefox and open **DevTools → Network**.
2. Clear the Network log, then load a short 15–30 second MP3 or WAV clip.
3. On the first run, you should only see static app scripts and model weight fetches (on SoundMIDI, the static 0.9 MB `/models/basic-pitch/model.json` and shard weights) — **zero `POST`/`PUT` requests carrying your audio file**.
4. Once the model finishes loading into memory, disable Wi-Fi / toggle **Offline** in DevTools Network inside the same open tab and run a second audio file. A genuinely client-side converter continues decoding, transcribing, and generating `.mid` / `.musicxml` downloads with zero network traffic.

---

## 3. Honest Accuracy Boundaries (What Works vs. What Does Not)

Single-pass polyphonic audio-to-MIDI models (including Spotify Basic Pitch) predict simultaneous note frames, sharp onsets, and pitch contours from a single mixed waveform. Setting realistic expectations prevents wasted time:

| Audio Source | Typical Polyphonic MIDI Result | Practical Tip |
| --- | --- | --- |
| **Solo piano (dry / light reverb)** | High note & chord accuracy across both hands | Use Piano preset; heavy sustain pedal and cathedral reverb create smeared note tails |
| **Acoustic / clean electric guitar** | Clean arpeggios & melodies | Raise Min Note Length (`70–100 ms`) if pick transients trigger short ghost notes |
| **Clean vocal / flute / sax melody** | Strong single-line pitch + expressive bends | Keep pitch bends on and raise Split Sensitivity (`~0.34`) so vibrato stays one note |
| **Isolated bass stem** | Solid rhythmic fundamentals | Clamp Pitch Range to `C1–C4` to reject upper harmonic ghosts |
| **Full commercial song (drums + bass + guitar + vocals)** | Rough approximation — **all pitched notes merge into one MIDI file** | Single-pass audio-to-MIDI does **not** separate instruments into individual tracks. Separate stems first, or raise Note Sensitivity and narrow Pitch Range to isolate one register |

### Transparent Architecture Notes (SoundMIDI)
- **Cached neural frame re-tuning**: SoundMIDI decodes and resamples audio locally via `OfflineAudioContext` to 22.05 kHz mono, runs Spotify Basic Pitch (`@spotify/basic-pitch`, Apache-2.0) **once**, and caches the raw `frames`, `onsets`, and `contours` matrices in memory. Adjusting Note Sensitivity, Split Sensitivity, Min Note Length, or Pitch Range re-extracts notes in milliseconds without re-running TensorFlow.js.
- **Zero-dependency SMF Format 1 & MusicXML 4.0 encoders**: Exports Standard MIDI Format 1 (with chord-clustered IOI BPM estimation and Krumhansl-Schmuckler key detection) plus quantized MusicXML 4.0 Partwise (with automatic Middle C / `C4` Grand Staff splitting for MuseScore 4, Sibelius, Dorico, and Finale).

---

## 4. Reproducible MIDI & MusicXML Inspection Script

This repository includes a zero-dependency Node.js inspector (`scripts/inspect-midi.mjs`) and a verifiable public-domain sample pair from SoundMIDI's printed-score OMR benchmark (**J.S. Bach — Prelude No. 1 in C Major, BWV 846, Page 1**, processed via `homr 1.0 + music21`):

```bash
# Inspect Standard MIDI Format, PPQ, tracks, note-on counts & pitch ranges
node scripts/inspect-midi.mjs samples/bach-prelude-c-bwv846-page1.mid

# Inspect MusicXML 4.0 measures, staves & engraved note count
node scripts/inspect-midi.mjs samples/bach-prelude-c-bwv846-page1.musicxml
```

Verified output on `samples/bach-prelude-c-bwv846-page1.mid` and `.musicxml`:
- **MIDI Format**: SMF Format 1 (`3` tracks: Track 0 meta/tempo grid, Track 1 Right Hand = `216` note-ons `G3–A5`, Track 2 Left Hand = `72` note-ons `G2–E4`; total `288` sounding note-ons)
- **MusicXML 4.0**: `18` measures, `2` staves (Grand Staff treble + bass), `324` engraved pitched notes (`288` sounding MIDI note-ons after `36` tied continuations)

You can run `scripts/inspect-midi.mjs` on `.mid` or `.musicxml` files exported from **any** online converter to objectively compare track layout, PPQ resolution, note count, and pitch range.

---

## Links
- Live browser-local Audio to MIDI & MusicXML workbench: [https://soundmidi.com](https://soundmidi.com)
- Dedicated tools: [MP3 to MIDI](https://soundmidi.com/mp3-to-midi) · [WAV to MIDI](https://soundmidi.com/wav-to-midi) · [Online MIDI Editor](https://soundmidi.com/midi-editor-online) · [MIDI to Sheet Music](https://soundmidi.com/midi-to-sheet-music) · [Sheet Music to MIDI (OMR)](https://soundmidi.com/sheet-music-to-midi)
- License: MIT
