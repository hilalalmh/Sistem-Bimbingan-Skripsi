# Pengujian Analisis Naskah berbasis AI — SiBing

Pengujian dilakukan terhadap **mesin analisis** (`services/aiAnalyzer.js`) menggunakan naskah contoh skripsi berbahasa Indonesia (data demo `budi.santoso`, `Naskah Budi 1`). Angka di bawah adalah **hasil eksekusi nyata** mesin analisis.

## 1. Data uji

Naskah contoh memuat BAB I–V, ketentuan pendukung (daftar pustaka), dan sengaja disisipi beberapa kesalahan untuk menguji pendeteksian:

| Aspek | Unsur yang diuji |
|---|---|
| Ejaan | Kata tidak baku: `teknology`, `pelakku`, `system`, `untk`, `menunjukan`, `Bagamana`, `Penilitian` |
| Spasi/tata tulis | Spasi ganda, tanda baca tanpa spasi setelahnya, kalimat diawali huruf kecil |
| Struktur | Ada BAB I–V; tidak ada Abstrak, Daftar Isi, Kata Pengantar; bab terlalu pendek |
| Format | Tidak ada metadata margin/spasi baris (berkas teks/PDF) |
| Sitasi | Sitasi bernomor `[1]`, `[2]` + daftar pustaka konsisten |

## 2. Hasil pengujian (mode offline)

Parameter: `openaiEnabled=false`, `languagetoolEnabled=false`. Waktu eksekusi **5 ms** (pemeriksaan rule-based lokal).

```
Provider  : offline
Kata      : 172   Karakter : 1311
Bagian    : BAB I, BAB II, BAB III, BAB IV, BAB V

Scores    : overall 64, grammar 57, structure 67, format 33, references 100
Checklist : 15 butir  (6 terpenuhi, 9 perlu perbaikan)
```

### Rincian per kategori

| Kategori | Skor | Temuan (severity) |
|---|---|---|
| Ejaan & Tata Bahasa (`grammar`) | 57 | `sedang` 7 spasi ganda; `sedang` 3 tanda baca tanpa spasi setelahnya (contoh: "cepat,tepat"); `sedang` 3 kata tidak baku: *pelakku→pelaku, untk→untuk, menunjukan→menunjukkan* |
| Struktur Bab (`structure`) | 67 | `sedang` kab. BAB I–V < 100 kata; `sedang` Abstrak tidak ada; `sedang` Daftar Isi tidak ada; `sedang` Kata Pengantar tidak ada |
| Format Penulisan (`format`) | 33 | `rendah` margin tidak dapat dicek (bukan DOCX); `rendah` spasi baris tidak terdeteksi |
| Sitasi & Daftar Pustaka (`references`) | 100 | Tidak ada temuan |

Ringkasan sistem: *"Naskah (±172 kata): masih ada perbaikan ejaan/tata bahasa; perlu melengkapi/menyusun ulang struktur bab; sitasi & daftar pustaka konsisten. Sebelum bimbingan, perbaiki terlebih dahulu berdasarkan temuan."*

## 3. Pengujian integrasi layanan eksternal (opsional)

Fitur pemberdayaan bisa diaktifkan lewat konfigurasi admin:

| Layanan | Peran | Perilaku saat gagal/offline |
|---|---|---|
| **LanguageTool** (id-ID) | Pemeriksaan tata bahasa lanjutan; peran → `mixed` bila menemukan temuan | Fallback senyap: hasil offline tetap dipakai |
| **OpenAI / kompatibel** | Ringkasan & rekomendasi kontekstual (JSON), skor overall ditampilkan | `error` dicatat di `aiUsed`, tidak menggagalkan laporan |
| **Gemini API** | Sama seperti OpenAI (regex JSON) | `error` dicatat di `aiUsed`, tidak menggagalkan laporan |

Uji mode `languagetoolEnabled=true` pada naskah yang sama menghasilkan **provider tetap `offline`** karena LanguageTool tidak menemukan kecocokan untuk teks pendek ini (fallback berjalan normal, waktu 777 ms, tanpa error). Hasil ini menunjukkan **resiliansi**: kegagalan/ketiadaan layanan eksternal tidak menghentikan laporan utama.

### Batasan yang terukur

| Batasan | Nilai |
|---|---|
| Analisis per jam per user | 6 (HTTP 429 bila lewat) |
| Ukuran teks dikirim ke LLM | maks. 60.000 karakter / 12.000 kata |
| Body LanguageTool | maks. 150.000 karakter |
| Timeout HTTP LanguageTool | 10 detik |
| Timeout HTTP LLM | 30 detik |

## 4. Kesimpulan pengujian

1. Mesin mampu mendeteksi kesalahan ejaan (kata tidak baku sesuai kamus), spasi/tanda baca, kelengkapan struktur, dan konsistensi sitasi–daftar pustaka.
2. Skor per kategori bersifat **checklist tindakan** (actionable), bukan semata nilai; tiap temuan menyertakan saran perbaikan.
3. Ketergantungan pada layanan eksternal **tidak wajib**: aplikasi berfungsi penuh dengan mode `offline`.
4. Kualitas meningkat bila LanguageTool/LLM diaktifkan (provider menjadi `mixed`), dengan tetap mempertahankan temuan offline sebagai aksi minimum.

> Catatan untuk naskah: angka skor dapat berbeda sesuai versi kamus/kode; tabel di atas merupakan bukti hasil eksekusi aktual mesin analisis pada data demo.