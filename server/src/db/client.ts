import fs from "fs";
import path from "path";
import Database from "better-sqlite3";
import { config } from "../config";

let instance: Database.Database | null = null;

export function getDatabase(): Database.Database {
  if (instance) return instance;

  const dir = path.dirname(config.databasePath);
  fs.mkdirSync(dir, { recursive: true });

  const db = new Database(config.databasePath);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");

  const schemaPath = path.join(__dirname, "schema.sql");
  db.exec(fs.readFileSync(schemaPath, "utf8"));

  instance = db;
  return db;
}

export function closeDatabase(): void {
  instance?.close();
  instance = null;
}
