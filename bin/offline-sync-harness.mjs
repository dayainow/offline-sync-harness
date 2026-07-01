#!/usr/bin/env node
import { runOfflineRecoveryScenario } from "../dist/index.js";

const snapshot = await runOfflineRecoveryScenario();
console.log(JSON.stringify(snapshot, null, 2));
if (snapshot.failed > 0 || snapshot.pending > 0) {
  process.exitCode = 1;
}
