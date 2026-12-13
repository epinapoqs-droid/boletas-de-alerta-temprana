import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';

const dbFile = process.env.DATABASE_PATH ?? path.join(process.cwd(), 'data', 'boletas-alerta-temprana.sqlite');
fs.mkdirSync(path.dirname(dbFile), { recursive: true });

const globalForDb = globalThis as typeof globalThis & { alertasDb?: Database.Database };

export const db = globalForDb.alertasDb ?? new Database(dbFile);
if (process.env.NODE_ENV !== 'production') globalForDb.alertasDb = db;

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS sections (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    grade TEXT NOT NULL DEFAULT '',
    school_year TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(name, grade, school_year)
  );

  CREATE TABLE IF NOT EXISTS students (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    section_id INTEGER NOT NULL REFERENCES sections(id) ON DELETE RESTRICT,
    student_number TEXT NOT NULL DEFAULT '',
    national_id TEXT NOT NULL DEFAULT '',
    first_name TEXT NOT NULL,
    first_surname TEXT NOT NULL DEFAULT '',
    second_surname TEXT NOT NULL DEFAULT '',
    student_phone TEXT NOT NULL DEFAULT '',
    student_email TEXT NOT NULL DEFAULT '',
    guardian_name TEXT NOT NULL DEFAULT '',
    guardian_phone TEXT NOT NULL DEFAULT '',
    guardian_email TEXT NOT NULL DEFAULT '',
    birth_date TEXT NOT NULL DEFAULT '',
    address TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE INDEX IF NOT EXISTS idx_students_section ON students(section_id);
  CREATE INDEX IF NOT EXISTS idx_students_name ON students(first_surname, first_name);
  CREATE INDEX IF NOT EXISTS idx_students_number ON students(student_number);

  CREATE TABLE IF NOT EXISTS boletas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    section_id INTEGER NOT NULL REFERENCES sections(id) ON DELETE RESTRICT,
    student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE RESTRICT,
    registration_date TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'Activada',
    observations TEXT NOT NULL DEFAULT '',
    activation_date TEXT NOT NULL DEFAULT '',
    closure_date TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE INDEX IF NOT EXISTS idx_boletas_section ON boletas(section_id);
  CREATE INDEX IF NOT EXISTS idx_boletas_student ON boletas(student_id);

  CREATE TABLE IF NOT EXISTS boleta_alerts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    boleta_id INTEGER NOT NULL REFERENCES boletas(id) ON DELETE CASCADE,
    alert_code INTEGER NOT NULL,
    UNIQUE(boleta_id, alert_code)
  );

  CREATE TABLE IF NOT EXISTS action_plans (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    boleta_id INTEGER NOT NULL REFERENCES boletas(id) ON DELETE CASCADE,
    action TEXT NOT NULL DEFAULT '',
    start_date TEXT NOT NULL DEFAULT '',
    end_date TEXT NOT NULL DEFAULT '',
    responsible TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    referred_institution TEXT NOT NULL DEFAULT ''
  );

  CREATE TABLE IF NOT EXISTS family_contacts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    boleta_id INTEGER NOT NULL REFERENCES boletas(id) ON DELETE CASCADE,
    contact_date TEXT NOT NULL DEFAULT '',
    channel TEXT NOT NULL DEFAULT '',
    person TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT ''
  );
`);

export function asId(value: string | number | undefined) {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}
