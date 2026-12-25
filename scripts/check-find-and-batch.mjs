import assert from 'node:assert/strict';
import { createHarness, findAll, renderHook, textOf } from './lib/component-harness.mjs';
import { describeBatchPlan, planBatchAssignment } from '../src/utils/batchAssignment.js';

const cases = [];
const test = (name, run) => cases.push({ name, run });

const guest = id => ({ id, name: id });
const state = {
  guests: ['a', 'b', 'c', 'd', 'e'].map(guest),
  tables: [
    { id: 't1', label: '1桌', seats: 3, guestIds: ['a', null, null] },
    { id: 't2', label: '2桌', seats: 2, guestIds: ['b', null] },
  ],
  guestGroups: [{ id: 'g', name: '鎖定組', locked: true, guestIds: ['e'] }],
  lockedAssignments: { b: true },
};

test('a selection that fits moves everyone who is not locked or already there', () => {
  const plan = planBatchAssignment(state, ['a', 'b', 'c', 'd', 'e', 'c', 'gone'], 't1');
  assert.equal(plan.free, 2);
  assert.deepEqual(plan.movers.map(item => item.id), ['c', 'd']);
  assert.deepEqual(plan.alreadyThere.map(item => item.id), ['a']);
  assert.deepEqual(plan.locked.map(item => item.id), ['b', 'e']);
  assert.equal(plan.canApply, true);
  assert.match(describeBatchPlan(plan), /剩 2 個空位，可安排全部 2 位/);
  assert.match(describeBatchPlan(plan), /2 位已鎖定，不會移動：b、e/);
});

test('a selection over capacity cannot be applied at all', () => {
  const plan = planBatchAssignment(state, ['c', 'd'], 't2');
  assert.equal(plan.fits, false);
  assert.equal(plan.canApply, false);
  assert.match(describeBatchPlan(plan), /只剩 1 個空位.*2 位.*不會只安排一部分/);
});

const harness = await createHarness();

test('every conflict leads to its tables or guests, and all can be listed', async () => {
  const { default: ConflictList } = await harness.load('/src/components/ConflictList.jsx');
  const issues = Array.from({ length: 8 }, (_, index) => ({
    id: `issue-${index}`,
    severity: 'warning',
    title: `衝突 ${index}`,
    detail: '',
    tableIds: index === 0 ? ['t1'] : ['t1', 't2'],
    guestIds: index === 0 ? [] : ['c'],
  }));
  const located = [];
  const list = renderHook(() => ConflictList({ issues, state, onLocate: target => located.push(target) }));
  const heads = () => findAll(list.current, node => node.props.className === 'dashboard-home__conflict-head');
  const more = () => findAll(list.current, node => /conflict-more/.test(node.props.className ?? ''))[0];

  assert.equal(heads().length, 6);
  assert.equal(textOf(more()), '查看全部 8 項');
  more().props.onClick();
  await Promise.resolve();
  assert.equal(heads().length, 8);

  heads()[0].props.onClick();
  assert.equal(located.at(-1).tableId, 't1', 'one target: go straight there');
  heads()[1].props.onClick();
  await Promise.resolve();
  const targets = findAll(list.current, node => node.type === 'button' && !node.props.className);
  assert.deepEqual(targets.map(textOf), ['1桌', '2桌', 'c']);
  targets[2].props.onClick();
  assert.equal(located.at(-1).guestId, 'c');
});

let failed = 0;
for (const { name, run } of cases) {
  try {
    await run();
    console.log(`  ok   ${name}`);
  } catch (error) {
    failed += 1;
    console.error(`  FAIL ${name}\n`, error);
  }
}
await harness.close();
if (failed > 0) process.exit(1);
console.log(`Find and batch check passed (${cases.length} cases).`);
