import assert from 'node:assert/strict';
import { performManualSave } from '../src/utils/manualSave.js';

function createToastRecorder() {
  const calls = [];
  return {
    calls,
    toast: {
      warn: message => calls.push(['warn', message]),
      success: message => calls.push(['success', message]),
      error: message => calls.push(['error', message]),
    },
  };
}

{
  const { calls, toast } = createToastRecorder();
  let saveCalls = 0;

  const result = await performManualSave({
    firebaseStatus: 'unconfigured',
    saveNow: async () => { saveCalls += 1; },
    toast,
  });

  assert.deepEqual(result, { success: false, reason: 'unconfigured' });
  assert.equal(saveCalls, 0, 'local mode must not attempt a Firebase write');
  assert.deepEqual(calls, [['warn', '本機模式，無法儲存至 Firebase']]);
}

{
  const { calls, toast } = createToastRecorder();

  const result = await performManualSave({
    firebaseStatus: 'connected',
    saveNow: async () => {},
    toast,
  });

  assert.deepEqual(result, { success: true });
  assert.deepEqual(calls, [['success', '已手動儲存至 Firebase']]);
}

{
  const { calls, toast } = createToastRecorder();
  const failure = new Error('permission denied');

  const result = await performManualSave({
    firebaseStatus: 'disconnected',
    saveNow: async () => { throw failure; },
    toast,
  });

  assert.equal(result.success, false);
  assert.equal(result.error, failure);
  assert.deepEqual(calls, [['error', '手動儲存失敗：permission denied']]);
}

console.log('Manual save smoke passed.');
