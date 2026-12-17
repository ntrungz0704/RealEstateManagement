import fs from "node:fs";
import path from "node:path";
import { createClient, type Client } from "@libsql/client";
import { drizzle, type LibSQLDatabase } from "drizzle-orm/libsql";
import * as schema from "./schema.js";

export interface SqliteConnection {
  client: Client;
  db: LibSQLDatabase<typeof schema>;
  close: () => void;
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
  const url = toSqliteUrl(databasePath);
  const client = createClient({ url });

  if (databasePath !== ":memory:") {
    await client.execute("PRAGMA journal_mode = WAL");
  }
  await client.execute("PRAGMA foreign_keys = ON");
  await client.execute(`PRAGMA busy_timeout = ${busyTimeoutMs}`);

  const db = drizzle(client, { schema });

  return {
    client,
    db,
    close: () => {
      client.close();
    },
  };
}

export async function checkSqliteHealth(client: Client): Promise<{
  ok: boolean;
  journalMode: string;
  foreignKeys: number;
  fts5Supported: boolean;
}> {
  const ping = await client.execute("SELECT 1 AS ok");
  const journalRes = await client.execute("PRAGMA journal_mode");
  const fkRes = await client.execute("PRAGMA foreign_keys");
  const compileRes = await client.execute("PRAGMA compile_options");

  const ok = Number(ping.rows[0]?.ok ?? 0) === 1;
  const journalMode = String(journalRes.rows[0]?.[0] ?? "unknown");
  const foreignKeys = Number(fkRes.rows[0]?.[0] ?? 0);
  const fts5Supported = compileRes.rows.some((row) =>
    String(row[0] ?? "").includes("ENABLE_FTS5"),
  );

  return {
    ok,
    journalMode,
    foreignKeys,
    fts5Supported,
  };
}
