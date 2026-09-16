CREATE TABLE users (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  email VARCHAR(150) NOT NULL,
  password VARCHAR(100) NOT NULL,
  role ENUM('mahasiswa', 'dosen', 'admin') NOT NULL,
  nim_nip VARCHAR(50),
  prodi VARCHAR(100),
  status ENUM('aktif', 'nonaktif') NOT NULL DEFAULT 'aktif',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_users_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE topik (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  nama VARCHAR(255) NOT NULL,
  prodi VARCHAR(100),
  aktif TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_topik_nama (nama)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE tahun_akademik (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  nama VARCHAR(50) NOT NULL,
  aktif TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_tahun_nama (nama)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE skripsi (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  judul VARCHAR(255) NOT NULL,
  topik_id INT UNSIGNED,
  status ENUM('draft', 'dikirim', 'dalam_review', 'direvisi', 'disetujui', 'ditolak') NOT NULL DEFAULT 'draft',
  summary TEXT,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_skripsi_user (user_id),
  UNIQUE KEY uq_skripsi_user (user_id),
  CONSTRAINT fk_skripsi_user FOREIGN KEY (user_id) REFERENCES users(id),
  CONSTRAINT fk_skripsi_topik FOREIGN KEY (topik_id) REFERENCES topik(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE pembimbing (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  skripsi_id INT UNSIGNED NOT NULL,
  dosen_id INT UNSIGNED NOT NULL,
  ke INT NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_pembimbing (skripsi_id, dosen_id),
  CONSTRAINT fk_pb_skripsi FOREIGN KEY (skripsi_id) REFERENCES skripsi(id),
  CONSTRAINT fk_pb_dosen FOREIGN KEY (dosen_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE files (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  skripsi_id INT UNSIGNED NOT NULL,
  user_id INT UNSIGNED NOT NULL,
  version INT NOT NULL DEFAULT 1,
  file_type ENUM('proposal', 'naskah', 'revisi') NOT NULL DEFAULT 'naskah',
  original_name VARCHAR(255) NOT NULL,
  filename VARCHAR(255) NOT NULL,
  mime VARCHAR(120),
  size INT UNSIGNED,
  uploaded_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_files_skripsi (skripsi_id),
  KEY idx_files_skripsi_type (skripsi_id, file_type),
  CONSTRAINT fk_files_skripsi FOREIGN KEY (skripsi_id) REFERENCES skripsi(id),
  CONSTRAINT fk_files_user FOREIGN KEY (user_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE analyses (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  file_id INT UNSIGNED NOT NULL,
  skripsi_id INT UNSIGNED NOT NULL,
  provider ENUM('offline', 'openai', 'mixed') NOT NULL DEFAULT 'offline',
  status ENUM('pending', 'processing', 'selesai', 'gagal') NOT NULL DEFAULT 'pending',
  overall INT,
  grammar INT,
  structure INT,
  format INT,
  `references` INT,
  summary TEXT,
  report_json LONGTEXT,
  error TEXT,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  analyzed_at DATETIME,
  KEY idx_analyses_file (file_id),
  KEY idx_analyses_skripsi (skripsi_id),
  CONSTRAINT fk_ana_file FOREIGN KEY (file_id) REFERENCES files(id),
  CONSTRAINT fk_ana_skripsi FOREIGN KEY (skripsi_id) REFERENCES skripsi(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE bimbingan (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  skripsi_id INT UNSIGNED NOT NULL,
  mahasiswa_id INT UNSIGNED NOT NULL,
  dosen_id INT UNSIGNED NOT NULL,
  subjek VARCHAR(200) NOT NULL,
  pesan TEXT,
  status ENUM('menunggu', 'diproses', 'selesai', 'ditolak') NOT NULL DEFAULT 'menunggu',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_bimbingan_skripsi (skripsi_id),
  KEY idx_bimbingan_dosen (dosen_id),
  KEY idx_bimbingan_mahasiswa (mahasiswa_id),
  CONSTRAINT fk_bim_skripsi FOREIGN KEY (skripsi_id) REFERENCES skripsi(id),
  CONSTRAINT fk_bim_mhs FOREIGN KEY (mahasiswa_id) REFERENCES users(id),
  CONSTRAINT fk_bim_dosen FOREIGN KEY (dosen_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE revisi (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  bimbingan_id INT UNSIGNED NOT NULL,
  sender_id INT UNSIGNED NOT NULL,
  sender_role ENUM('mahasiswa', 'dosen') NOT NULL,
  type ENUM('komentar', 'revisi', 'validasi') NOT NULL DEFAULT 'komentar',
  content TEXT,
  file_id INT UNSIGNED,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_revisi_bimbingan (bimbingan_id),
  CONSTRAINT fk_rev_bimbingan FOREIGN KEY (bimbingan_id) REFERENCES bimbingan(id),
  CONSTRAINT fk_rev_sender FOREIGN KEY (sender_id) REFERENCES users(id),
  CONSTRAINT fk_rev_file FOREIGN KEY (file_id) REFERENCES files(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE system_config (
  `key` VARCHAR(100) PRIMARY KEY,
  value TEXT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;