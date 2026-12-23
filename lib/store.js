import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import path from "node:path";

let db;

export function database() {
  if (db) return db;
  const directory = path.join(process.cwd(), "data");
  mkdirSync(directory, { recursive: true });
  db = new DatabaseSync(path.join(directory, "workspace.sqlite"));
  db.exec(`
    CREATE TABLE IF NOT EXISTS documents (
      id TEXT PRIMARY KEY, title TEXT NOT NULL, kind TEXT NOT NULL,
      name TEXT NOT NULL, size INTEGER NOT NULL, created TEXT NOT NULL,
      content TEXT NOT NULL, file BLOB
    );
  `);
  return db;
}

export function documents() {
  return database().prepare(
    "SELECT id, title, kind, name, size, created, content FROM documents ORDER BY created DESC"
  ).all();
}
