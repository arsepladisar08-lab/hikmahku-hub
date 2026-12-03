import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeDeadlineWarning,
  computeTaskProgress,
  isPlaceholderValue,
  isSimulationEnv,
  resolveExecUrl,
  resolveGoogleClientId
} from './envConfig';

test('isPlaceholderValue detects empty and template placeholder values', () => {
  assert.equal(isPlaceholderValue(''), true);
  assert.equal(isPlaceholderValue('   '), true);
  assert.equal(isPlaceholderValue(undefined), true);
  assert.equal(
    isPlaceholderValue('https://script.google.com/macros/s/REPLACE_WITH_DEPLOYMENT_ID/exec'),
    true
  );
  assert.equal(
    isPlaceholderValue('REPLACE_WITH_GOOGLE_OAUTH_CLIENT_ID.apps.googleusercontent.com'),
    true
  );
  assert.equal(
    isPlaceholderValue('https://script.google.com/macros/s/AKfycbx123456789/exec'),
    false
  );
  assert.equal(
    isPlaceholderValue('1234567890-abcdef.apps.googleusercontent.com'),
    false
  );
});

test('resolveExecUrl ignores placeholder build env and honors valid runtime URL', () => {
  const placeholder = 'https://script.google.com/macros/s/REPLACE_WITH_DEPLOYMENT_ID/exec';
  const realRuntime = 'https://script.google.com/macros/s/AKfycbRealDeploy/exec';

  assert.equal(resolveExecUrl(placeholder, ''), '');
  assert.equal(resolveExecUrl(placeholder, realRuntime), realRuntime);
  assert.equal(isSimulationEnv(placeholder), true);
  assert.equal(isSimulationEnv(realRuntime), false);
});

test('resolveGoogleClientId suppresses placeholder client IDs', () => {
  assert.equal(
    resolveGoogleClientId('REPLACE_WITH_GOOGLE_OAUTH_CLIENT_ID.apps.googleusercontent.com'),
    ''
  );
  assert.equal(
    resolveGoogleClientId('999999-realclient.apps.googleusercontent.com'),
    '999999-realclient.apps.googleusercontent.com'
  );
});

test('computeTaskProgress calculates pipeline progress and DONE state accurately', () => {
  assert.deepEqual(
    computeTaskProgress({ status: 'DONE', jenis_tugas: 'Animasi', status_stages: 'Asetting' }),
    { progress_pct: 100, tahap_berikutnya: 'Selesai' }
  );

  assert.deepEqual(
    computeTaskProgress({
      status: 'IN_PROGRESS',
      jenis_tugas: 'Animasi',
      status_stages: 'Asetting, Asetting & Editing'
    }),
    { progress_pct: 50, tahap_berikutnya: 'Editing' }
  );

  assert.deepEqual(
    computeTaskProgress({
      status: 'TODO',
      jenis_tugas: 'Gambar',
      status_stages: ''
    }),
    { progress_pct: 25, tahap_berikutnya: 'Asetting' }
  );
});

test('computeDeadlineWarning classifies Done, Terlambat, Hari Ini!, and On Progress', () => {
  assert.equal(
    computeDeadlineWarning({ status: 'DONE', due_date: '2026-01-01', todayIso: '2026-12-02' }),
    'Done'
  );
  assert.equal(
    computeDeadlineWarning({ status: 'IN_PROGRESS', due_date: '2026-12-01', todayIso: '2026-12-02' }),
    'Terlambat'
  );
  assert.equal(
    computeDeadlineWarning({ status: 'IN_PROGRESS', due_date: '2026-12-02', todayIso: '2026-12-02' }),
    'Hari Ini!'
  );
  assert.equal(
    computeDeadlineWarning({ status: 'TODO', due_date: '2026-12-05', todayIso: '2026-12-02' }),
    'On Progress'
  );
});
