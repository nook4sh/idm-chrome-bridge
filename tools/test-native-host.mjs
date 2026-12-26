import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const hostExe = path.join(rootDir, 'host', 'publish', 'idm-bridge-host.exe');

assert.ok(fs.existsSync(hostExe), `Host executable not found at ${hostExe}`);

// 1. Test CLI --version & --doctor
const verOut = execFileSync(hostExe, ['--version'], { encoding: 'utf8' }).trim();
assert.match(verOut, /^\d+\.\d+\.\d+$/);
console.log(`[test:host] ✓ CLI --version returned ${verOut}`);

const docOut = execFileSync(hostExe, ['--doctor'], { encoding: 'utf8' });
assert.ok(docOut.includes('=== IDM Environment ==='), 'Expected IDM Environment section in --doctor');
console.log('[test:host] ✓ CLI --doctor diagnostic check passed');

// 2. Test Chrome Native Messaging binary framing protocol (4-byte uint32 LE + UTF-8 JSON)
console.log(`[test:host] Spawning Native Messaging Host: ${hostExe}`);
const child = spawn(hostExe, ['chrome-extension://mgcbijjpfhcplcmfhdchmneahbalbonp/', '--parent-window=0'], {
  stdio: ['pipe', 'pipe', 'pipe']
});

let rxBuf = Buffer.alloc(0);
const receivedMessages = [];
const waiters = [];

child.stdout.on('data', (chunk) => {
  rxBuf = Buffer.concat([rxBuf, chunk]);
  while (rxBuf.length >= 4) {
    const msgLen = rxBuf.readUInt32LE(0);
    if (rxBuf.length < 4 + msgLen) break;
    const jsonBytes = rxBuf.subarray(4, 4 + msgLen);
    rxBuf = rxBuf.subarray(4 + msgLen);
    const parsed = JSON.parse(jsonBytes.toString('utf8'));
    if (waiters.length > 0) {
      const resolve = waiters.shift();
      resolve(parsed);
    } else {
      receivedMessages.push(parsed);
    }
  }
});

child.stderr.on('data', (d) => {
  process.stderr.write(`[host stderr] ${d}`);
});

function nextMessage(timeoutMs = 5000) {
  if (receivedMessages.length > 0) {
    return Promise.resolve(receivedMessages.shift());
  }
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Timed out waiting for host message')), timeoutMs);
    waiters.push((msg) => {
      clearTimeout(timer);
      resolve(msg);
    });
  });
}

function sendNativeMessage(obj) {
  const payload = Buffer.from(JSON.stringify(obj), 'utf8');
  const header = Buffer.alloc(4);
  header.writeUInt32LE(payload.length, 0);
  child.stdin.write(Buffer.concat([header, payload]));
}

const t0 = performance.now();
const initMsg = await nextMessage();
const dtInit = (performance.now() - t0).toFixed(1);

assert.equal(initMsg.type, 'snapshot');
assert.equal(initMsg.isInitial, true);
assert.equal(initMsg.snapshot.ok, true);
assert.equal(typeof initMsg.snapshot.env.installed, 'boolean');
console.log(`[test:host] ✓ Received initial snapshot in ${dtInit}ms (IDM installed=${initMsg.snapshot.env.installed}, running=${initMsg.snapshot.env.running}, tasks=${initMsg.snapshot.env.totalCount})`);

if (initMsg.snapshot.tasks.length > 0) {
  const latest = initMsg.snapshot.tasks[0];
  assert.ok(typeof latest.categoryKey === 'string' && latest.categoryKey.length > 0, 'Expected categoryKey on task');
  assert.equal(typeof latest.fromBrowser, 'boolean');
  console.log(`[test:host]   Latest task [#${latest.id}]: '${latest.fileName}' (${latest.state}, catKey='${latest.categoryKey}', browser='${latest.sourceBrowser}')`);
}

// Test RPC ping
sendNativeMessage({ requestId: 'ping_1', action: 'ping' });
const pingRes = await nextMessage();
assert.equal(pingRes.type, 'response');
assert.equal(pingRes.requestId, 'ping_1');
assert.equal(pingRes.ok, true);
console.log('[test:host] ✓ RPC ping succeeded');

// Test RPC get_snapshot
const t1 = performance.now();
sendNativeMessage({ requestId: 'snap_2', action: 'get_snapshot', limit: 15 });
const snapRes = await nextMessage();
const dtSnap = (performance.now() - t1).toFixed(1);
assert.equal(snapRes.type, 'response');
assert.equal(snapRes.requestId, 'snap_2');
assert.equal(snapRes.ok, true);
assert.ok(Array.isArray(snapRes.snapshot.tasks));
console.log(`[test:host] ✓ RPC get_snapshot succeeded in ${dtSnap}ms`);

// A nonexistent task must not cause a stop command against IDM's current selection.
sendNativeMessage({ requestId: 'pause_missing', action: 'pause_task', taskId: -1 });
const missing = await nextMessage();
assert.equal(missing.requestId, 'pause_missing');
assert.equal(missing.ok, false);
assert.ok(['err_task_not_found', 'err_idm_not_running'].includes(missing.code));
assert.equal(missing.snapshot.ok, true);
console.log('[test:host] ✓ Invalid pause rejected with a refreshed snapshot');

// Test structured error code on unknown action
sendNativeMessage({ requestId: 'err_3', action: 'non_existent_action' });
const errRes = await nextMessage();
assert.equal(errRes.type, 'response');
assert.equal(errRes.requestId, 'err_3');
assert.equal(errRes.ok, false);
assert.equal(errRes.code, 'err_unknown_action');
console.log('[test:host] ✓ RPC structured error code verified');

// Verify clean shutdown on stdin EOF
const exitPromise = new Promise((resolve) => child.on('exit', (code) => resolve(code)));
child.stdin.end();
const exitCode = await exitPromise;
assert.equal(exitCode, 0);
console.log('[test:host] ✓ Host exited cleanly with code 0 on stdin EOF');
