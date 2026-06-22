import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { analyzeSeatingConflicts } from '../src/utils/seatingConflicts.js';

const projectRoot = process.cwd();

function read(path) {
  return readFileSync(resolve(projectRoot, path), 'utf8');
}

function assertIncludes(source, fragments, message) {
  const missing = fragments.filter(fragment => !source.includes(fragment));
  assert.deepEqual(missing, [], message);
}

function seatArray(...ids) {
  return Array.from({ length: 10 }, (_, index) => ids[index] ?? null);
}

function guest(id, patch = {}) {
  return {
    id,
    name: id,
    category: '新郎親友',
    diet: '',
    source: 'manual',
    tableId: null,
    partyId: null,
    partyRole: 'primary',
    ...patch,
  };
}

const riskyState = {
  guests: [
    guest('g1', { tableId: 't2', diet: '素食' }),
    guest('g2', { tableId: 't2' }),
    guest('g3', { tableId: null }),
    guest('g4', { tableId: 't3' }),
    guest('g5', { tableId: 't3' }),
  ],
  tables: [
    { id: 'main', label: '主桌', seats: 10, guestIds: seatArray() },
    { id: 't2', label: '2桌', seats: 10, guestIds: seatArray('g1', 'g1', 'g2') },
    { id: 't3', label: '3桌', seats: 2, guestIds: ['g4', 'g5', 'g2'] },
  ],
  unassignedGuestIds: ['g3'],
  guestGroups: [
    {
      id: 'group-1',
      name: '必須同桌',
      guestIds: ['g1', 'g4'],
      preference: 'same-table',
      locked: false,
      notes: '',
    },
  ],
  lockedAssignments: {
    g3: true,
  },
};

const report = analyzeSeatingConflicts(riskyState);
const issueTypes = new Set(report.issues.map(issue => issue.type));
assert.equal(report.hasBlockingIssues, true, 'Risky state must have blocking conflict issues');
assert.ok(issueTypes.has('unassigned-guests'), 'Must detect unassigned guests');
assert.ok(issueTypes.has('duplicate-assignments'), 'Must detect duplicate guest assignments');
assert.ok(issueTypes.has('table-over-capacity'), 'Must detect table capacity overflow');
assert.ok(issueTypes.has('head-table-empty'), 'Must detect empty head table');
assert.ok(issueTypes.has('same-table-group'), 'Must detect split same-table groups');
assert.ok(issueTypes.has('locked-unseated-guests'), 'Must detect locked guests without seats');
assert.ok(issueTypes.has('diet-notes'), 'Must surface diet notes as non-blocking notices');
assert.ok(report.summary.error >= 2, 'Duplicate and capacity conflicts must be errors');
assert.ok(report.summary.warning >= 3, 'Unassigned, head table, group, and lock issues must be warnings');
assert.ok(report.summary.notice >= 1, 'Diet notes must be notices');

const cleanState = {
  guests: [guest('g1', { tableId: 'main' })],
  tables: [{ id: 'main', label: '主桌', seats: 10, guestIds: seatArray('g1') }],
  unassignedGuestIds: [],
  guestGroups: [],
  lockedAssignments: {},
};
const cleanReport = analyzeSeatingConflicts(cleanState);
assert.equal(cleanReport.hasBlockingIssues, false, 'A clean state must not have blocking issues');
assert.equal(cleanReport.summary.error, 0);
assert.equal(cleanReport.summary.warning, 0);

const dashboardSource = read('src/components/DashboardHome.jsx');
const dashboardCss = read('src/components/DashboardHome.css');
const autoSeatSource = read('src/hooks/useSeatingState.js');

assertIncludes(dashboardSource, [
  'analyzeSeatingConflicts',
  '衝突檢查',
  'formatConflictSummary',
  'dashboard.conflictReport.issues',
], 'Dashboard must render conflict checker output');
assertIncludes(dashboardCss, [
  '.dashboard-home__conflict-badge',
  '.dashboard-home__conflict-list',
  '.dashboard-home__conflict--error',
  '.dashboard-home__conflict--warning',
], 'Dashboard CSS must style conflict severities');
assertIncludes(autoSeatSource, [
  'buildAutoSeatFingerprint',
  'applyAutoSeatPlan',
  '座位資料已變更，請重新產生預覽。',
], 'Auto-seat must remain preview-first with fingerprint protection');

console.log('Phase 6 conflict checker smoke passed.');