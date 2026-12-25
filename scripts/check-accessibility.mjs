import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHarness, findAll, renderHook, textOf } from './lib/component-harness.mjs';
import { createDndAnnouncements, dndScreenReaderInstructions } from '../src/utils/dndAnnouncements.js';

const cases = [];
const test = (name, run) => cases.push({ name, run });

/** CSS oklch() to linear sRGB, then WCAG relative luminance. */
function luminance([lightness, chroma, hue]) {
  const a = chroma * Math.cos((hue * Math.PI) / 180);
  const b = chroma * Math.sin((hue * Math.PI) / 180);
  const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const [red, green, blue] = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ].map(channel => Math.min(1, Math.max(0, channel)));
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

const contrast = (first, second) => {
  const [high, low] = [luminance(first), luminance(second)].sort((x, y) => y - x);
  return (high + 0.05) / (low + 0.05);
};

test('muted text reaches 4.5:1 on every surface it sits on', async () => {
  const css = await readFile('src/design-tokens.css', 'utf8');
  const token = name => {
    const match = css.match(new RegExp(`--${name}:\\s*oklch\\(([\\d.]+)%\\s+([\\d.]+)\\s+([\\d.]+)`));
    assert.ok(match, `${name} is an oklch colour`);
    return [Number(match[1]) / 100, Number(match[2]), Number(match[3])];
  };
  const muted = token('color-text-muted');
  for (const surface of ['bg-base', 'bg-card', 'bg-card-hover', 'bg-surface', 'bg-input']) {
    const ratio = contrast(muted, token(`color-${surface}`));
    assert.ok(ratio >= 4.5, `muted on ${surface}: ${ratio.toFixed(2)}`);
  }
});

const state = {
  guests: [{ id: 'a', name: '甲' }, { id: 'b', name: '乙' }],
  tables: [{ id: 't1', label: '1桌', seats: 3, guestIds: ['a', 'b', null] }],
  lockedAssignments: {},
};

test('drag announcements are Traditional Chinese and name the target', () => {
  const say = createDndAnnouncements(state);
  const active = { id: 'a', data: { current: { guestId: 'a' } } };
  const seat = seatIndex => ({ data: { current: { tableId: 't1', seatIndex } } });

  assert.equal(say.onDragStart({ active }), '已拿起甲。');
  assert.equal(say.onDragOver({ active, over: seat(1) }), '甲移到1桌 第 2 座（目前是乙）上方。');
  assert.equal(say.onDragEnd({ active, over: seat(2) }), '在1桌 第 3 座（空位）放下甲。');
  assert.equal(say.onDragEnd({ active, over: { data: { current: {} } } }), '在未分配名單放下甲。');
  assert.equal(say.onDragEnd({ active, over: null }), '已放下甲，座位沒有變動。');
  assert.equal(say.onDragCancel({ active }), '已取消移動甲。');
  assert.match(dndScreenReaderInstructions.draggable, /按 Escape 取消/);
});

const harness = await createHarness();

test('the move dialog offers empty seats first and marks swaps', async () => {
  const { default: SeatMoveDialog } = await harness.load('/src/components/SeatMoveDialog.jsx');
  const chosen = [];
  const dialog = renderHook(() => SeatMoveDialog({
    guest: state.guests[0],
    tables: state.tables,
    guests: state.guests,
    onConfirm: value => chosen.push(value),
    onClose: () => {},
  }), { runEffects: false });

  const options = findAll(dialog.current, node => node.type === 'option').map(node => textOf(node));
  assert.deepEqual(options.slice(-3), ['第 1 座（目前座位）', '第 2 座（與乙交換）', '第 3 座（空位）']);
  findAll(dialog.current, node => node.type === 'form')[0].props.onSubmit({ preventDefault() {} });
  assert.deepEqual(chosen, [{ tableId: 't1', seatIndex: 2, occupied: false }]);
});

test('a toast with an action stays while held and can be released', async () => {
  const { useToast } = await harness.load('/src/hooks/useToast.js');
  const hook = renderHook(() => useToast(20));
  const id = hook.current.toast.action('已移回', { label: '復原', onClick() {} }, 20);
  hook.current.hold(id);
  await new Promise(resolve => setTimeout(resolve, 60));
  assert.equal(hook.current.toasts[0].dismissing, false);
  hook.current.release(id);
  await new Promise(resolve => setTimeout(resolve, 60));
  assert.equal(hook.current.toasts[0].dismissing, true);
});

let failed = 0;
for (const { name, run } of cases) {
  try {
    await run();
    console.log(`✓ ${name}`);
  } catch (error) {
    failed += 1;
    console.error(`✗ ${name}\n`, error);
  }
}
await harness.close();
if (failed > 0) process.exit(1);
console.log(`Accessibility checks passed (${cases.length}).`);
