import { isWeddingEvent } from './venueReports';
import { decryptPortableSnapshot } from './encryptedPortableSnapshot';
import { getBuiltInExampleMetrics } from './builtInExampleActivity';

const RESTORE_POINT_ACTIONS = {
  clear: '清除目前活動資料',
  'large-import': '大量匯入',
  'overwrite-import': '覆蓋目前活動',
};

export function formatSnapshotDate(iso) {
  if (!iso) return '未知';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '未知';
  return date.toLocaleString('zh-TW', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

// Only weddings have couple names to speak of.
export function describeEventSettings(event) {
  return `${isWeddingEvent(event?.eventType) ? '新人名稱、' : ''}畫布與匯出設定`;
}

export function describeReplaceFailure(action, error) {
  const unchanged = error?.partialWrite ? '' : '，資料與設定沒有變更';
  return `${action}失敗${unchanged}：${error?.message ?? '未知錯誤'}`;
}

export async function decryptSnapshotFileText(fileText) {
  const passphrase = window.prompt('請輸入加密快照密碼。');
  if (!passphrase) throw new Error('已取消加密完整快照匯入');
  return decryptPortableSnapshot(JSON.parse(fileText), passphrase);
}

export function buildTemplateEventInput(templateId) {
  const templates = {
    wedding: {
      name: '婚宴排座範本',
      eventType: 'wedding',
      tableCount: 12,
      defaultTableCapacity: 10,
      defaultTableType: 'round',
      seatingMode: 'seat-level',
    },
    company: {
      name: '公司宴會範本',
      eventType: 'company-banquet',
      tableCount: 20,
      defaultTableCapacity: 12,
      defaultTableType: 'round',
      seatingMode: 'seat-level',
    },
    family: {
      name: '家族聚餐範本',
      eventType: 'family-dinner',
      tableCount: 6,
      defaultTableCapacity: 8,
      defaultTableType: 'long',
      seatingMode: 'seat-level',
    },
  };
  return templates[templateId] ?? templates.wedding;
}

export function buildUseExampleConfirmConfig() {
  const metrics = getBuiltInExampleMetrics();
  return {
    kicker: '匯入範例',
    title: '建立匿名匯入範例活動？',
    description: '會新增一筆本機活動，不會覆蓋目前活動。範例沿用備份中的座位圖設計與設定，但賓客個資已匿名化。',
    tone: 'warning',
    metrics: [
      { label: '桌次', value: String(metrics.tables) },
      { label: '匿名賓客', value: String(metrics.guests) },
      { label: '來源列', value: String(metrics.partyRows) },
      { label: '群組', value: String(metrics.guestGroups) },
      { label: '姓名位置', value: String(metrics.labelOverrides) },
    ],
    items: [
      '會建立新的本機活動，並切換到座位圖工作區。',
      '會套用匿名範例的畫布、桌位與桌次圖輸出設定。',
      '會清除已儲存的 Google Apps Script URL 與公開 Google Sheets URL。',
    ],
    cancelLabel: '取消',
    confirmLabel: '匯入範例',
    confirmTone: 'primary',
  };
}

export function buildSnapshotImportConfirmConfig(snapshot, currentEvent) {
  const state = snapshot.appState;
  const overrideCount = [
    snapshot.localStorage.floorDesignLabelOverrides,
    snapshot.localStorage.floorDesignVenueOverrides,
    snapshot.localStorage.floorDesignTableOverrides,
  ].reduce((total, store) => total + Object.values(store ?? {})
    .reduce((sum, overrides) => sum + Object.keys(overrides ?? {}).length, 0), 0);
  const sourceLabel = snapshot.source === 'legacy-json'
    ? '舊版 JSON 備份'
    : `完整快照 v${snapshot.version ?? 1}`;
  const backupActivityName = snapshot.activity?.name ?? '未命名備份活動';

  return {
    kicker: '匯入備份',
    title: '要如何匯入這份活動備份？',
    description: '可以建立為新的本機活動以保留目前資料，也可以覆蓋目前活動。兩種方式都會套用備份內的排座資料與工作設定。',
    tone: 'warning',
    metrics: [
      { label: '來源', value: sourceLabel },
      { label: '備份活動', value: backupActivityName },
      { label: '目前活動', value: currentEvent?.name ?? '未命名活動' },
      { label: '匯出時間', value: formatSnapshotDate(snapshot.exportedAt) },
      { label: '桌次', value: String(state.tables.length) },
      { label: '實際座位數', value: String((state.guests ?? []).length) },
      { label: '匯出微調', value: String(overrideCount) },
    ],
    items: [
      '建立新活動：會新增一筆本機活動，並切換到匯入後的排座資料。',
      '覆蓋目前活動：會取代目前活動的賓客、桌次、桌位座標、群組、鎖定與自動排座規則。',
      `覆蓋前會自動保留目前活動的還原點，包含排座資料、${describeEventSettings(currentEvent)}、桌次圖微調。`,
      '不會匯入 Google Apps Script URL 或瀏覽器外部設定。',
    ],
    details: [
      '若需要保留目前資料，請選「建立新活動」，或先取消並匯出目前狀態的完整快照。',
    ],
    cancelLabel: '取消匯入',
    secondaryLabel: '覆蓋目前活動',
    secondaryTone: 'warning',
    confirmLabel: '建立新活動',
    confirmTone: 'primary',
  };
}

export function buildImportedEventInput(snapshot) {
  const activity = snapshot.activity ?? {};
  return {
    workspaceBundle: {
      workspaceSettings: snapshot.workspaceSettings,
      floorDesignOverrides: {
        label: snapshot.localStorage.floorDesignLabelOverrides,
        venue: snapshot.localStorage.floorDesignVenueOverrides,
        table: snapshot.localStorage.floorDesignTableOverrides,
      },
    },
    name: String(activity.name ?? '匯入活動').trim() || '匯入活動',
    eventType: activity.eventType ?? 'wedding',
    eventDate: activity.eventDate ?? '',
    venueName: activity.venueName ?? '',
    defaultTableSize: activity.defaultTableSize ?? 10,
    lastExportedAt: snapshot.exportedAt ?? null,
    appState: snapshot.appState,
  };
}

export function buildClearCurrentEventConfirmConfig(event, state) {
  return {
    kicker: '清除目前活動資料',
    title: `要清除「${event?.name ?? '目前活動'}」的排座資料嗎？`,
    description: '此操作會保留活動記錄，但清空目前活動內的賓客、桌次、群組、鎖定與座位圖資料。',
    tone: 'warning',
    metrics: [
      { label: '活動', value: event?.name ?? '未命名活動' },
      { label: '賓客', value: String((state.guests ?? []).length) },
      { label: '桌次', value: String((state.tables ?? []).length) },
      { label: '來源列', value: String((state.partyRows ?? []).length) },
    ],
    items: [
      '清除前會自動保留一份還原點（只保留最新一份），可在總覽的「資料安全」還原。',
      '清除後會自動儲存在此瀏覽器的目前活動。',
      '若還需要保留這份排座，請先匯出備份。',
    ],
    details: [
      '此操作不會刪除其他活動，也不會清除 Google Sheets 匯入網址。',
    ],
    cancelLabel: '取消清除',
    confirmLabel: '清除目前活動資料',
    confirmTone: 'warning',
  };
}

export function buildRestorePointFailedConfirmConfig(reason, error) {
  const action = RESTORE_POINT_ACTIONS[reason] ?? '這項操作';
  return {
    kicker: '無法建立還原點',
    title: `沒有還原點，仍要${action}嗎？`,
    description: '瀏覽器無法保存目前資料的副本。繼續之後，將無法用還原功能找回現在的內容。',
    tone: 'warning',
    items: ['建議先取消，匯出備份後再試一次。'],
    details: error?.message ? [`錯誤：${error.message}`] : [],
    cancelLabel: '取消',
    confirmLabel: '不建立還原點，繼續',
    confirmTone: 'warning',
  };
}

export function buildRestorePointConfirmConfig(event, record) {
  return {
    kicker: '還原資料',
    title: `要把「${event?.name ?? '目前活動'}」還原到先前的資料嗎？`,
    description: `還原點建立於 ${formatSnapshotDate(record.createdAt)}（${RESTORE_POINT_ACTIONS[record.reason] ?? '操作'}之前）。目前活動的排座資料會被取代。`,
    tone: 'warning',
    metrics: [
      { label: '賓客', value: String(record.appState.guests.length) },
      { label: '桌次', value: String(record.appState.tables.length) },
    ],
    items: record.eventBundle
      ? [
        `會一併還原這個活動的${describeEventSettings(event)}、桌次圖微調；活動名稱、日期與場地不變。`,
        '還原後無法用撤銷回到現在的內容；需要保留請先匯出備份。',
      ]
      : [`只還原賓客、桌次、群組與座位圖物件；${describeEventSettings(event)}不變。`],
    cancelLabel: '取消',
    confirmLabel: '還原資料',
    confirmTone: 'warning',
  };
}

export function buildClearAllLocalDataConfirmConfig(events, loadFailed) {
  return {
    kicker: '清除所有本機資料',
    title: '確定要清除此瀏覽器內的所有排座資料嗎？',
    description: '此操作會移除所有活動、自動保留的還原點、完整快照提醒狀態、畫布設定與桌次圖標籤覆寫，完成後會建立新的空白活動。',
    tone: 'warning',
    metrics: [
      { label: '本機活動', value: loadFailed ? '讀取失敗，數量未知' : String(events.length) },
    ],
    items: [
      '這只會清除此瀏覽器的 IndexedDB 與相關 localStorage 設定。',
      '若需要保留資料，請先匯出備份，並在匯出時選擇是否加密。',
      '此操作無法復原。',
    ],
    cancelLabel: '取消',
    confirmLabel: '清除所有本機資料',
    confirmTone: 'warning',
  };
}

export function buildMobileSelectionLabel(selection, state) {
  const tableIds = selection?.tableIds ?? [];
  const venueElementIds = selection?.venueElementIds ?? [];
  const count = tableIds.length + venueElementIds.length;
  if (count === 0) return '未選取';
  if (count > 1) return `${count} 個項目`;

  if (tableIds.length === 1) {
    return state.tables.find(table => table.id === tableIds[0])?.label ?? '桌次';
  }
  return (state.venueElements ?? []).find(element => element.id === venueElementIds[0])?.label || '場地物件';
}

export function buildVenueDeleteConfirmConfig(element) {
  const label = String(element?.label ?? '').trim() || '未命名場地物件';
  return {
    kicker: '刪除場地物件',
    title: `確定要刪除「${label}」嗎？`,
    description: '刪除後會從座位圖與正式桌次圖輸出中移除此物件。',
    tone: 'warning',
    metrics: [
      { label: '物件', value: label },
      { label: '類型', value: element?.type ?? '自訂' },
    ],
    cancelLabel: '取消',
    confirmLabel: '刪除物件',
    confirmTone: 'danger',
  };
}

export function buildTableDeleteConfirmConfig(table) {
  const tableLabel = String(table?.label ?? '未命名桌次').trim() || '未命名桌次';
  const guestCount = (table?.guestIds ?? []).filter(Boolean).length;
  const capacity = table?.seats ?? (table?.guestIds ?? []).length ?? 10;
  const hasGuests = guestCount > 0;

  return {
    kicker: '刪除桌次',
    title: `確定要刪除「${tableLabel}」嗎？`,
    description: hasGuests
      ? '此桌目前已有賓客。刪除桌次後，賓客會移回未分配名單，不會刪除賓客資料。'
      : '此桌目前沒有賓客，但刪除桌次仍需要確認。',
    tone: 'warning',
    metrics: [
      { label: '桌次', value: tableLabel },
      { label: '已安排', value: `${guestCount} 位` },
      { label: '容量', value: `${capacity} 位` },
    ],
    items: hasGuests
      ? [
        `這 ${guestCount} 位賓客會回到未分配名單。`,
        '賓客資料、同行資料與備註都會保留。',
        '桌次位置與此桌座位安排會從目前活動移除。',
      ]
      : [
        '空桌會從目前活動移除。',
        '此操作不會影響其他桌次或賓客資料。',
      ],
    cancelLabel: '取消刪除',
    confirmLabel: '刪除此桌',
    confirmTone: 'warning',
  };
}

export function buildEventDeleteConfirmConfig(event, eventCount) {
  const eventName = event?.name ?? '未命名活動';
  return {
    kicker: '刪除活動',
    title: `確定要刪除「${eventName}」嗎？`,
    description: eventCount <= 1
      ? '這是目前唯一的活動。刪除後會自動建立一個新的空白活動。'
      : '刪除後會從此瀏覽器移除此活動的賓客、桌次、群組與座位圖資料。',
    tone: 'warning',
    metrics: [
      { label: '活動', value: eventName },
      { label: '活動日期', value: event?.eventDate || '未設定' },
      { label: '最後更新', value: formatSnapshotDate(event?.updatedAt) },
      { label: '其他活動', value: String(Math.max(eventCount - 1, 0)) },
    ],
    items: [
      '此操作只會刪除此瀏覽器的本機活動資料。',
      '此活動自動保留的還原點也會一併刪除。',
      '若尚未匯出完整備份，刪除後無法從本工具復原。',
    ],
    details: [
      '需要保留資料時，請先取消並匯出備份。',
    ],
    cancelLabel: '取消刪除',
    confirmLabel: '刪除活動',
    confirmTone: 'warning',
  };
}
