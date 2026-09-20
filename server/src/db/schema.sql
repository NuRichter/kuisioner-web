-- Satu tabel menampung seluruh sesi. Kolom answers dan attention_checks berisi JSON:
-- untuk skala ratusan responden ini lebih sederhana dan lebih cepat dibaca daripada
-- tabel per butir, tanpa kehilangan kemampuan ekspor kolom lebar.
CREATE TABLE IF NOT EXISTS responses (
  session_id             TEXT PRIMARY KEY,
  variant                TEXT NOT NULL CHECK (variant IN ('A', 'B')),
  status                 TEXT NOT NULL CHECK (status IN ('in_progress', 'terminated', 'completed')),
  terminated_at_question TEXT,
  selected_reference     TEXT,
  answers                TEXT NOT NULL DEFAULT '{}',
  attention_checks       TEXT NOT NULL DEFAULT '{"failedCount":0}',
  exclusion_flag         INTEGER NOT NULL DEFAULT 0,
  review_flag            INTEGER NOT NULL DEFAULT 0,
  current_step           INTEGER NOT NULL DEFAULT 0,
  created_at             TEXT NOT NULL,
  updated_at             TEXT NOT NULL,
  submitted_at           TEXT
);

CREATE INDEX IF NOT EXISTS idx_responses_status ON responses (status);
CREATE INDEX IF NOT EXISTS idx_responses_variant ON responses (variant);
CREATE INDEX IF NOT EXISTS idx_responses_submitted ON responses (submitted_at);
