# Creatine dalam 60 Saat

Video explainer faceless, 60 saat, Bahasa Melayu santai, dalam dua format:

- `video/`: 16:9 (1920×1080, 30 fps)
- `video-vertical/`: 9:16 (1080×1920, 30 fps) untuk TikTok, Reels dan Shorts. Audio dan masa
  sama, layout disusun semula secara menegak. Semua teks berada dalam kawasan selamat
  (288–1248 px dari atas, 120–888 px dari kiri), supaya tak tertutup butang aplikasi.

Dibina dengan [HyperFrames](https://hyperframes.heygen.com): HTML + GSAP dirender ke MP4.

## Struktur

```
creatine/
  video/                    projek HyperFrames
    index.html              komposisi utama: babak, voiceover, muzik, kesan bunyi
    compositions/
      s1-hook.html          0.00–5.50   Hook
      s2-apa.html           5.50–13.30  Apa itu creatine
      s3-atp.html          13.30–26.35  Macam mana ia berfungsi (ATP)
      s4-kebaikan.html     26.35–34.80  Kebaikan
      s5-cara.html         34.80–45.15  Cara ambil
      s6-mitos.html        45.15–53.10  Mitos
      s7-penutup.html      53.10–60.00  Penutup
      hud.html              tag sudut + bar kemajuan sepanjang video
    assets/audio/           voiceover.mp3, music.mp3, kesan bunyi
  audio/vo_words.json       masa setiap perkataan voiceover (untuk selarikan animasi)
```

Masa setiap babak dan setiap animasi diambil dari `audio/vo_words.json`, jadi teks muncul
tepat bila suara menyebutnya. Kalau voiceover dijana semula, masa ini perlu dikemas kini.

## Render semula

```bash
cd creatine/video
npx --yes hyperframes@0.10.1 check
npx --yes hyperframes@0.10.1 render --quality looks -o ../creatine_preview.mp4

cd ../video-vertical
npx --yes hyperframes@0.10.1 render --quality looks -o ../creatine_preview_9x16.mp4
```

Untuk versi akhir guna `--quality delivery`.

## Sumber audio

- **Voiceover:** HeyGen Voice, suara awam "Tushar – Relaxed & Friendly" (lelaki), bahasa `ms`.
  HeyGen tiada suara asli Bahasa Melayu, jadi suara ini suara bukan-natif yang bercakap Melayu.
  Teks suara guna ejaan Melayu (kreatin, suplemen, monohidrat) supaya sebutan betul.
  Dinormalkan ke −16 LUFS, puncak −1.5 dBTP.
- **Muzik:** katalog muzik HeyGen, trek `b3edfcc45ff64234b8488c9d25de1f1e`
  ("light calm instructional background music, soft piano and warm pads"), volume 0.16,
  fade masuk 1.2 s, fade keluar 2.5 s.
- **Kesan bunyi:** whoosh, pop dan error dari pakej HyperFrames `media-use`, sumber Pixabay
  di bawah Pixabay Content License.

## Skrip (voiceover)

1. Selalu nampak geng gym minum serbuk ni? Itulah creatine. Tapi, apa benda sebenarnya?
2. Creatine ni bahan semula jadi. Badan kita buat sendiri, dan kita pun dapat dari daging merah dan ikan. Kebanyakannya disimpan dalam otot.
3. Bila korang angkat berat atau pecut, otot guna tenaga segera bernama ATP. Tapi ATP cepat habis. Creatine tolong isi semula tenaga tu dengan laju, jadi korang boleh buat beberapa rep lagi.
4. Bila digabung dengan latihan, ia boleh bantu tambah kekuatan dan saiz otot. Creatine pun antara supplement paling banyak dikaji dalam sukan.
5. Cara ambil? Creatine monohydrate, tiga hingga lima gram sehari, setiap hari. Masa tak penting sangat. Yang penting konsisten, dan minum air cukup.
6. Mitos: creatine ni steroid. Salah! Berat mungkin naik sikit, tapi tu kebanyakannya air dalam otot, bukan lemak.
7. Ada masalah buah pinggang atau kesihatan lain? Jumpa doktor dulu sebelum mula, ya.

## Fakta untuk disemak sebelum terbit

- Kebanyakan creatine badan disimpan dalam otot rangka (anggaran biasa ~95%; nombor ini
  sengaja tidak diletak dalam video).
- Dos 3–5 g sehari creatine monohydrate: cadangan biasa, dipercayai dari position stand
  International Society of Sports Nutrition (Kreider et al., 2017). Sahkan rujukan ini.
- Carta dalam babak 4 dan kaunter rep dalam babak 3 ialah ilustrasi, bukan data sebenar,
  dan ditanda begitu dalam video.
- Video ini untuk pengetahuan umum, bukan nasihat perubatan.
