import assert from 'node:assert/strict';
import { buildFloorDesignSvgExport } from '../src/utils/floorDesignImageExport.js';
import { buildWeddingFloorPrintHTML } from '../src/utils/floorPrintHTMLBuilder.js';
import { buildPrintHTML } from '../src/utils/printHTMLBuilder.js';
import { buildCateringPrintHTML, buildReceptionPrintHTML } from '../src/utils/venuePrintHTMLBuilder.js';
import {
  buildCateringSummary,
  buildSeatingDirectory,
  buildVenueSheets,
  getReportHeading,
} from '../src/utils/venueReports.js';

const cases = [];
const test = (name, run) => cases.push({ name, run });

const guest = (id, name, diet = '', tableId = null) => ({ id, name, diet, tableId, category: '同事', partyId: null });
const state = {
  guests: [
    guest('g1', '王小明', '素食', 't1'),
    guest('g2', '陳美麗', '葷', 't1'),
    guest('g3', '林大華', '不吃牛', 't2'),
    guest('g4', '<b>壞&人"</b>', '<img src=x>', 't2'),
    guest('g5', '張未定', '素食'),
  ],
  tables: [
    { id: 't1', label: '1桌', seats: 10, guestIds: ['g1', null, 'g2'] },
    { id: 't2', label: '<i>2桌</i>', seats: 2, guestIds: ['g3', 'g4'] },
    { id: 't3', label: '3桌', seats: 10, guestIds: [] },
  ],
  unassignedGuestIds: ['g5'],
  partyRows: [], guestGroups: [], lockedAssignments: {},
};
const wedding = { name: '秋日喜宴 <&>', eventDate: '2027-03-05', venueName: '晴光會館', eventType: 'wedding' };
const banquet = { name: '年終尾牙', eventDate: '', venueName: '', eventType: 'company-banquet' };

test('totals reconcile with the state', () => {
  const { tables, unassigned, totals } = buildCateringSummary(state);
  assert.equal(totals.guests, state.guests.length);
  assert.equal(totals.seated + totals.unassigned, totals.guests);
  assert.equal(tables.reduce((sum, table) => sum + table.headcount, 0), totals.seated);
  assert.equal(unassigned.headcount, totals.unassigned);
  assert.equal(tables.reduce((sum, table) => sum + table.specialCount, unassigned.specialCount), totals.special);
  assert.equal(totals.special, 4, 'an ordinary meal (葷) is not a special diet');
  assert.deepEqual(totals.diets.find(diet => diet.label === '素食').names, ['王小明', '張未定']);
  assert.equal(totals.tables, 2);
});

test('the reception list holds every guest once, sorted by name, unassigned marked', () => {
  const { rows, total, unassignedCount } = buildSeatingDirectory(state);
  assert.equal(total, 5);
  assert.equal(unassignedCount, 1);
  assert.deepEqual(rows.map(row => row.id).sort(), ['g1', 'g2', 'g3', 'g4', 'g5']);
  const collator = new Intl.Collator('zh-Hant', { numeric: true });
  assert.deepEqual(rows.map(row => row.name), rows.map(row => row.name).sort(collator.compare));
  assert.equal(rows.find(row => row.id === 'g5').tableLabel, '未分配');
  const html = buildReceptionPrintHTML(state, wedding);
  assert.match(html, /<tr class="is-unassigned"><td>張未定<\/td><td>未分配<\/td><\/tr>/);
  assert.match(html, /尚有 1 位未分配座位/);
});

test('headers carry the event name, date and venue, escaped', () => {
  assert.deepEqual(getReportHeading(wedding), { name: '秋日喜宴 <&>', date: '2027年3月5日', venue: '晴光會館' });
  for (const build of [buildReceptionPrintHTML, buildCateringPrintHTML, buildPrintHTML]) {
    const html = build(state, wedding);
    assert.match(html, /<h1 class="report-event">秋日喜宴 &lt;&amp;&gt;<\/h1>/);
    assert.match(html, /2027年3月5日　晴光會館/);
    assert.equal(/<b>壞|<img src=x>|<i>2桌/.test(html), false, 'user text is escaped');
    assert.match(html, /&lt;b&gt;壞&amp;人&quot;&lt;\/b&gt;/);
    const bare = build(state, banquet);
    assert.equal(bare.includes('class="report-place"'), false);
    assert.equal(bare.includes('婚禮'), false, 'no 婚禮 for another kind of event');
  }
  assert.match(buildPrintHTML(state, wedding), /婚禮賓客座位表/);
  assert.match(buildPrintHTML(state), /婚禮賓客座位表/);
});

test('diet notes print dark and at least 9pt', () => {
  const note = buildPrintHTML(state, wedding).match(/\.guest-note\s*\{([^}]*)\}/)[1];
  assert.ok(Number(note.match(/font-size:\s*([\d.]+)pt/)[1]) >= 9);
  assert.match(note, /color:\s*#111/);
  assert.equal(note.includes('italic'), false);
  const diet = buildCateringPrintHTML(state, wedding).match(/\.diet\s*\{([^}]*)\}/)[1];
  assert.ok(Number(diet.match(/font-size:\s*([\d.]+)pt/)[1]) >= 9);
});

test('the extra Excel sheets reconcile and keep their order', () => {
  const sheets = buildVenueSheets(state, wedding);
  assert.deepEqual(sheets.map(sheet => sheet.name), ['招待版', '餐廳版']);
  const [reception, catering] = sheets.map(sheet => sheet.rows);
  assert.deepEqual(reception[0], ['活動', wedding.name]);
  assert.equal(reception.filter(row => row.length === 2 && ['1桌', '<i>2桌</i>', '未分配'].includes(row[1])).length, 5);
  assert.deepEqual(catering.find(row => row[0] === '合計').slice(1, 3), [5, 4]);
  assert.deepEqual(catering.find(row => row[0] === '未分配').slice(1, 3), [1, 1]);
  assert.deepEqual(catering.find(row => row[0] === '素食'), ['素食', 2, '王小明（1桌）、張未定（未分配）']);
});

test('floor exports drop 婚禮 for other kinds of event', () => {
  const options = { date: new Date(2027, 0, 2), eventType: 'family-dinner' };
  const other = buildFloorDesignSvgExport(state, options);
  assert.equal(other.fileNames.png, '桌次設計圖_2027-01-02.png');
  assert.equal(other.svg.includes('婚禮'), false);
  assert.equal(buildWeddingFloorPrintHTML(state, options).match(/<title>[^<]*<\/title>/)[0].includes('婚禮'), false);
  const usual = buildFloorDesignSvgExport(state, { date: new Date(2027, 0, 2) });
  assert.equal(usual.fileNames.png, '婚禮桌次設計圖_2027-01-02.png');
  assert.match(usual.svg, /婚禮桌次位置圖/);
});

test('the floor chart of another event is headed by the activity, not a couple', () => {
  const coupleNames = { groomName: '不該出現郎', brideName: '不該出現娘' };
  const event = { name: '年度晚會 <A&B>', eventDate: '2027-03-05', venueName: '晴光"會館"', eventType: 'company-banquet' };
  const options = { date: new Date(2027, 0, 2), eventType: event.eventType, event, coupleNames };
  const { svg, meta } = buildFloorDesignSvgExport(state, options);
  const html = buildWeddingFloorPrintHTML(state, options);
  assert.equal(meta.isWedding, false);
  for (const output of [svg, html]) {
    // The artwork's own wedding line and heart are covered.
    assert.match(output, /class="wfp-design-heading-cover"/);
    assert.doesNotMatch(output, /不該出現|婚禮|class="wfp-design-couple-name/);
    assert.match(output, />年度晚會 &lt;A&amp;B&gt;<\/text>/);
    assert.match(output, />2027年3月5日　晴光&quot;會館&quot;<\/text>/);
    assert.doesNotMatch(output, /<A&B>/);
  }
  const legendOf = output => Array.from(output.matchAll(/class="wfp-design-legend-text"[^>]*>([^<]*)</g), match => match[1]);
  assert.equal(legendOf(svg).some(label => /新郎|新娘/.test(label)), false);
  assert.ok(legendOf(svg).includes('同事'));
  const used = { ...state, guests: state.guests.map((item, index) => (index ? item : { ...item, category: '新娘親友' })) };
  assert.deepEqual(
    legendOf(buildFloorDesignSvgExport(used, options).svg).filter(label => /新郎|新娘/.test(label)),
    ['新娘親友'],
    'a category a guest is actually in stays'
  );
  assert.match(svg, /aria-label="年度晚會 &lt;A&amp;B&gt; 桌次位置圖"/);
  assert.match(html, /<title>年度晚會 &lt;A&amp;B&gt;\s+桌次位置圖/);
  assert.equal(html.includes('&#9829;'), false);
});

test('a long activity name is wrapped, shrunk and finally cut to stay on the page', () => {
  let pageWidth;
  const headingOf = name => {
    const { svg } = buildFloorDesignSvgExport(state, { eventType: 'company-banquet', event: { name } });
    pageWidth = Number(/viewBox="0 0 ([\d.]+)/.exec(svg)[1]);
    return Array.from(svg.matchAll(/class="wfp-design-activity-name"[^>]*?font-size:([\d.]+)px[^>]*>([^<]*)<\/text>/g),
      ([, size, text]) => ({ size: Number(size), text }));
  };
  const short = headingOf('尾牙');
  assert.equal(short.length, 1);
  const title = '二零二七年度全體同仁暨眷屬歲末感恩聯歡晚會暨摸彩活動與資深員工表揚大會';
  const long = headingOf(title);
  assert.equal(long.length, 2);
  assert.equal(long.map(line => line.text).join(''), title);
  const endless = headingOf('超長名稱'.repeat(40));
  assert.equal(endless.length, 2);
  assert.ok(endless[1].text.endsWith('…'));
  assert.equal(endless[0].text.includes('…'), false);
  for (const line of [...long, ...endless]) {
    assert.ok(line.size < short[0].size);
    // CJK characters are one em wide: each line fits in 68% of the page.
    assert.ok([...line.text].length * line.size <= pageWidth * 0.68 + 0.01, line.text);
  }
  assert.equal(headingOf('a\u0000b\u0007c')[0].text, 'a b c', 'characters XML cannot hold are dropped');
});

test('a wedding floor chart is drawn as before, whatever activity details are passed', () => {
  const options = { date: new Date(2027, 0, 2), coupleNames: { groomName: '甲', brideName: '乙' } };
  const plain = buildFloorDesignSvgExport(state, options).svg;
  const detailed = buildFloorDesignSvgExport(state, { ...options, eventType: 'wedding', event: wedding }).svg;
  assert.equal(detailed, plain);
  assert.doesNotMatch(plain, /heading-cover|wfp-design-activity/);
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
if (failed > 0) process.exit(1);
console.log(`Venue outputs check passed (${cases.length} cases).`);
