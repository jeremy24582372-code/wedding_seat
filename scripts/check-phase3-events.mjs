import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { readAppSources } from './lib/read-module-sources.mjs';
import { buildInitialState } from '../src/utils/seatingStateCore.js';
import {
  CURRENT_EVENT_SETTING_ID,
  createIndexedDbPersistenceAdapter,
  createMemoryPersistenceDriver,
} from '../src/utils/indexedDbPersistence.js';

const projectRoot = process.cwd();

function read(path) {
  return readFileSync(resolve(projectRoot, path), 'utf8');
}

function assertIncludes(source, fragments, message) {
  const missing = fragments.filter(fragment => !source.includes(fragment));
  assert.deepEqual(missing, [], message);
}

function assertExcludes(source, fragments, message) {
  const present = fragments.filter(fragment => source.includes(fragment));
  assert.deepEqual(present, [], message);
}

function buildState(label) {
  const tableId = `table-${label}`;
  const guestId = `guest-${label}`;
  return {
    ...buildInitialState(),
    guests: [
      {
        id: guestId,
        name: `賓客 ${label}`,
        category: '新郎親友',
        diet: '',
        tableId,
        source: 'manual',
        partyId: null,
        partyRole: 'primary',
        nameEdited: false,
      },
    ],
    tables: [
      {
        id: tableId,
        label: `第 ${label} 桌`,
        seats: 10,
        guestIds: [guestId, null, null, null, null, null, null, null, null, null],
      },
    ],
    tablePositions: {
      [tableId]: { x: label.charCodeAt(0), y: label.charCodeAt(0) + 10 },
    },
    unassignedGuestIds: [],
    partyRows: [
      {
        id: `party-${label}`,
        sourceName: `賓客 ${label}`,
        category: '新郎親友',
        tableLabel: `第 ${label} 桌`,
        headcount: 1,
        guestIds: [guestId],
        source: 'manual',
      },
    ],
    lastSaved: `2026-06-22T00:00:0${label.charCodeAt(0) % 10}.000Z`,
  };
}

function assertStateLabel(state, label, message) {
  assert.equal(state.guests[0]?.name, `賓客 ${label}`, message);
  assert.equal(state.tables[0]?.label, `第 ${label} 桌`, message);
  assert.deepEqual(
    state.tables[0]?.guestIds.slice(0, 2),
    [`guest-${label}`, null],
    `${message} must preserve table seat order`
  );
}

const memoryDriver = createMemoryPersistenceDriver();
const adapter = createIndexedDbPersistenceAdapter({ driver: memoryDriver });

const first = await adapter.createEvent({ name: '婚禮 A', eventDate: '2027-01-23', appState: buildState('A') });
const second = await adapter.createEvent({ name: '婚禮 B', eventDate: '2027-02-14', appState: buildState('B') });
const third = await adapter.createEvent({ name: '婚禮 C', eventDate: '2027-03-08', appState: buildState('C') });

assert.equal(first.event.name, '婚禮 A');
assert.equal(second.event.name, '婚禮 B');
assert.equal(third.event.name, '婚禮 C');
assert.equal((await adapter.listEvents()).length, 3, 'Adapter must create at least 3 independent activities');
assert.equal(
  await memoryDriver.getSetting(CURRENT_EVENT_SETTING_ID),
  third.event.id,
  'Most recently created activity must become current'
);

const loadedFirst = await adapter.switchEvent(first.event.id);
assertStateLabel(loadedFirst.appState, 'A', 'Switching to first event must load first event state');

const updatedFirst = await adapter.updateEvent(first.event.id, {
  name: '婚禮 A 更新',
  eventDate: '2027-01-24',
  venueName: '測試會館',
});
assert.equal(updatedFirst.event.id, first.event.id, 'Editing an event must preserve the event id');
assert.equal(updatedFirst.event.name, '婚禮 A 更新', 'Editing an event must update the event name');
assert.equal(updatedFirst.event.eventDate, '2027-01-24', 'Editing an event must update the event date');
assert.equal(updatedFirst.event.venueName, '測試會館', 'Editing an event must update the venue name');
assertStateLabel(updatedFirst.appState, 'A', 'Editing event metadata must preserve the activity seating state');

const reloadedUpdatedFirst = await adapter.switchEvent(first.event.id);
assert.equal(reloadedUpdatedFirst.event.name, '婚禮 A 更新', 'Updated event metadata must persist after reload');
assertStateLabel(reloadedUpdatedFirst.appState, 'A', 'Reloading an edited event must preserve the activity state');

await adapter.saveState(buildState('Z'));
const reloadedSecond = await adapter.switchEvent(second.event.id);
assertStateLabel(reloadedSecond.appState, 'B', 'Saving current event must not mutate a different event');

const duplicate = await adapter.duplicateEvent(second.event.id, { name: '婚禮 B 複本' });
assert.notEqual(duplicate.event.id, second.event.id, 'Duplicated event must get a new id');
assert.equal(duplicate.event.name, '婚禮 B 複本', 'Duplicated event must use requested name');
assertStateLabel(duplicate.appState, 'B', 'Duplicated event must copy source appState');

const afterDeletingThird = await adapter.deleteEvent(third.event.id);
assert.equal(afterDeletingThird.events.some(event => event.id === third.event.id), false, 'Deleted event must leave the list');
assertStateLabel(
  (await adapter.switchEvent(second.event.id)).appState,
  'B',
  'Deleting a different event must not damage remaining event snapshots'
);

await adapter.deleteEvent(second.event.id);
await adapter.deleteEvent(first.event.id);
const afterDeletingLastKnown = await adapter.deleteEvent(duplicate.event.id);
assert.equal(afterDeletingLastKnown.events.length, 1, 'Deleting the last event must create a replacement blank event');
assert.equal(
  await memoryDriver.getSetting(CURRENT_EVENT_SETTING_ID),
  afterDeletingLastKnown.event.id,
  'Current event setting must track the replacement blank event'
);

const adapterSource = read('src/utils/indexedDbPersistence.js');
const persistedStoreSource = read('src/hooks/usePersistedSeatingStore.js');
const seatingStateSource = read('src/hooks/useSeatingState.js');
const appSource = readAppSources(projectRoot);
const dashboardHomeSource = read('src/components/DashboardHome.jsx');
const eventManagerSource = read('src/components/EventManager.jsx');

assertIncludes(adapterSource, [
  'loadCurrentEvent',
  'createEvent',
  'switchEvent',
  'updateEvent',
  'duplicateEvent',
  'deleteEvent',
  'CURRENT_EVENT_SETTING_ID',
], 'IndexedDB adapter must expose the multi-activity contract');

assertIncludes(read('src/utils/localSaveCoordinator.js'), [
  'adapter.loadCurrentEvent',
  'adapter.createEvent',
  'adapter.switchEvent',
  'adapter.updateEvent',
  'adapter.duplicateEvent',
  'adapter.deleteEvent',
], 'Local save coordinator must reach activities only through the adapter boundary');

assertIncludes(persistedStoreSource, [
  'createEvent',
  'switchEvent',
  'updateEvent',
  'duplicateEvent',
  'deleteEvent',
  'events',
  'currentEvent',
], 'Persisted store must expose current event and event CRUD through the adapter boundary');

assertIncludes(seatingStateSource, [
  'events',
  'currentEvent',
  'createEvent',
  'switchEvent',
  'updateEvent',
  'duplicateEvent',
  'deleteEvent',
], 'useSeatingState must pass event controls to App without direct IndexedDB access');

assertIncludes(`${appSource}\n${eventManagerSource}`, [
  'EventManager',
  '建立活動',
  '切換活動',
  '編輯活動',
  '複製目前活動',
  '刪除目前活動',
  'buildEventDeleteConfirmConfig',
  'requestConfirm(buildEventDeleteConfirmConfig',
], 'Public UI must expose activity CRUD with delete confirmation');

assertIncludes(eventManagerSource, [
  "useState(false)",
  'handleToggleExpanded',
  '活動管理',
  'event-manager__compact',
  'aria-expanded="false"',
  'aria-controls="event-manager-panel"',
  'event-manager__panel',
  '收合',
  'ActivityDetailsDialog',
  'setCreateDialogOpen(true)',
  'setEditDialogOpen(true)',
  'role="dialog"',
  'aria-modal="true"',
  'aria-labelledby={titleId}',
  'event-manager__dialog-form',
  'event-details-title',
  'event-details-desc',
  'event-details-name',
  'name="name"',
  'event-details-date',
  'name="eventDate"',
  'event-details-venue',
  'name="venueName"',
], 'Activity creation and editing must happen inside a focused dialog with labelled fields');

assertExcludes(eventManagerSource, [
  'className="event-manager__create"',
  'aria-label="活動名稱"',
  'aria-label="活動日期"',
  'aria-label="活動場地"',
], 'Activity create fields must not be exposed in the top activity bar');

const updateSignature = eventManagerSource.match(/const handleUpdate = async \(\{([^}]*)\}\)/s)?.[1] ?? '';
assertExcludes(updateSignature, [
  'tableCount',
  'defaultTableCapacity',
  'defaultTableType',
  'seatingMode',
], 'Editing an activity must not submit setup defaults into the activity list record');

assertIncludes(eventManagerSource, [
  'const payload = {',
  'if (!isEditMode) {',
  "payload.tableCount = String(formData.get('tableCount') ?? tableCount);",
  "payload.defaultTableCapacity = String(formData.get('defaultTableCapacity') ?? defaultTableCapacity);",
  "payload.defaultTableType = String(formData.get('defaultTableType') ?? defaultTableType);",
  '{!isEditMode ? (',
], 'Create-only setup defaults must remain gated away from edit-mode activity details');

assertExcludes(eventManagerSource, [
  'event-details-seating-mode',
  'name="seatingMode"',
  '只排桌號',
  'table-only',
], 'The removed table-only seating mode must not remain in the activity creation dialog');

assertExcludes(dashboardHomeSource, [
  '直接建立帶有桌數、容量與已移除模式預設的新活動。',
], 'Activity entry copy must not write setup defaults into the activity list description');

console.log('Phase 3 multi-activity smoke passed.');
