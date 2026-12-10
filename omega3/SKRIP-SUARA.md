# Skrip suara: Omega-3 StemLabs (45 s, 9:16)

Untuk anda jana sendiri di ElevenLabs. Selepas itu hantar fail audionya kepada saya, dan saya akan selaraskan masa setiap babak dengan suara.

## Tetapan
| Perkara | Nilai |
|---|---|
| Suara | **Imran - Malay Calm Narrator** |
| Voice ID | `3jxi1CZwNEucz07D3nOw` |
| Model | Eleven Multilingual v2 |
| Cadangan tetapan | Stability ~50%, Similarity ~75%, Style 0%, Speed ~0.95 |
| Format | MP3 44.1 kHz (atau WAV) |

Tetapan di atas hanya titik permulaan. Ubah jika bunyinya terlalu mendatar atau terlalu laju.

## Teks sedia tampal (satu baris = satu babak)

Ejaan sudah disesuaikan supaya Imran menyebutnya dengan betul. Contohnya, "seribu" ditulis dalam perkataan, dan singkatan dieja huruf demi huruf.

| # | Masa | Sasaran | Teks untuk ditampal |
|---|---|---|---|
| 1 | 0–6 s | ≤ 5.5 s | Tahukah anda? Tubuh kita hanya menghasilkan sedikit E-P-A dan D-H-A sendiri. |
| 2 | 6–12 s | ≤ 5.5 s | Sebab itu kita memerlukannya daripada makanan, seperti ikan berlemak dari laut sejuk Peru. |
| 3 | 12–18 s | ≤ 5.5 s | Minyaknya ditapis melalui penyulingan molekul, untuk mengurangkan logam berat dan bahan cemar. |
| 4 | 18–25 s | ≤ 6.5 s | E-P-A dan D-H-A menyokong kesihatan jantung. Pakar jantung menyarankan ikan berlemak, dua kali seminggu. |
| 5 | 25–31 s | ≤ 5.5 s | D-H-A pula banyak terdapat dalam otak, dan retina mata. |
| 6 | 31–39 s | ≤ 7.5 s | Stem Labs Omega Tiga Fish Oil, seribu miligram. Dibuat di New Zealand, halal JAKIM. |
| 7 | 39–45 s | ≤ 5.5 s | Jadikan omega tiga sebahagian rutin sihat anda. Stem Labs: dari laut, untuk anda. |

Kalau baris 3 atau 4 terlalu panjang, saya boleh panjangkan babak itu dan pendekkan babak lain. Jumlahnya kekal 45 s.

**Jika anda mahu satu fail sahaja**, tampal semua baris di atas sekali gus, dengan satu baris kosong antara babak. Jeda itu memudahkan saya memotong.

## Cara hantar
- **Pilihan A (paling mudah untuk saya):** 7 fail, `vo1.mp3` hingga `vo7.mp3`, satu bagi setiap babak.
- **Pilihan B:** satu fail `vo.mp3`. Saya potong mengikut jeda.

Letakkan fail dalam `omega3/assets/audio/` (commit ke cabang yang sama), atau hantar terus dalam sembang ini.

## Selepas saya terima suara
1. Saya ukur panjang setiap baris dan selaraskan masa setiap babak serta gelombang peralihan.
2. Saya tambah klip `<audio>` suara dalam `index.html`, dan kurangkan kesan bunyi ketika Imran bercakap.
3. Saya render MP4 akhir dan semak bunyi serta gambarnya.

## Peringatan sebelum disiarkan
- **KKLIU:** iklan produk kesihatan di Malaysia perlu kelulusan Lembaga Iklan Ubat (MAB), dan nombor KKLIU mesti dipaparkan. Babak 7 ada ruang `KKLIU xxxx/20xx`. Gantikan dengan nombor sebenar atau buang jika tidak berkenaan. Sila sahkan dengan KKM. Saya bukan peguam.
- **"Buatan New Zealand" dan "Halal JAKIM"** diambil daripada gambar produk. Saya tidak dapat mengesahkannya sendiri.
- Sumber fakta ada dalam `SKRIP.md`.
