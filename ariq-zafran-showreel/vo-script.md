# Skrip layar: Welcome to Ariq Zafran YT Channel (showreel, 15 detik, 16:9)

Tanpa voiceover dan tanpa musik. Suara hanya efek ElevenLabs (`eleven_text_to_sound_v2`
lewat `/v1/sound-generation`), semuanya di `assets/audio/`.

Timeline di `index.html` dirancang 24 detik lalu diputar 1,6× (`SPEED`) = 15 detik.
Detik di bawah ini detik video jadi; `AUDIO_PLAN` juga ditulis dalam detik video jadi.

| Detik | Babak | Teks di layar | Visual & transisi | Efek suara |
|---|---|---|---|---|
| 0.0–0.9 | Pembuka | — | gelap + asap merah tipis, garis laser tergambar dari tengah, berkedip | riser, laser |
| 0.9–2.6 | Welcome | Welcome | laser membuka seperti apertur jadi medan merah; kata dipotong 6 pita meluncur; kamera mundur; lubang di huruf "o" lalu kamera menembusnya | boom, slice, sub drop |
| 2.6–3.9 | to | to | serif italic di tengah cincin teks 3D berputar; cincin terbang lewat lensa | spin, whoosh |
| 3.9–5.9 | Ariq | Ariq | huruf dihantam dari 4 arah per ketukan; segitiga play 3D lalu terbang menembus lensa | hit ×4, whoosh |
| 5.9–7.6 | Zafran | ZAFRAN | cut ke putih; tumpukan outline melangkah per ketukan, baris tengah jadi merah | hit, shutter ×3, whoosh |
| 7.6–8.6 | Glitch | ARIQ / AZ / YT / Welcome | 6 panel kolase dengan pita bergeser | glitch ×2, whoosh |
| 8.6–10.8 | YT Channel | YT Channel | segitiga datar berputar dan ternyata benda 3D (momen istimewa) | shing, hit, slice + spin pelan (isi jeda) |
| 10.8–13.5 | Lockup | Welcome to / Ariq Zafran / YT Channel | kamera mundur menyingkap lockup; tombol Subscribe diklik | whoosh, slice, boom, pop, click, bell |
| 13.5–15.0 | Penutup | — | layar runtuh jadi garis laser, jadi titik, hitam (loop) | power down, laser |

## Prompt efek suara

| File | Prompt | Durasi |
|---|---|---|
| sfx-riser.mp3 | dark cinematic tension riser, reversed cymbal swelling up fast, ends abruptly | 1.6 s |
| sfx-riser-short.mp3 | sfx-riser.mp3 dipotong 0,5 dtk di depan (puncak jatuh di 0,9 dtk) | 1.1 s |
| sfx-boom.mp3 | massive cinematic sub bass boom impact with short dark tail | 2 s |
| sfx-whoosh.mp3 | fast aggressive whoosh swipe transition, airy and sharp | 0.8 s |
| sfx-hit.mp3 | punchy hard trailer drum hit, tight metallic slam, no reverb tail | 0.8 s |
| sfx-glitch.mp3 | digital glitch stutter burst, electronic data corruption, choppy | 1.2 s |
| sfx-click.mp3 | single crisp computer mouse click | 0.5 s |
| sfx-bell.mp3 | bright short notification bell ding | 1 s |
| sfx-laser.mp3 | sci-fi laser beam charging up, electric hum with light crackle | 1 s |
| sfx-slice.mp3 | rapid series of sharp sword slashes swishing past | 0.7 s |
| sfx-drop.mp3 | deep cinematic sub bass drop, diving down into a tunnel | 1.3 s |
| sfx-spin.mp3 | futuristic mechanical ring spinning up, smooth servo whir | 1.2 s |
| sfx-shutter.mp3 | heavy mechanical camera shutter clack, single shot | 0.5 s |
| sfx-shing.mp3 | metallic blade shing with bright shimmer ring | 0.9 s |
| sfx-pop.mp3 | soft bubbly user interface pop | 0.5 s |
| sfx-powerdown.mp3 | tape stop power down, pitch dropping fast | 1 s |
