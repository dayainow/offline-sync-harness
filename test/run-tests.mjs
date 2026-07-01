import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { createOfflineSyncHarness, runOfflineRecoveryScenario } from "../dist/index.js";

const execFileAsync = promisify(execFile);

const sent = [];
const harness = createOfflineSyncHarness((operation) => {
  sent.push(operation.idempotencyKey);
  return { ok: true };
}, false);

harness.enqueue("favorite.add", { id: "book-301" }, { idempotencyKey: "favorite:add:book-301" });
const offlineFlush = await harness.flush();
assert.equal(offlineFlush.skippedOffline, true);
assert.equal(harness.getSnapshot().pending, 1);
assert.equal(sent.length, 0);

harness.setOnline(true);
const onlineFlush = await harness.flush();
assert.equal(onlineFlush.synced, 1);
assert.equal(harness.getSnapshot().synced, 1);
assert.deepEqual(sent, ["favorite:add:book-301"]);

let attempts = 0;
const retryHarness = createOfflineSyncHarness(() => {
  attempts += 1;
  return attempts < 2
    ? { ok: false, retryable: true, error: "temporary outage" }
    : { ok: true };
});
retryHarness.enqueue("note.save", { text: "offline memo" });
const first = await retryHarness.flush();
assert.equal(first.retrying, 1);
const second = await retryHarness.flush();
assert.equal(second.synced, 1);

const scenario = await runOfflineRecoveryScenario();
assert.equal(scenario.pending, 0);
assert.equal(scenario.synced, 1);

const { stdout } = await execFileAsync("node", ["bin/offline-sync-harness.mjs"]);
assert.match(stdout, /"synced": 1/);

console.log("offline-sync-harness: 6 checks passed");
