# Dokumentasi Pendukung Skripsi — SiBing

Kumpulan dokumentasi pendukung penulisan skripsi (perancangan, pengujian, dan operasional) untuk proyek **SiBing (Sistem Informasi Bimbingan Skripsi)**.

| No | Dokumen | Isi |
|---|---|---|
| 1 | [01-kebutuhan.md](./01-kebutuhan.md) | Kebutuhan fungsional (FR-01…19) & non-fungsional (NFR-01…13) |
| 2 | [02-mockup.md](./02-mockup.md) | Wireframe desain antarmuka 7 halaman (+ gambar PNG di [mockup/](./mockup/)) |
| 3 | [03-alur-penggunaan.md](./03-alur-penggunaan.md) | Skenario alur penggunaan per peran + slot screenshot |
| 4 | [04-pengujian-blackbox.md](./04-pengujian-blackbox.md) | 46 kasus uji black box (BT-01…46) |
| 5 | [05-pengujian-ai.md](./05-pengujian-ai.md) | Hasil pengujian nyata mesin analisis AI (naskah sampel) |
| 6 | [06-kamus-data.md](./06-kamus-data.md) | Kamus data 12 tabel (tipe, constraint, relasi) |
| 7 | [07-deployment.md](./07-deployment.md) | Spesifikasi lingkungan, variabel `.env`, instalasi, deploy cPanel |
| 8 | [08-jadwal-penelitian.md](./08-jadwal-penelitian.md) | Jadwal penelitian & metodologi ringkas |

## Diagram pendukung (di `..`/root `docs/`)

- `../ERD.md` + `ERD.png` — Entity-Relationship
- `../use-case.md` + PNG — use case diagram
- `../activity.md` + PNG — activity diagram (analisis & bimbingan)
- `../sequence.md` + PNG — sequence diagram
- `../class-diagram.md` + PNG — class diagram
- `../dfd.md` + PNG — DFD level 0 & 1

## Sumber data

Semua angka dokumentasi diambil dari kode sumber nyata (`routes/`, `services/`, `middleware/`, `db/schema.sql`, `db/seed.js`) dan hasil eksekusi mesin analisis terhadap data demo (`budi.santoso`).