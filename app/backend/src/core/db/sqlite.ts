import fs from "node:fs";
import path from "node:path";
import { createClient, type Client } from "@libsql/client";
import { drizzle, type LibSQLDatabase } from "drizzle-orm/libsql";
import * as schema from "./schema.js";

/**
 * NOTE (Wave 0 Driver): Currently uses `@libsql/client` + `drizzle-orm/libsql`,
 * which runs local libSQL (an open-source SQLite fork) via N-API prebuilt binaries
 * so Windows + Node v26 works without Python/node-gyp.
 */
export interface SqliteConnection {
  client: Client;
  db: LibSQLDatabase<typeof schema>;
  isInMemory: boolean;
  close: () => void;
}

export interface SqliteHealthStatus {
  ok: boolean;
  connected: boolean;
  isInMemory: boolean;
  journalMode: string;
  foreignKeys: number;
  busyTimeoutMs: number;
  fts5Supported: boolean;
}

function toSqliteUrl(databasePath: string): string {
  if (databasePath === ":memory:") {
    return ":memory:";
  }
  const absPath = path.resolve(databasePath);
  fs.mkdirSync(path.dirname(absPath), { recursive: true });
  return `file:${absPath.replace(/\\/g, "/")}`;
}

export async function createSqliteConnection(
  databasePath: string,
  busyTimeoutMs: number = 5000,
): Promise<SqliteConnection> {
  const isInMemory = databasePath === ":memory:";
  const url = toSqliteUrl(databasePath);
  const client = createClient({ url });

  if (!isInMemory) {
    await client.execute("PRAGMA journal_mode = WAL");
  }
  await client.execute("PRAGMA foreign_keys = ON");
  await client.execute(`PRAGMA busy_timeout = ${busyTimeoutMs}`);

  const db = drizzle(client, { schema });

  return {
    client,
    db,
    isInMemory,
    close: () => {
      client.close();
    },
  };
}

export async function checkSqliteHealth(
  client: Client,
  isInMemory: boolean,
): Promise<SqliteHealthStatus> {
  const ping = await client.execute("SELECT 1 AS ok");
  const journalRes = await client.execute("PRAGMA journal_mode");
  const fkRes = await client.execute("PRAGMA foreign_keys");
  const timeoutRes = await client.execute("PRAGMA busy_timeout");
  const compileRes = await client.execute("PRAGMA compile_options");

  const connected = Number(ping.rows[0]?.ok ?? 0) === 1;
  const journalMode = String(
    journalRes.rows[0]?.[0] ?? "unknown",
  ).toLowerCase();
  const foreignKeys = Number(fkRes.rows[0]?.[0] ?? 0);
  const busyTimeoutMs = Number(timeoutRes.rows[0]?.[0] ?? 0);
  const fts5Supported = compileRes.rows.some((row) =>
    String(row[0] ?? "").includes("ENABLE_FTS5"),
  );

  const walOk = isInMemory ? true : journalMode === "wal";
  const ok = connected && walOk && foreignKeys === 1 && fts5Supported;

  return {
    ok,
    connected,
    isInMemory,
    journalMode,
    foreignKeys,
    busyTimeoutMs,
    fts5Supported,
  };
}
