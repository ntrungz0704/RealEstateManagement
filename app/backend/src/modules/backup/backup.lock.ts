import crypto from "node:crypto";

export type MaintenanceOperation = "BACKUP" | "RESTORE";

export interface MaintenanceLockHandle {
  readonly token: string;
  readonly operation: MaintenanceOperation;
  readonly acquiredAt: string;
}

export interface MaintenanceLockStatus {
  readonly locked: boolean;
  readonly operation: MaintenanceOperation | null;
  readonly acquiredAt: string | null;
}

export class MaintenanceLockError extends Error {
  constructor(
    public readonly code:
      "LOCK_ALREADY_HELD" | "LOCK_NOT_HELD" | "INVALID_LOCK_OWNER",
    message: string,
    public readonly statusCode: number = 409,
  ) {
    super(message);
    this.name = "MaintenanceLockError";
  }
}

export class MaintenanceLock {
  private active: MaintenanceLockHandle | null = null;

  acquire(operation: MaintenanceOperation): MaintenanceLockHandle {
    if (this.active !== null) {
      throw new MaintenanceLockError(
        "LOCK_ALREADY_HELD",
        `Hệ thống đang thực hiện tác vụ ${this.active.operation}, không thể bắt đầu ${operation}.`,
        409,
      );
    }
    const handle: MaintenanceLockHandle = {
      token: crypto.randomUUID(),
      operation,
      acquiredAt: new Date().toISOString(),
    };
    this.active = handle;
    return handle;
  }

  release(token: string): void {
    if (this.active === null) {
      throw new MaintenanceLockError(
        "LOCK_NOT_HELD",
        "Không có khóa bảo trì nào đang được giữ.",
        409,
      );
    }
    if (this.active.token !== token) {
      throw new MaintenanceLockError(
        "INVALID_LOCK_OWNER",
        "Token giải phóng khóa bảo trì không khớp với tác vụ đang giữ khóa.",
        409,
      );
    }
    this.active = null;
  }

  getStatus(): MaintenanceLockStatus {
    if (this.active === null) {
      return Object.freeze({
        locked: false,
        operation: null,
        acquiredAt: null,
      });
    }
    return Object.freeze({
      locked: true,
      operation: this.active.operation,
      acquiredAt: this.active.acquiredAt,
    });
  }
}

export const appMaintenanceLock = new MaintenanceLock();
