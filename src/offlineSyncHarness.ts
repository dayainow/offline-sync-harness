import { randomUUID } from "node:crypto";
import type {
  FlushResult,
  OfflineSyncHarness,
  OfflineSyncSnapshot,
  SyncHandler,
  SyncOperation
} from "./types.js";

function now(): string {
  return new Date().toISOString();
}

function cloneOperation<TPayload>(operation: SyncOperation<TPayload>): SyncOperation<TPayload> {
  return {
    ...operation,
    payload: structuredClone(operation.payload)
  };
}

export function createOfflineSyncHarness(handler: SyncHandler, initialOnline = true): OfflineSyncHarness {
  let online = initialOnline;
  let operations: SyncOperation[] = [];

  return {
    enqueue(type, payload, options = {}) {
      const timestamp = now();
      const operation: SyncOperation<typeof payload> = {
        id: randomUUID(),
        type,
        payload,
        status: "pending",
        attempts: 0,
        maxAttempts: options.maxAttempts ?? 3,
        idempotencyKey: options.idempotencyKey ?? `${type}:${randomUUID()}`,
        createdAt: timestamp,
        updatedAt: timestamp
      };
      operations = [...operations, operation as SyncOperation];
      return cloneOperation(operation);
    },
    async flush() {
      const result: FlushResult = {
        attempted: 0,
        synced: 0,
        retrying: 0,
        failed: 0,
        skippedOffline: !online
      };

      if (!online) {
        return result;
      }

      const nextOperations: SyncOperation[] = [];
      for (const operation of operations) {
        if (operation.status === "synced" || operation.status === "failed") {
          nextOperations.push(operation);
          continue;
        }

        result.attempted += 1;
        const syncing: SyncOperation = {
          ...operation,
          status: "syncing",
          attempts: operation.attempts + 1,
          updatedAt: now()
        };

        try {
          const response = await handler(syncing);
          if (response.ok) {
            nextOperations.push({
              ...syncing,
              status: "synced",
              lastError: undefined,
              updatedAt: now()
            });
            result.synced += 1;
            continue;
          }

          const shouldRetry = response.retryable !== false && syncing.attempts < syncing.maxAttempts;
          nextOperations.push({
            ...syncing,
            status: shouldRetry ? "retrying" : "failed",
            lastError: response.error ?? "sync failed",
            updatedAt: now()
          });
          if (shouldRetry) {
            result.retrying += 1;
          } else {
            result.failed += 1;
          }
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          const shouldRetry = syncing.attempts < syncing.maxAttempts;
          nextOperations.push({
            ...syncing,
            status: shouldRetry ? "retrying" : "failed",
            lastError: message,
            updatedAt: now()
          });
          if (shouldRetry) {
            result.retrying += 1;
          } else {
            result.failed += 1;
          }
        }
      }

      operations = nextOperations;
      return result;
    },
    getSnapshot(): OfflineSyncSnapshot {
      const snapshotOperations = operations.map((operation) => cloneOperation(operation));
      return {
        online,
        pending: snapshotOperations.filter(
          (operation) => operation.status === "pending" || operation.status === "retrying"
        ).length,
        synced: snapshotOperations.filter((operation) => operation.status === "synced").length,
        failed: snapshotOperations.filter((operation) => operation.status === "failed").length,
        operations: snapshotOperations
      };
    },
    setOnline(nextOnline) {
      online = nextOnline;
    }
  };
}

export async function runOfflineRecoveryScenario(): Promise<OfflineSyncSnapshot> {
  let firstAttempt = true;
  const harness = createOfflineSyncHarness(async () => {
    if (firstAttempt) {
      firstAttempt = false;
      return { ok: false, retryable: true, error: "network timeout" };
    }
    return { ok: true };
  }, false);

  harness.enqueue("favorite.add", { bookId: "301" });
  await harness.flush();
  harness.setOnline(true);
  await harness.flush();
  await harness.flush();
  return harness.getSnapshot();
}
