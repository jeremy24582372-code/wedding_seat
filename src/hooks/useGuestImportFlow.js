import { useCallback, useRef } from 'react';

const HEADCOUNT_ISSUE_LABELS = {
  missing: '缺少人數',
  invalid: '非法',
  'below-min': '小於 1',
  'non-integer': '非整數',
  truncated: '超過 16',
};

function summarizeHeadcountDiagnostics(guests) {
  const diagnostics = (guests ?? [])
    .filter(guest => guest._sourceHeadcountStatus && guest._sourceHeadcountStatus !== 'ok')
    .map(guest => ({
      name: guest.name,
      rawValue: guest._sourceHeadcountRaw,
      normalizedValue: guest.headcount,
      status: guest._sourceHeadcountStatus,
      message: guest._sourceHeadcountMessage,
    }));

  const counts = diagnostics.reduce((acc, item) => {
    acc[item.status] = (acc[item.status] ?? 0) + 1;
    return acc;
  }, {});

  return { diagnostics, counts };
}

function formatHeadcountIssueCounts(counts) {
  return Object.entries(HEADCOUNT_ISSUE_LABELS)
    .map(([status, label]) => counts?.[status] > 0 ? `${label} ${counts[status]} 筆` : '')
    .filter(Boolean)
    .join('，');
}

const NOTICE_NAME_LIMIT = 5;

function formatNoticeList(items, unit) {
  const shown = items.slice(0, NOTICE_NAME_LIMIT).join('、');
  return items.length > NOTICE_NAME_LIMIT ? `${shown} 等 ${items.length} ${unit}` : shown;
}

const NOTICE_SPECS = [
  { key: 'duplicates', label: '同名列只匯入第一筆', unit: '位', format: item => item.name },
  { key: 'companionNameConflicts', label: '與現有同行者同名，未匯入', unit: '位', format: item => item.name },
  { key: 'removedCompanions', label: '人數調降，已移除同行', unit: '位', format: item => item.name },
  { key: 'protectedCompanionsKept', label: '已改名或鎖定，保留同行', unit: '位', format: item => item.name },
  { key: 'lockedPartiesNotMoved', label: '有鎖定賓客，整組未換桌', unit: '組', format: item => `${item.sourceName}（${item.tableLabel}）` },
  { key: 'fullTablePartiesNotMoved', label: '指定桌次座位不足，未完整安排', unit: '組', format: item => `${item.sourceName}（${item.tableLabel}）` },
];

// Names behind each thing the last import did not do as the source asked.
export function buildImportNotices(summary) {
  return NOTICE_SPECS
    .filter(spec => summary?.[spec.key]?.length > 0)
    .map(spec => ({
      id: spec.key,
      label: spec.label,
      detail: formatNoticeList(summary[spec.key].map(spec.format), spec.unit),
    }));
}

/**
 * `beforeImport(guests, options)` may return a promise when something has to happen
 * first (keeping a restore point); resolving to false cancels the import. Returning
 * nothing imports right away.
 */
export function useGuestImportFlow({ fetchGuests, importGuests, onImported, toast, beforeImport }) {
  const waitingRef = useRef(false);

  const applyImport = useCallback((guests, options) => {
    try {
      if (!guests) return false;
      if (guests.length === 0) {
        toast.info(options.emptyMessage ?? '沒有可匯入的賓客資料');
        return false;
      }

      const headcountIssues = summarizeHeadcountDiagnostics(guests);
      const missingHeadcountRows = headcountIssues.counts.missing ?? 0;

      const {
        added,
        updated = 0,
        skipped,
        sourceDuplicateRows = skipped ?? 0,
        assigned = 0,
        createdTables = 0,
        unassignedDueToFullTables = 0,
        duplicates = [],
        companionNameConflicts = [],
        removedCompanions = [],
        protectedCompanionsKept = [],
        lockedPartiesNotMoved = [],
        fullTablePartiesNotMoved = [],
      } = importGuests(guests, {
        sourceType: options.sourceType ?? 'google-sheets',
        largeImportRows: options.sourceRowCount ?? guests.length,
      });

      const summary = {
        added,
        updated,
        skipped: sourceDuplicateRows,
        sourceDuplicateRows,
        assigned,
        createdTables,
        unassignedDueToFullTables,
        sourceRows: options.sourceRowCount ?? guests.length,
        missingHeadcountRows,
        invalidHeadcountRows: (headcountIssues.counts.invalid ?? 0) + (headcountIssues.counts['below-min'] ?? 0),
        nonIntegerHeadcountRows: headcountIssues.counts['non-integer'] ?? 0,
        truncatedHeadcountRows: headcountIssues.counts.truncated ?? 0,
        headcountIssueCounts: headcountIssues.counts,
        headcountDiagnostics: headcountIssues.diagnostics,
        duplicates,
        companionNameConflicts,
        removedCompanions,
        protectedCompanionsKept,
        lockedPartiesNotMoved,
        fullTablePartiesNotMoved,
        sourceType: options.sourceType ?? 'google-sheets',
        importedAt: new Date().toISOString(),
      };
      onImported(summary);

      const details = [];
      if (assigned > 0) details.push(`依桌次安排 ${assigned} 位`);
      if (createdTables > 0) details.push(`新增 ${createdTables} 張桌次`);
      if (unassignedDueToFullTables > 0) {
        details.push(`${unassignedDueToFullTables} 位因桌次已滿保留未分配`);
      }
      const suffix = details.length > 0 ? `（${details.join('，')}）` : '';
      const updatedText = updated > 0 ? `，更新 ${updated} 筆既有來源` : '';
      const duplicateText = sourceDuplicateRows > 0
        ? `，略過 ${sourceDuplicateRows} 筆來源內重複列`
        : '';

      if (added === 0 && updated === 0 && details.length === 0) {
        toast.info(`沒有新增資料${duplicateText}`);
      } else if (added === 0) {
        toast.success(`已更新 ${updated} 筆既有來源${duplicateText}${suffix}`);
      } else if (sourceDuplicateRows > 0) {
        toast.success(`新增 ${added} 位座位需求${updatedText}${duplicateText}${suffix}`);
      } else {
        toast.success(`已匯入 ${added} 位座位需求${updatedText}${suffix}`);
      }

      if (headcountIssues.diagnostics.length > 0) {
        const issueSummary = formatHeadcountIssueCounts(headcountIssues.counts);
        toast.warn(`匯入人數需確認：${issueSummary}；新賓客以安全值處理，既有賓客缺少或無效的人數維持原狀。`);
      }
      if (buildImportNotices(summary).length > 0) {
        toast.warn('部分資料未照名單變更，姓名清單請到「賓客」分頁查看。');
      }

      return true;
    } catch (err) {
      toast.error(`匯入失敗：${err?.message ?? '未知錯誤'}`);
      return false;
    }
  }, [importGuests, onImported, toast]);

  const handleImportRows = useCallback((guests, options = {}) => {
    if (waitingRef.current) return false;
    const approval = guests?.length > 0 ? beforeImport?.(guests, options) : undefined;
    if (!approval) return applyImport(guests, options);

    waitingRef.current = true;
    return approval
      .then(approved => approved && applyImport(guests, options))
      .catch(err => {
        toast.error(`匯入失敗：${err?.message ?? '未知錯誤'}`);
        return false;
      })
      .finally(() => { waitingRef.current = false; });
  }, [applyImport, beforeImport, toast]);

  const handleImport = useCallback(async (options = {}) => {
    try {
      const guests = await fetchGuests({ url: options.url });
      return handleImportRows(guests, {
        emptyMessage: '來源試算表沒有可匯入的賓客',
        sourceType: 'google-sheets',
      });
    } catch (err) {
      toast.error(`匯入失敗：${err?.message ?? '未知錯誤'}`);
      return false;
    }
  }, [fetchGuests, handleImportRows, toast]);

  return {
    handleImport,
    handleImportRows,
  };
}
