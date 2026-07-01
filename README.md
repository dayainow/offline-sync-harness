# Offline Sync Harness

`offline-sync-harness`는 모바일 앱의 오프라인 저장, 재시도 큐, 네트워크 복구 시 동기화 흐름을 재현하는 TypeScript 하네스입니다.
AsyncStorage, SQLite, TanStack Query persist 같은 실제 저장소를 붙이기 전에도 동기화 정책을 작은 테스트로 검증할 수 있습니다.

## 주요 기능

- 오프라인 상태에서 작업을 큐에 적재
- 온라인 복구 시 순차 flush
- retryable / non-retryable 실패 분리
- 최대 재시도 횟수와 idempotency key 추적
- CLI로 기본 오프라인 복구 시나리오 실행

## 사용 예시

```ts
import { createOfflineSyncHarness } from "offline-sync-harness";

const sync = createOfflineSyncHarness(async (operation) => {
  await api.post("/favorites", operation.payload, {
    headers: { "Idempotency-Key": operation.idempotencyKey }
  });
  return { ok: true };
}, false);

sync.enqueue("favorite.add", { bookId: "301" });
await sync.flush(); // offline: skipped

sync.setOnline(true);
await sync.flush(); // synced
```

## 로컬 개발

```bash
npm install
npm test
```
