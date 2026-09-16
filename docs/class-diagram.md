# Class Diagram — Arsitektur & Model Data SiBing

Diagram ini mewakili arsitektur aplikasi (layer): **klien → rute (controller) → middleware & service → konfigurasi/database**, beserta kelas-kelas model data yang berpadan dengan tabel pada ERD.

## 1. Arsitektur aplikasi

```mermaid
classDiagram
    class ServerApp {
        +express app
        +listen(port)
        +trust proxy loopback
        +CORS & helmet
        +/api/health
        +/api/options
    }

    class AuthRoutes {
        +POST /register
        +POST /login
        +GET /me
        +POST /forgot
        +POST /reset
    }

    class SkripsiRoutes {
        +GET /
        +GET /:id
        +POST /
        +POST /:id/files
        +GET /files/:fileId/download
        +POST /:id/analyze
        +GET /analyses/:id
    }

    class BimbinganRoutes {
        +POST /
        +GET /
        +GET /:id
        +POST /:id/seen
        +POST /:id/komentar
        +POST /:id/revisi
        +POST /:id/validasi
    }

    class AdminRoutes {
        +GET /stats
        +CRUD /users
        +GET PUT /config
        +CRUD /topik
        +POST /tahun-akademik
        +POST /tahun-akademik/:id/aktif
        +POST DELETE /pembimbing
    }

    class AuthMiddleware {
        +sign(payload, version)
        +authenticate(req)
        +requireAuth
        +requireRole(...roles)
        +bumpTokenVersion(userId)
    }

    class UploadMiddleware {
        +multer storage (safe filename)
        +uploadLimiter 30/15 mnt
        +validateFileContent (magic bytes)
        +safeFilePath
    }

    class AsyncHandler {
        +ah(fn) wrapper
    }

    class DocumentParser {
        +extractDocx(filePath)
        +extractPdf(filePath)
        +extractText(filePath)
    }

    class AiAnalyzer {
        +checkGrammar(text, meta)
        +checkStructure(text)
        +checkFormat(text, meta)
        +checkReferences(text)
        +checkWithLanguageTool(text, config)
        +enhanceWithOpenAI(text, config)
        +enhanceWithGemini(text, config)
        +analyzeDocument(input)
    }

    class DbConfig {
        +initSchema()
        +getRow(sql, params)
        +getRows(sql, params)
        +runSql(sql, params)
        +closeDb()
    }

    ServerApp --> AuthRoutes
    ServerApp --> SkripsiRoutes
    ServerApp --> BimbinganRoutes
    ServerApp --> AdminRoutes
    ServerApp --> DbConfig

    AuthRoutes --> AuthMiddleware
    AuthRoutes --> DbConfig
    SkripsiRoutes --> AuthMiddleware
    SkripsiRoutes --> UploadMiddleware
    SkripsiRoutes --> DocumentParser
    SkripsiRoutes --> AiAnalyzer
    SkripsiRoutes --> DbConfig
    BimbinganRoutes --> AuthMiddleware
    BimbinganRoutes --> UploadMiddleware
    BimbinganRoutes --> DbConfig
    AdminRoutes --> AuthMiddleware
    AdminRoutes --> DbConfig

    AsyncHandler --> AuthRoutes
    AsyncHandler --> SkripsiRoutes
    AsyncHandler --> BimbinganRoutes
    AsyncHandler --> AdminRoutes
```

## 2. Model data (padan dengan tabel pada ERD)

```mermaid
classDiagram
    class User {
        +int id
        +string name
        +string email
        +string password (bcrypt)
        +enum role: mahasiswa|dosen|admin
        +string nim_nip
        +string prodi
        +enum status: aktif|nonaktif
        +int token_version
        +datetime created_at
    }

    class Skripsi {
        +int id
        +int user_id
        +string judul
        +int topik_id
        +enum status
        +text summary
        +datetime created_at, updated_at
    }

    class Topik {
        +int id
        +string nama
        +string prodi
        +tinyint aktif
    }

    class TahunAkademik {
        +int id
        +string nama
        +tinyint aktif
    }

    class Pembimbing {
        +int id
        +int skripsi_id
        +int dosen_id
        +int ke (urut)
    }

    class File {
        +int id
        +int skripsi_id
        +int user_id
        +int version
        +enum file_type: proposal|naskah|revisi
        +string original_name
        +string filename (aman)
        +string mime
        +int size
        +datetime uploaded_at
    }

    class Analisis {
        +int id
        +int file_id
        +int skripsi_id
        +enum provider: offline|openai|mixed
        +enum status: pending|processing|selesai|gagal
        +int overall, grammar, structure, format, ref_score
        +text summary
        +longtext report_json
    }

    class Bimbingan {
        +int id
        +int skripsi_id
        +int mahasiswa_id
        +int dosen_id
        +string subjek
        +text pesan
        +enum status: menunggu|diproses|selesai|ditolak
    }

    class Revisi {
        +int id
        +int bimbingan_id
        +int sender_id
        +enum sender_role
        +enum type: komentar|revisi|validasi
        +text content
        +int file_id (lampiran)
        +datetime created_at
    }

    class UserSeen {
        +int user_id
        +int bimbingan_id
        +int last_revisi_id
        +datetime updated_at
    }

    class User_seenPK {
        +PK gabungan (user_id, bimbingan_id)
    }

    User "1" o-- "0..1" Skripsi : memiliki
    Topik "0..1" o-- "0..*" Skripsi : dipilih
    Skripsi "1" o-- "1..*" Pembimbing : ditugaskan
    User "1" o-- "0..*" Pembimbing : dosen
    Skripsi "1" o-- "0..*" File : mempunyai
    User "1" o-- "0..*" File : mengunggah
    File "1" o-- "0..*" Analisis : dianalisis
    Skripsi "1" o-- "0..*" Bimbingan : memiliki alur
    Bimbingan "1" o-- "0..*" Revisi : berisi pesan
    File "0..1" o-- "0..*" Revisi : lampiran
    User "1" o-- "0..*" UserSeen : penanda baca
    Bimbingan "1" o-- "0..*" UserSeen : dibaca
    UserSeen --> User_seenPK : PK gabungan
```