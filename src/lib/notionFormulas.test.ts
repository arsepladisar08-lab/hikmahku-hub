import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  addWorkdaysInclusive,
  applyLeaderRevisionRejection,
  computeAutoKanbanStatus,
  computeAutoPriority,
  computeHoldWorkdays,
  computeNotionTaskMetrics,
  countWorkdaysInclusive,
  extractGoogleDocsUrl,
  filterAndSortTrackerTasks,
  getSortedPersonelNames,
  getSubProjectOptions,
  parseSubProjectsList,
  VISIBLE_KANBAN_STATUSES
} from './notionFormulas';
import type { TaskRecord } from '../types/contract';

test('Hold working days matches Notion inclusive Mon-Fri rule', () => {
  // TSK-197: 2026-11-24 (Tue) to 2026-11-27 (Fri) = 4 workdays
  assert.equal(computeHoldWorkdays('2026-11-24', '2026-11-27'), 4);
  // TSK-194: single day hold 2026-11-24 to 2026-11-24 = 1 workday
  assert.equal(computeHoldWorkdays('2026-11-24', '2026-11-24'), 1);
  // TSK-168: 2026-10-30 (Fri) to 2026-11-10 (Tue) = 8 workdays
  assert.equal(computeHoldWorkdays('2026-10-30', '2026-11-10'), 8);
  // Open hold counts through todayIso (TSK-084: 2026-08-27 to 2026-12-02 = 70 workdays)
  assert.equal(computeHoldWorkdays('2026-08-27', '', '2026-12-02'), 70);
  // Invalid reverse hold range returns 0
  assert.equal(computeHoldWorkdays('2026-11-27', '2026-11-24'), 0);
});

test('Deadline formula adds Durasi + Revisi + Hold in working days and handles weekend starts', () => {
  // TSK-194: start 2026-11-17, dur=4, rev=3, hold=1 => total 8 workdays => 2026-11-26
  assert.equal(addWorkdaysInclusive('2026-11-17', 4 + 3 + 1), '2026-11-26');
  // TSK-195: start 2026-11-18, dur=4, rev=4, hold=0 => total 8 workdays => 2026-11-27
  assert.equal(addWorkdaysInclusive('2026-11-18', 4 + 4), '2026-11-27');
  // TSK-144: weekend start 2026-10-10 (Sat), dur=3 => Mon 12, Tue 13, Wed 14 => 2026-10-14
  assert.equal(addWorkdaysInclusive('2026-10-10', 3), '2026-10-14');
  // TSK-076: weekend start 2026-08-08 (Sat), dur=1 => Mon 2026-08-10
  assert.equal(addWorkdaysInclusive('2026-08-08', 1), '2026-08-10');
});

test('Matches 100% of closed Hold & Deadline records in public/notion-tasks-reference.json', () => {
  const raw = JSON.parse(
    fs.readFileSync('public/notion-tasks-reference.json', 'utf8')
  ) as Array<{
    id: string;
    tanggal_mulai: string;
    durasi_pengerjaan: number;
    durasi_revisi: number;
    mulai_hold: string;
    selesai_hold: string;
    hold_hari_kerja: number;
    tanggal_tenggat_terbaru: string;
  }>;

  for (const row of raw) {
    if (row.mulai_hold && row.selesai_hold) {
      assert.equal(
        countWorkdaysInclusive(row.mulai_hold, row.selesai_hold),
        row.hold_hari_kerja,
        `Hold mismatch on ${row.id}`
      );
    }
    if (row.tanggal_mulai && row.durasi_pengerjaan > 0) {
      const total = (row.durasi_pengerjaan || 0) + (row.durasi_revisi || 0) + (row.hold_hari_kerja || 0);
      assert.equal(
        addWorkdaysInclusive(row.tanggal_mulai, total),
        row.tanggal_tenggat_terbaru,
        `Due date mismatch on ${row.id}`
      );
    }
  }
});

test('computeNotionTaskMetrics calculates progress, hold, revisi, validation, and warnings', () => {
  const result = computeNotionTaskMetrics({
    jenis_tugas: 'Animasi',
    status_stages: ['Asetting', 'Asetting & Editing', 'Revisi'],
    tanggal_mulai: '2026-11-17',
    durasi_pengerjaan: 4,
    durasi_revisi: 3,
    mulai_hold: '2026-11-24',
    selesai_hold: '2026-11-24',
    todayIso: '2026-11-26'
  });

  assert.equal(result.hold_hari_kerja, 1);
  assert.equal(result.total_hari_kerja, 8);
  assert.equal(result.effective_due_date, '2026-11-26');
  assert.equal(result.progress_pct, 50);
  assert.equal(result.tahap_berikutnya, 'Editing');
  assert.equal(result.peringatan_deadline, 'Hari Ini!');
  assert.equal(result.validasi_status, 'Sesuai alur');
});

test('Task Tracker sorting supports Nama Personel (A-Z) and Tanggal Mulai (Terbaru-Lama)', () => {
  const baseTask = (overrides: Partial<TaskRecord>): TaskRecord => ({
    id: '1',
    project_id: 'P1',
    task_key: 'HIK-1',
    title: 'Tugas',
    description: '',
    status: 'TODO',
    priority: 'MEDIUM',
    assignee_email: 'a@hikmahku.internal',
    assignee_name: 'Zuhri',
    due_date: '2026-12-10',
    auto_deadline_rule: 'MANUAL',
    sla_days: 4,
    board_order: 1,
    file_id: '',
    file_url: '',
    file_name: '',
    comment_count: 0,
    is_archived: false,
    created_by: 'admin@hikmahku.internal',
    created_at: '2026-11-01T00:00:00Z',
    updated_at: '2026-11-01T00:00:00Z',
    is_seed: false,
    ...overrides
  });

  const sample: TaskRecord[] = [
    baseTask({ id: '1', assignee_name: 'Zuhri', tanggal_mulai: '2026-10-10' }),
    baseTask({ id: '2', assignee_name: 'Aisyah Putri', tanggal_mulai: '2026-11-25' }),
    baseTask({ id: '3', assignee_name: 'fadhilah ramadhana', tanggal_mulai: '2026-11-15' })
  ];

  // Personel A-Z (case-insensitive)
  const byName = filterAndSortTrackerTasks(sample, { sortBy: 'assignee_asc' });
  assert.deepEqual(
    byName.map((t) => t.assignee_name),
    ['Aisyah Putri', 'fadhilah ramadhana', 'Zuhri']
  );

  // Tanggal Mulai Terbaru -> Lama
  const byStartDesc = filterAndSortTrackerTasks(sample, { sortBy: 'start_desc' });
  assert.deepEqual(
    byStartDesc.map((t) => t.tanggal_mulai),
    ['2026-11-25', '2026-11-15', '2026-10-10']
  );

  // Personel dropdown sorted A-Z
  const sortedNames = getSortedPersonelNames(['Zuhri', 'Septian'], sample);
  assert.deepEqual(sortedNames, ['Aisyah Putri', 'fadhilah ramadhana', 'Septian', 'Zuhri']);
});

test('Sub Project helpers parse, merge per jenis tugas, and filter Task Tracker accurately', () => {
  assert.deepEqual(
    parseSubProjectsList(' Motion 2D, Explainer Modul, motion 2d , , Lab IPA '),
    ['Motion 2D', 'Explainer Modul', 'Lab IPA']
  );

  const animasiOpts = getSubProjectOptions('Animasi', 'Bab 1 Fisika, Motion 2D', [
    { jenis_tugas: 'Animasi', sub_project: 'Series Sains' },
    { jenis_tugas: 'Gambar', sub_project: 'Poster Kelas' }
  ]);
  assert.equal(animasiOpts[0], 'Bab 1 Fisika');
  assert.ok(animasiOpts.includes('Motion 2D'));
  assert.ok(animasiOpts.includes('Series Sains'));
  assert.ok(!animasiOpts.includes('Poster Kelas'));

  const makeTask = (id: string, sub_project: string): TaskRecord => ({
    id,
    project_id: 'P1',
    task_key: `HIK-${id}`,
    title: `Tugas ${id}`,
    description: '',
    status: 'TODO',
    priority: 'MEDIUM',
    assignee_email: 'a@hikmahku.internal',
    assignee_name: 'Aisyah',
    due_date: '2026-12-10',
    auto_deadline_rule: 'MANUAL',
    sla_days: 4,
    board_order: 1,
    file_id: '',
    file_url: '',
    file_name: '',
    comment_count: 0,
    is_archived: false,
    created_by: 'admin@hikmahku.internal',
    created_at: '2026-11-01T00:00:00Z',
    updated_at: '2026-11-01T00:00:00Z',
    is_seed: false,
    jenis_tugas: 'Animasi',
    sub_project
  });

  const tasks = [makeTask('1', 'Motion 2D'), makeTask('2', 'Explainer Modul')];
  assert.deepEqual(
    filterAndSortTrackerTasks(tasks, { filterSubProject: 'motion 2d' }).map((t) => t.id),
    ['1']
  );
  assert.deepEqual(
    filterAndSortTrackerTasks(tasks, { search: 'explainer' }).map((t) => t.id),
    ['2']
  );
});

test('computeAutoPriority derives URGENT/HIGH/MEDIUM/LOW from tanggal_digunakan', () => {
  const today = '2026-12-01';
  // < 7 days (including past/today) -> URGENT
  assert.equal(computeAutoPriority({ status: 'IN_PROGRESS', tanggal_digunakan: '2026-11-29' }, today), 'URGENT');
  assert.equal(computeAutoPriority({ status: 'IN_PROGRESS', tanggal_digunakan: '2026-12-01' }, today), 'URGENT');
  assert.equal(computeAutoPriority({ status: 'IN_PROGRESS', tanggal_digunakan: '2026-12-07' }, today), 'URGENT');
  // 7..13 days (< 2 pekan) -> HIGH
  assert.equal(computeAutoPriority({ status: 'IN_PROGRESS', tanggal_digunakan: '2026-12-08' }, today), 'HIGH');
  assert.equal(computeAutoPriority({ status: 'IN_PROGRESS', tanggal_digunakan: '2026-12-14' }, today), 'HIGH');
  // 14..20 days (< 3 pekan) -> MEDIUM
  assert.equal(computeAutoPriority({ status: 'IN_PROGRESS', tanggal_digunakan: '2026-12-15' }, today), 'MEDIUM');
  assert.equal(computeAutoPriority({ status: 'IN_PROGRESS', tanggal_digunakan: '2026-12-21' }, today), 'MEDIUM');
  // >= 21 days (< 1 bulan & lebih lama) -> LOW
  assert.equal(computeAutoPriority({ status: 'IN_PROGRESS', tanggal_digunakan: '2026-12-22' }, today), 'LOW');
  assert.equal(computeAutoPriority({ status: 'IN_PROGRESS', tanggal_digunakan: '2026-12-30' }, today), 'LOW');
  assert.equal(computeAutoPriority({ status: 'IN_PROGRESS', tanggal_digunakan: '2027-01-15' }, today), 'LOW');
  // Completed task -> LOW
  assert.equal(computeAutoPriority({ status: 'DONE', tanggal_digunakan: '2026-12-02' }, today), 'LOW');
});

test('computeAutoKanbanStatus maps stages, Hold -> TODO, Revisi -> IN_REVIEW, and Leader ACC -> DONE (no Backlog)', () => {
  assert.deepEqual([...VISIBLE_KANBAN_STATUSES], ['TODO', 'IN_PROGRESS', 'IN_REVIEW', 'DONE']);
  // Active production stages -> IN_PROGRESS
  assert.equal(computeAutoKanbanStatus({ status_stages: ['Asetting'] }), 'IN_PROGRESS');
  assert.equal(computeAutoKanbanStatus({ status_stages: ['Asetting', 'Asetting & Editing'] }), 'IN_PROGRESS');
  assert.equal(computeAutoKanbanStatus({ status_stages: ['Editing'] }), 'IN_PROGRESS');
  assert.equal(computeAutoKanbanStatus({ status_stages: ['Coding'] }), 'IN_PROGRESS');
  // Finishing without Leader ACC -> IN_REVIEW
  assert.equal(
    computeAutoKanbanStatus({ status_stages: ['Asetting', 'Editing', 'Finishing'], leader_approved: false }),
    'IN_REVIEW'
  );
  // Finishing + Revisi (ditolak Leader) -> stays IN_REVIEW
  assert.equal(
    computeAutoKanbanStatus({ status_stages: ['Asetting', 'Editing', 'Finishing', 'Revisi'], leader_approved: false }),
    'IN_REVIEW'
  );
  // Finishing with Leader ACC -> DONE
  assert.equal(
    computeAutoKanbanStatus({ status_stages: ['Asetting', 'Editing', 'Finishing'], leader_approved: true }),
    'DONE'
  );
  // Hold -> TODO (overrides other stages, Backlog removed completely)
  assert.equal(
    computeAutoKanbanStatus({ status_stages: ['Asetting', 'Hold'], mulai_hold: '2026-12-01' }),
    'TODO'
  );
  assert.equal(
    computeAutoKanbanStatus({ status_stages: ['Finishing', 'Hold'], leader_approved: true }),
    'TODO'
  );
  // Open mulai_hold without selesai_hold -> TODO
  assert.equal(
    computeAutoKanbanStatus({ status_stages: ['Editing'], mulai_hold: '2026-12-01', selesai_hold: '' }),
    'TODO'
  );
  // Legacy BACKLOG status or empty stages -> TODO
  assert.equal(computeAutoKanbanStatus({ status_stages: [], current_status: 'BACKLOG' }), 'TODO');
  assert.equal(computeAutoKanbanStatus({ status_stages: [] }), 'TODO');
});

test('applyLeaderRevisionRejection keeps task in IN_REVIEW with Revisi and adds +1 working day to deadline', () => {
  // Start 2026-12-01 (Tue), durasi 4 -> initial deadline = 2026-12-04 (Fri)
  const firstReject = applyLeaderRevisionRejection(
    {
      jenis_tugas: 'Animasi',
      status_stages: 'Asetting, Asetting & Editing, Editing, Finishing',
      tanggal_mulai: '2026-12-01',
      durasi_pengerjaan: 4,
      durasi_revisi: 0,
      due_date: '2026-12-04'
    },
    '2026-12-03'
  );
  assert.equal(firstReject.status, 'IN_REVIEW');
  assert.equal(firstReject.durasi_revisi, 1);
  assert.ok(firstReject.status_stages.includes('Finishing'));
  assert.ok(firstReject.status_stages.includes('Revisi'));
  assert.ok(!firstReject.status_stages.includes('Hold'));
  // Fri 2026-12-04 + 1 working day skips Sat/Sun -> Mon 2026-12-07
  assert.equal(firstReject.due_date, '2026-12-07');
  assert.equal(firstReject.tahap_berikutnya, 'Revisi (In Review)');

  // Second rejection increments durasi_revisi to 2 -> Tue 2026-12-08
  const secondReject = applyLeaderRevisionRejection(
    {
      jenis_tugas: 'Animasi',
      status_stages: firstReject.status_stages,
      tanggal_mulai: '2026-12-01',
      durasi_pengerjaan: 4,
      durasi_revisi: firstReject.durasi_revisi,
      due_date: firstReject.due_date
    },
    '2026-12-03'
  );
  assert.equal(secondReject.status, 'IN_REVIEW');
  assert.equal(secondReject.durasi_revisi, 2);
  assert.equal(secondReject.due_date, '2026-12-08');

  // Fallback when tanggal_mulai is blank still shifts due_date by +1 working day
  const noStartReject = applyLeaderRevisionRejection(
    {
      jenis_tugas: 'Gambar',
      status_stages: 'Asetting, Finishing',
      tanggal_mulai: '',
      durasi_pengerjaan: 1,
      durasi_revisi: 0,
      due_date: '2026-12-04'
    },
    '2026-12-03'
  );
  assert.equal(noStartReject.status, 'IN_REVIEW');
  assert.equal(noStartReject.durasi_revisi, 1);
  assert.equal(noStartReject.due_date, '2026-12-07');
});

test('extractGoogleDocsUrl finds Google Docs link inside task description notes', () => {
  assert.equal(
    extractGoogleDocsUrl('Brief naskah di https://docs.google.com/document/d/1AbCdEfGh/edit?usp=sharing, tolong dicek.'),
    'https://docs.google.com/document/d/1AbCdEfGh/edit?usp=sharing'
  );
  assert.equal(extractGoogleDocsUrl('Catatan tanpa tautan dokumen'), '');
  assert.equal(extractGoogleDocsUrl(''), '');
});

