export interface BackupSummary {
  id: string;
  createdAt: string;
  schemaVersion: string;
  generationId: string;
  kind: "MANUAL" | "SAFETY";
  validationStatus: "VALID" | "INVALID" | "INCOMPATIBLE" | "MISSING";
  sizeBytes: number;
}

export interface RecoveryStatus {
  status: "IDLE" | "RESTART_REQUIRED" | "FAILED";
  message?: string;
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: "include",
    ...init,
    headers: {
      ...(init?.body && !(init.body instanceof FormData)
        ? { "Content-Type": "application/json" }
        : {}),
      ...init?.headers,
    },
  });
  if (!res.ok) {
    let message = `HTTP ${res.status}`;
    try {
      const data = (await res.json()) as { error?: { message?: string } };
      if (data?.error?.message) {
        message = data.error.message;
      }
    } catch {
      // ignore non-json
    }
    throw new Error(message);
  }
  return (await res.json()) as T;
}

export async function fetchBackups(): Promise<BackupSummary[]> {
  const res = await requestJson<{ items: BackupSummary[] }>("/api/v1/backups");
  return res.items;
}

export async function fetchRecoveryStatus(): Promise<RecoveryStatus> {
  return requestJson<RecoveryStatus>("/api/v1/backups/recovery-status");
}

export async function createManualBackup(): Promise<BackupSummary> {
  const res = await requestJson<{ backup: BackupSummary }>("/api/v1/backups", {
    method: "POST",
  });
  return res.backup;
}

export async function prepareBackupRestore(
  id: string,
): Promise<{ prepared: boolean; restartRequired: boolean; message: string }> {
  return requestJson<{
    prepared: boolean;
    restartRequired: boolean;
    message: string;
  }>(`/api/v1/backups/${encodeURIComponent(id)}/restore`, {
    method: "POST",
  });
}

export async function importBackupZip(file: File): Promise<BackupSummary> {
  const form = new FormData();
  form.append("file", file);
  const res = await requestJson<{ backup: BackupSummary }>(
    "/api/v1/backups/import",
    {
      method: "POST",
      body: form,
    },
  );
  return res.backup;
}

export function getExportBackupUrl(id: string): string {
  return `/api/v1/backups/${encodeURIComponent(id)}/export`;
}