import { escHtml, formatExportDate } from './exportShared.js';
import {
  buildCateringSummary,
  buildSeatingDirectory,
  formatDietCounts,
  getReportHeading,
  UNASSIGNED_TABLE_LABEL,
} from './venueReports.js';

export const PRINT_HEADING_STYLES = `
    .report-head { text-align: center; margin-bottom: 12px; border-bottom: 1.5px solid #c8b472; padding-bottom: 10px; }
    .report-event { font-size: 20pt; font-weight: 700; overflow-wrap: anywhere; }
    .report-title { font-size: 12pt; font-weight: 700; margin-top: 2px; }
    .report-place { font-size: 10.5pt; color: #111; margin-top: 2px; overflow-wrap: anywhere; }
    .report-meta { font-size: 9pt; color: #333; margin-top: 3px; }`;

/** The header every printed list shares: event, what the list is, date and venue. */
export function renderPrintHeading(event, title, meta) {
  const heading = getReportHeading(event);
  const place = [heading.date, heading.venue].filter(Boolean).join('　');

  return `<header class="report-head">
    ${heading.name ? `<h1 class="report-event">${escHtml(heading.name)}</h1>` : ''}
    <p class="report-title">${escHtml(title)}</p>
    ${place ? `<p class="report-place">${escHtml(place)}</p>` : ''}
    <p class="report-meta">${escHtml(meta)}</p>
  </header>`;
}

function renderDocument(event, title, body) {
  const { name } = getReportHeading(event);

  return `<!DOCTYPE html>
<html lang="zh-Hant">
<head>
  <meta charset="UTF-8">
  <title>${escHtml([name, title, formatExportDate()].filter(Boolean).join(' - '))}</title>
  <style>
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: 'Microsoft JhengHei', 'PingFang TC', 'Noto Sans TC', system-ui, sans-serif;
      font-size: 10.5pt;
      line-height: 1.5;
      color: #111;
      background: #fff;
      padding: 12mm;
      print-color-adjust: exact;
      -webkit-print-color-adjust: exact;
    }
    ${PRINT_HEADING_STYLES}
    table { width: 100%; border-collapse: collapse; }
    thead { display: table-header-group; }
    tr { break-inside: avoid; page-break-inside: avoid; }
    th, td { border-bottom: 1px solid #bbb; padding: 3px 6px; text-align: left; vertical-align: top; overflow-wrap: anywhere; }
    th { border-bottom: 1.5px solid #555; font-weight: 700; }
    .num { text-align: right; white-space: nowrap; width: 1%; }
    .directory { columns: 2; column-gap: 9mm; }
    .is-unassigned td { font-weight: 700; background: #fde8ee; }
    .diet { display: block; font-size: 10pt; color: #111; }
    .total-row td { border-top: 1.5px solid #111; font-weight: 700; }
    .section-title { font-size: 11pt; font-weight: 700; margin: 14px 0 4px; }
    .warning { border: 1.5px solid #111; padding: 6px 10px; margin-bottom: 10px; font-weight: 700; }
    @media print {
      body { padding: 0; }
      @page { margin: 12mm; size: A4; }
    }
  </style>
</head>
<body>
${body}
</body>
</html>`;
}

export function buildReceptionPrintHTML(state, event) {
  const { rows, total, unassignedCount } = buildSeatingDirectory(state);
  const meta = `依姓名排序 ｜ 共 ${total} 位 ｜ 列印日期：${formatExportDate()}`;
  const body = `${renderPrintHeading(event, '賓客桌次查詢表（招待版）', meta)}
  ${unassignedCount > 0 ? `<p class="warning">尚有 ${unassignedCount} 位未分配座位，名單中以「${UNASSIGNED_TABLE_LABEL}」標示。</p>` : ''}
  <div class="directory">
    <table>
      <thead><tr><th>姓名</th><th>桌次</th></tr></thead>
      <tbody>
        ${rows.map(row => `<tr${row.assigned ? '' : ' class="is-unassigned"'}><td>${escHtml(row.name)}</td><td>${escHtml(row.tableLabel)}</td></tr>`).join('\n        ')}
      </tbody>
    </table>
  </div>`;

  return renderDocument(event, '招待版', body);
}

function renderDietDetail(group) {
  return group.diets
    .map(diet => `<span class="diet">${escHtml(diet.label)} ${diet.count} 位：${diet.names.map(escHtml).join('、')}</span>`)
    .join('');
}

function renderCateringRow(label, group, className = '') {
  return `<tr${className ? ` class="${className}"` : ''}><td>${escHtml(label)}</td><td class="num">${group.headcount}</td><td class="num">${group.specialCount}</td><td>${renderDietDetail(group)}</td></tr>`;
}

export function buildCateringPrintHTML(state, event) {
  const { tables, unassigned, totals } = buildCateringSummary(state);
  const meta = `總人數 ${totals.guests} 位 ｜ 已排座 ${totals.seated} 位 ｜ 有賓客桌數 ${totals.tables} 桌 ｜ 特殊飲食 ${totals.special} 位 ｜ 列印日期：${formatExportDate()}`;
  const body = `${renderPrintHeading(event, '桌次人數與飲食統計（餐廳版）', meta)}
  ${totals.unassigned > 0 ? `<p class="warning">尚有 ${totals.unassigned} 位未分配座位，已列在「${UNASSIGNED_TABLE_LABEL}」並計入合計。</p>` : ''}
  <table>
    <thead><tr><th>桌次</th><th class="num">人數</th><th class="num">特殊飲食</th><th>飲食明細</th></tr></thead>
    <tbody>
      ${tables.map(table => renderCateringRow(table.label, table)).join('\n      ')}
      ${totals.unassigned > 0 ? renderCateringRow(UNASSIGNED_TABLE_LABEL, unassigned, 'is-unassigned') : ''}
      <tr class="total-row"><td>合計</td><td class="num">${totals.guests}</td><td class="num">${totals.special}</td><td>${escHtml(formatDietCounts(totals.diets))}</td></tr>
    </tbody>
  </table>`;

  return renderDocument(event, '餐廳版', body);
}
