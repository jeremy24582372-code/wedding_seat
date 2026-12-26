/**
 * Canvas glitches: "show everything", layer drag and drop, view settings in undo
 * history, and the undo/redo keyboard shortcuts. Drives the real FloorPlan.
 */
import assert from 'node:assert/strict';
import { createHarness, findAll, installBrowserGlobals, renderHook, sleep, textOf } from './lib/component-harness.mjs';

installBrowserGlobals();
const harness = await createHarness();
const { default: FloorPlan } = await harness.load('/src/components/FloorPlan.jsx');
const { default: FloorPlanToolbar } = await harness.load('/src/components/FloorPlanToolbar.jsx');
const { default: FloorPlanLayerPanel } = await harness.load('/src/components/FloorPlanLayerPanel.jsx');
const EXPAND_COMPONENTS = new Set([FloorPlanToolbar, FloorPlanLayerPanel]);

function expandStatelessChildren(node) {
  if (Array.isArray(node)) return node.map(expandStatelessChildren);
  if (!node || typeof node !== 'object') return node;
  if (EXPAND_COMPONENTS.has(node.type)) {
    return expandStatelessChildren(node.type(node.props));
  }
  if (node.props && 'children' in node.props) {
    return { ...node, props: { ...node.props, children: expandStatelessChildren(node.props.children) } };
  }
  return node;
}
const { useUndoRedo } = await harness.load('/src/hooks/useUndoRedo.js');
const { buildInitialState } = await harness.load('/src/utils/seatingStateCore.js');
const { defaultTablePosition } = await harness.load('/src/utils/constants.js');
const { normalizeFloorPlanSettings } = await harness.load('/src/utils/workspaceSettings.js');
const { moveCanvasLayerToIndex } = await harness.load('/src/utils/canvasLayerOrder.js');

const cases = [];
const test = (name, run) => cases.push({ name, run });

const CARD = { width: 294, height: 376 };
const byClass = name => node => String(node.props.className ?? '').split(' ').includes(name);

function mountFloorPlan(props) {
  const session = { settings: normalizeFloorPlanSettings({}), props };
  session.hook = renderHook(() => FloorPlan({
    guests: [],
    positions: {},
    onUpdatePosition: () => {},
    ...session.props,
    floorPlanSettings: session.settings,
    onFloorPlanSettingsChange: update => {
      session.settings = normalizeFloorPlanSettings(update(session.settings));
      queueMicrotask(session.hook.rerender);
    },
  }));
  session.find = matches => findAll(expandStatelessChildren(session.hook.current), matches);
  return session;
}

// ── "show everything" ───────────────────────────────────────────

/** Clicks 全景 and returns what of each box ends up on screen. */
async function fit({ tables, positions = {}, venueElements = [], width = 1080, height = 700 }) {
  const session = mountFloorPlan({ tables, positions, venueElements });
  const viewport = {
    clientWidth: width,
    clientHeight: height,
    parentElement: null,
    scrolled: { left: 0, top: 0 },
    scrollTo(target) { this.scrolled = target; },
    addEventListener() {},
    removeEventListener() {},
    closest: () => null,
    querySelectorAll: () => tables.map(table => ({
      dataset: { tableId: table.id }, offsetWidth: CARD.width, offsetHeight: CARD.height,
    })),
  };
  session.find(byClass('floor-plan__viewport'))[0].props.ref.current = viewport;
  session.find(node => node.props['aria-label'] === '全景適應')[0].props.onClick();
  await sleep(20);

  const { zoom } = session.settings;
  const boxes = [
    ...tables.map((table, index) => ({ name: table.label, ...(positions[table.id] ?? defaultTablePosition(index)), ...CARD })),
    ...venueElements.map(element => ({ name: element.id, ...element })),
  ];
  const outside = boxes.filter(box => (
    box.x * zoom - viewport.scrolled.left < -0.5
    || (box.x + box.width) * zoom - viewport.scrolled.left > width + 0.5
    || box.y * zoom - viewport.scrolled.top < -0.5
    || (box.y + box.height) * zoom - viewport.scrolled.top > height + 0.5
  )).map(box => box.name);
  session.hook.unmount();
  return { zoom, outside };
}

const tablesOf = count => buildInitialState({ tableCount: count }).tables;

for (const [device, size] of [['desktop', { width: 1080, height: 700 }], ['mobile', { width: 390, height: 600 }]]) {
  test(`${device}: a new activity frames every table at its default position`, async () => {
    assert.deepEqual((await fit({ tables: tablesOf(10), ...size })).outside, []);
  });

  test(`${device}: after moving one table it still frames all of them`, async () => {
    const tables = tablesOf(10);
    const result = await fit({ tables, positions: { [tables[2].id]: { x: 1400, y: 1900 } }, ...size });
    assert.deepEqual(result.outside, []);
  });

  test(`${device}: about 40 tables fit`, async () => {
    const result = await fit({ tables: tablesOf(40), ...size });
    assert.deepEqual(result.outside, [], `zoom ${result.zoom}`);
  });
}

test('venue elements are framed too', async () => {
  const venueElements = [{ id: 'far-stage', type: 'rectangle', x: 2400, y: 2000, width: 200, height: 120 }];
  assert.deepEqual((await fit({ tables: tablesOf(4), venueElements })).outside, []);
});

test('a fitted zoom survives saving the settings', () => {
  assert.equal(normalizeFloorPlanSettings({ zoom: 0.16 }).zoom, 0.16);
});

test('zooming out at the lowest zoom stays there', async () => {
  const session = mountFloorPlan({ tables: tablesOf(4) });
  const press = async title => {
    session.find(node => node.props.title === title)[0].props.onClick();
    await sleep(5);
    return Math.round(session.settings.zoom * 100);
  };
  const seen = [];
  for (let step = 0; step < 9; step += 1) seen.push(await press('縮小畫布 (Zoom Out)'));
  assert.deepEqual(seen, [55, 45, 35, 25, 15, 10, 10, 10, 10]);
  assert.equal(await press('放大畫布 (Zoom In)'), 20);
  session.hook.unmount();
});

// ── layer panel drag and drop ───────────────────────────────────

test('dragging a layer moves the dragged item to where it is dropped', async () => {
  const tables = ['A', 'B', 'C', 'D'].map((label, index) => ({ ...tablesOf(4)[index], id: label, label }));
  const bottomToTop = tables.map(table => ({ kind: 'table', id: table.id }));

  for (const [dragged, target, expected] of [['A', 'D', 'BCDA'], ['D', 'A', 'DABC'], ['B', 'C', 'ACBD'], ['C', 'C', 'ABCD']]) {
    let order = bottomToTop;
    const session = mountFloorPlan({
      tables,
      canvasLayerOrder: order,
      onReorderCanvasLayerToIndex: (ref, index) => { order = moveCanvasLayerToIndex(order, ref, index); },
    });
    session.find(byClass('floor-plan__layer-trigger'))[0].props.onClick();
    await sleep(0);
    const item = label => session.find(byClass('floor-plan__layer-item'))
      .find(node => textOf(findAll(node, byClass('floor-plan__layer-name'))) === label);
    const dragEvent = { preventDefault() {}, dataTransfer: { setData() {} } };

    item(dragged).props.onDragStart(dragEvent);
    await sleep(0);
    item(target).props.onDrop(dragEvent);
    assert.equal(order.map(ref => ref.id).join(''), expected, `drag ${dragged} onto ${target}`);
    session.hook.unmount();
  }
});

// ── undo history holds content, not the view ────────────────────

test('view settings create no undo step, the canvas size does', async () => {
  const history = renderHook(() => useUndoRedo());
  const state = buildInitialState();
  let settings = normalizeFloorPlanSettings({});
  const capture = async patch => {
    settings = { ...settings, ...patch };
    history.current.capture(state, { floorPlanSettings: settings });
    await sleep(0);
  };

  await capture({});
  for (const patch of [{ zoom: 0.3 }, { snapEnabled: false }, { guidesEnabled: false }, { gridSize: 60 }, { tablesLocked: true }]) {
    await capture(patch);
    assert.equal(history.current.canUndo, false, JSON.stringify(patch));
  }

  await capture({ canvasWidth: 2400 });
  assert.equal(history.current.canUndo, true);
  const previous = history.current.undo();
  assert.deepEqual(previous.floorPlanSettings, { canvasWidth: 1850, canvasHeight: 2400 });
  // Restoring the canvas size leaves the zoom the user is at.
  assert.equal({ ...settings, ...previous.floorPlanSettings }.zoom, 0.3);
});

// ── keyboard ────────────────────────────────────────────────────

test('Ctrl+Z, Ctrl+Shift+Z and Ctrl+Y map to undo and redo', async () => {
  const { getHistoryShortcut } = await harness.load('/src/utils/historyShortcut.js');
  for (const [event, expected] of [
    [{ key: 'z', ctrlKey: true }, 'undo'],
    [{ key: 'z', metaKey: true }, 'undo'],
    [{ key: 'Z', ctrlKey: true, shiftKey: true }, 'redo'],
    [{ key: 'y', ctrlKey: true }, 'redo'],
    [{ key: 'Y', ctrlKey: true }, 'redo'],
    [{ key: 'y', metaKey: true }, null],
    [{ key: 'y', ctrlKey: true, altKey: true }, null],
    [{ key: 'z' }, null],
  ]) {
    assert.equal(getHistoryShortcut(event), expected, JSON.stringify(event));
  }
});

test('shortcuts leave text fields and open dialogs alone', async () => {
  const { isHistoryShortcutBlocked } = await harness.load('/src/utils/historyShortcut.js');
  const element = tag => ({
    isContentEditable: tag === 'contenteditable',
    closest: selector => (selector.split(', ').some(part => part.startsWith(tag === 'contenteditable' ? '[contenteditable]' : tag)) ? {} : null),
  });
  const page = (...dialogs) => ({ querySelectorAll: () => dialogs });
  const dialog = hidden => ({ closest: () => (hidden ? {} : null) });

  for (const tag of ['input', 'textarea', 'select', 'contenteditable']) {
    assert.equal(isHistoryShortcutBlocked({ target: element(tag) }, page()), true, tag);
  }
  assert.equal(isHistoryShortcutBlocked({ target: element('button') }, page()), false);
  assert.equal(isHistoryShortcutBlocked({ target: element('button') }, page(dialog(false))), true, 'open dialog');
  assert.equal(isHistoryShortcutBlocked({ target: element('button') }, page(dialog(true))), false, 'hidden dialog');
  assert.equal(isHistoryShortcutBlocked({ defaultPrevented: true }, page()), true);
});

// ── runner ──────────────────────────────────────────────────────

const failures = [];
for (const { name, run } of cases) {
  installBrowserGlobals();
  try {
    await run();
    console.log(`  ok   ${name}`);
  } catch (error) {
    failures.push(name);
    console.log(`  FAIL ${name}: ${String(error.message).split('\n')[0]}`);
  }
}
await harness.close();

if (failures.length > 0) {
  console.log(`Canvas glitches check failed: ${failures.length}/${cases.length}`);
  process.exit(1);
}
console.log(`Canvas glitches check passed (${cases.length} cases).`);
process.exit(0);
