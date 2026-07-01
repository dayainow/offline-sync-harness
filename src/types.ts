export type SyncOperationStatus = "pending" | "syncing" | "synced" | "retrying" | "failed";

export interface SyncOperation<TPayload = unknown> {
  id: string;
  type: string;
  payload: TPayload;
  status: SyncOperationStatus;
  attempts: number;
  maxAttempts: number;
  idempotencyKey: string;
  createdAt: string;
  updatedAt: string;
  lastError?: string;
}

export interface SyncHandlerResult {
  ok: boolean;
  retryable?: boolean;
  error?: string;
}

export type SyncHandler = (operation: SyncOperation) => Promise<SyncHandlerResult> | SyncHandlerResult;

export interface OfflineSyncSnapshot {
  online: boolean;
  pending: number;
  synced: number;
  failed: number;
  operations: SyncOperation[];
}

export interface FlushResult {
  attempted: number;
  synced: number;
  retrying: number;
  failed: number;
  skippedOffline: boolean;
}

export interface OfflineSyncHarness {
  enqueue<TPayload>(type: string, payload: TPayload, options?: { maxAttempts?: number; idempotencyKey?: string }): SyncOperation<TPayload>;
  flush(): Promise<FlushResult>;
  getSnapshot(): OfflineSyncSnapshot;
  setOnline(online: boolean): void;
}
