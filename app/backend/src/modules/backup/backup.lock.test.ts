import { describe, expect, it } from "vitest";
import { MaintenanceLock, MaintenanceLockError } from "./backup.lock.js";

describe("WP-01 Maintenance Lock", () => {
  it("starts unlocked and returns read-only status", () => {
    const lock = new MaintenanceLock();
    const status = lock.getStatus();
    expect(status.locked).toBe(false);
    expect(status.operation).toBeNull();
    expect(status.acquiredAt).toBeNull();
    expect(Object.isFrozen(status)).toBe(true);
  });

  it("acquires BACKUP, blocks concurrent RESTORE/BACKUP, and releases deterministically", () => {
    const lock = new MaintenanceLock();
    const handle = lock.acquire("BACKUP");
    expect(lock.getStatus().locked).toBe(true);
    expect(lock.getStatus().operation).toBe("BACKUP");

    expect(() => lock.acquire("RESTORE")).toThrowError(MaintenanceLockError);
    expect(() => lock.acquire("BACKUP")).toThrowError(MaintenanceLockError);

    expect(() => lock.release("wrong-token")).toThrowError(
      MaintenanceLockError,
    );
    lock.release(handle.token);
    expect(lock.getStatus().locked).toBe(false);

    // Repeated release fails deterministically
    expect(() => lock.release(handle.token)).toThrowError(MaintenanceLockError);
  });

  it("allows exactly one winner under concurrent acquisition attempts", async () => {
    const lock = new MaintenanceLock();
    const attempts = await Promise.allSettled([
      Promise.resolve().then(() => lock.acquire("BACKUP")),
      Promise.resolve().then(() => lock.acquire("RESTORE")),
      Promise.resolve().then(() => lock.acquire("BACKUP")),
    ]);
    const fulfilled = attempts.filter((r) => r.status === "fulfilled");
    const rejected = attempts.filter((r) => r.status === "rejected");
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(2);
  });
});
