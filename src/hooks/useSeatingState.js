import { useCallback, useMemo } from 'react';
import { v4 as uuidv4 } from 'uuid';
import {
  DEFAULT_TABLE_CAPACITY,
  MAX_CANVAS_SIZE,
  MAX_VENUE_ELEMENT_HEIGHT,
  MAX_VENUE_ELEMENT_WIDTH,
  MIN_VENUE_ELEMENT_HEIGHT,
  MIN_VENUE_ELEMENT_WIDTH,
  normalizeCategory,
  normalizeTableCapacity,
  normalizeTableRotation,
  normalizeTableType,
  normalizeVenueLabelFontSize,
} from '../utils/constants';
import { applyGuestImport } from '../utils/importGuests.js';
import {
  CANVAS_LAYER_TABLE,
  CANVAS_LAYER_VENUE,
  addCanvasLayerRef,
  makeCanvasLayerRef,
  moveCanvasLayerRef,
  moveCanvasLayerToIndex,
  normalizeCanvasLayerOrder,
  removeCanvasLayerRef,
} from '../utils/canvasLayerOrder.js';
import { PARTY_ROLE_PRIMARY } from '../utils/partyRows.js';
import {
  buildAutoSeatFingerprint,
  normalizeLockedAssignments,
  normalizeSeatingRules,
} from '../utils/autoSeatPlanner.js';
import {
  appendGuestsToGroup,
  normalizeGuestGroups,
  normalizeGroupPreference,
  normalizeLockedAssignmentsForGuests,
  syncGuestGroupLocks,
} from '../utils/guestGroups.js';
import {
  createNextTableLabel,
  normalizeSeatingState,
  removeTableFromState,
} from '../utils/seatingIntegrity.js';
import { deriveGuestTableState, emptySeats, normalizeSeatArray } from '../utils/seatingHelpers.js';
import { usePersistedSeatingStore } from './usePersistedSeatingStore.js';
import { buildInitialState, computeGuestMove, isValidSeatIndex, moveGuestRecordNearGuest, reorderUnassignedGuestIds, validateTableCapacity } from '../utils/seatingStateCore.js';
import { normalizeTableCustomShape } from '../utils/tableCustomShape.js';
import { createDefaultVenueCustomShape, normalizeVenueCustomShape } from '../utils/venueCustomShape.js';
import { describeBatchPlan, planBatchAssignment } from '../utils/batchAssignment.js';

/**
 * Core seating state management backed by the Local-first persistence adapter.
 * The public runtime stores changes in this browser with debounced autosave.
 */
export function useSeatingState() {
  const {
    state,
    stateRef,
    setState,
    events,
    currentEvent,
    createEvent,
    updateEvent,
    switchEvent,
    duplicateEvent,
    deleteEvent,
    clearAllLocalData,
    storageReady,
    storageStatus,
    saveNow,
    backup,
    markBackedUp,
    getBackupBaseline,
    createRestorePoint,
    readRestorePoint,
    verifyStored,
    replaceContent,
    saveFailure,
    retryFailedSave,
    dismissSaveFailure,
    loadFailed,
    conflict,
    hasUnsavedChanges,
    loadLatestVersion,
    saveAsNewActivity,
    getEditBlockReason,
  } = usePersistedSeatingStore();

  // ─── Guest operations ───────────────────────────────────────────────────────

  const addGuest = useCallback((guestData) => {
    const newGuest = {
      id: uuidv4(),
      name: guestData.name.trim(),
      category: normalizeCategory(guestData.category),
      diet: guestData.diet?.trim() || '',
      tableId: null,
      source: 'manual', // 手動新增來源
      partyId: null,
      partyRole: PARTY_ROLE_PRIMARY,
    };
    setState(prev => ({
      ...prev,
      guests: [...prev.guests, newGuest],
      unassignedGuestIds: [...prev.unassignedGuestIds, newGuest.id],
      lastSaved: new Date().toISOString(),
    }));
  }, [setState]);

  const removeGuest = useCallback((guestId) => {
    setState(prev => {
      const guest = prev.guests.find(g => g.id === guestId);
      if (!guest) return prev;
      const validGuestIds = prev.guests
        .filter(g => g.id !== guestId)
        .map(g => g.id);
      const lockedAssignments = normalizeLockedAssignmentsForGuests(prev.lockedAssignments, validGuestIds);

      return {
        ...prev,
        guests: prev.guests.filter(g => g.id !== guestId),
        tables: prev.tables.map(t => ({
          ...t,
          guestIds: t.guestIds.map(id => (id === guestId ? null : id)),
        })),
        unassignedGuestIds: prev.unassignedGuestIds.filter(id => id !== guestId),
        partyRows: (prev.partyRows ?? [])
          .map(row => {
            const guestIds = row.guestIds.filter(id => id !== guestId);
            return { ...row, guestIds, headcount: guestIds.length };
          })
          .filter(row => row.guestIds.length > 0),
        guestGroups: normalizeGuestGroups(
          (prev.guestGroups ?? []).map(group => ({
            ...group,
            guestIds: group.guestIds.filter(id => id !== guestId),
          })),
          validGuestIds,
          lockedAssignments
        ),
        lockedAssignments,
        lastSaved: new Date().toISOString(),
      };
    });
  }, [setState]);

  const updateGuest = useCallback((guestId, patch) => {
    setState(prev => {
      const current = prev.guests.find(g => g.id === guestId);
      if (!current) return prev;

      const nextName = patch.name?.trim() ?? current.name;
      const nextCategory = patch.category !== undefined ? normalizeCategory(patch.category) : current.category;
      const nextDiet = patch.diet?.trim() ?? current.diet;
      // Preserve nameEdited flag if explicitly provided in patch; otherwise keep existing value
      const nextNameEdited = patch.nameEdited !== undefined ? Boolean(patch.nameEdited) : (current.nameEdited ?? false);

      return {
        ...prev,
        guests: prev.guests.map(g =>
          g.id === guestId
            ? {
              ...g,
              name: nextName,
              category: nextCategory,
              diet: nextDiet,
              nameEdited: nextNameEdited,
            }
            : g
        ),
        partyRows: (prev.partyRows ?? []).map(row =>
          row.id === current.partyId && current.partyRole === PARTY_ROLE_PRIMARY
            ? {
              ...row,
              sourceName: nextName,
              category: nextCategory,
            }
            : row
        ),
        lastSaved: new Date().toISOString(),
      };
    });
  }, [setState]);


  const moveGuest = useCallback((guestId, targetTableId, seatIndex = null) => {
    const { nextState, result } = computeGuestMove(
      stateRef.current,
      guestId,
      targetTableId,
      seatIndex
    );

    if (result.success) setState(nextState);
    return result;
  }, [setState, stateRef]);

  const reorderUnassignedGuest = useCallback((guestId, targetGuestId, position = 'before') => {
    let result = { success: false, reason: '未分配名單排序未變更' };

    setState(prev => {
      const nextUnassignedGuestIds = reorderUnassignedGuestIds(
        prev.unassignedGuestIds,
        guestId,
        targetGuestId,
        position
      );
      const changed = nextUnassignedGuestIds.join('\u0000') !== (prev.unassignedGuestIds ?? []).join('\u0000');
      if (!changed) return prev;

      result = { success: true };
      return {
        ...prev,
        guests: moveGuestRecordNearGuest(prev.guests, guestId, targetGuestId, position),
        unassignedGuestIds: nextUnassignedGuestIds,
        lastSaved: new Date().toISOString(),
      };
    });

    return result;
  }, [setState]);

  /**
   * Batch-move several guests to one table, as a single undo step. All of the movable
   * ones are seated or none are; locked guests stay where they are.
   * Returns { moved: number, failed: number, reason?: string }.
   */
  const batchMoveGuests = useCallback((guestIds, targetTableId) => {
    let outcome = { moved: 0, failed: 0 };

    setState(prev => {
      const plan = planBatchAssignment(prev, guestIds, targetTableId);
      if (!plan?.canApply) {
        outcome = { moved: 0, failed: plan?.movers.length ?? guestIds.length, reason: plan ? describeBatchPlan(plan) : '桌次不存在' };
        return prev;
      }

      outcome = { moved: plan.movers.length, failed: 0 };
      return plan.movers.reduce(
        (current, guest) => computeGuestMove(current, guest.id, targetTableId).nextState,
        prev
      );
    });

    return outcome;
  }, [setState]);

  const swapSeatsInTable = useCallback((tableId, fromIndex, toIndex) => {
    setState(prev => {
      const tableIdx = prev.tables.findIndex(t => t.id === tableId);
      if (tableIdx === -1) return prev;
      const tableCapacity = normalizeTableCapacity(prev.tables[tableIdx].seats);
      if (!isValidSeatIndex(fromIndex, tableCapacity) || !isValidSeatIndex(toIndex, tableCapacity)) return prev;

      const guestIds = [...prev.tables[tableIdx].guestIds];
      [guestIds[fromIndex], guestIds[toIndex]] = [guestIds[toIndex], guestIds[fromIndex]];

      return {
        ...prev,
        tables: prev.tables.map((t, i) => i === tableIdx ? { ...t, guestIds } : t),
        lastSaved: new Date().toISOString(),
      };
    });
  }, [setState]);

  const swapGuestsBetweenSeats = useCallback((fromTableId, fromSeatIndex, toTableId, toSeatIndex) => {
    setState(prev => {
      const tables = prev.tables.map(t => ({ ...t, guestIds: [...t.guestIds] }));
      const fromIdx = tables.findIndex(t => t.id === fromTableId);
      const toIdx = tables.findIndex(t => t.id === toTableId);
      if (fromIdx === -1 || toIdx === -1) return prev;
      const fromCapacity = normalizeTableCapacity(tables[fromIdx].seats);
      const toCapacity = normalizeTableCapacity(tables[toIdx].seats);
      if (!isValidSeatIndex(fromSeatIndex, fromCapacity) || !isValidSeatIndex(toSeatIndex, toCapacity)) return prev;

      const fromGuestId = tables[fromIdx].guestIds[fromSeatIndex];
      const toGuestId = tables[toIdx].guestIds[toSeatIndex];

      tables[fromIdx].guestIds[fromSeatIndex] = toGuestId;
      tables[toIdx].guestIds[toSeatIndex] = fromGuestId;

      let guests = prev.guests;
      if (fromTableId !== toTableId) {
        guests = prev.guests.map(g => {
          if (g.id === fromGuestId) return { ...g, tableId: toTableId };
          if (g.id === toGuestId) return { ...g, tableId: fromTableId };
          return g;
        });
      }

      return { ...prev, guests, tables, lastSaved: new Date().toISOString() };
    });
  }, [setState]);

  // ─── Table operations ────────────────────────────────────────────────────────

  const addTable = useCallback(() => {
    setState(prev => {
      const newTable = {
        id: uuidv4(),
        label: createNextTableLabel(prev.tables),
        type: normalizeTableType(currentEvent?.defaultTableType),
        rotation: 0,
        seats: normalizeTableCapacity(currentEvent?.defaultTableCapacity ?? currentEvent?.defaultTableSize, DEFAULT_TABLE_CAPACITY),
        guestIds: emptySeats(normalizeTableCapacity(currentEvent?.defaultTableCapacity ?? currentEvent?.defaultTableSize, DEFAULT_TABLE_CAPACITY)),
      };
      return {
        ...prev,
        tables: [...prev.tables, newTable],
        canvasLayerOrder: addCanvasLayerRef(
          normalizeCanvasLayerOrder(prev.canvasLayerOrder, prev.tables, prev.venueElements),
          makeCanvasLayerRef(CANVAS_LAYER_TABLE, newTable.id)
        ),
        lastSaved: new Date().toISOString(),
      };
    });
  }, [currentEvent?.defaultTableCapacity, currentEvent?.defaultTableSize, currentEvent?.defaultTableType, setState]);

  const removeTable = useCallback((tableId) => {
    setState(prev => removeTableFromState(prev, tableId));
  }, [setState]);

  const renameTable = useCallback((tableId, newLabel) => {
    setState(prev => {
      const trimmed = newLabel.trim();
      // Guard: don't allow renaming to a label already used by another table
      const duplicate = trimmed && prev.tables.some(
        t => t.id !== tableId && t.label === trimmed
      );
      return {
        ...prev,
        tables: prev.tables.map(t =>
          t.id === tableId
            ? { ...t, label: (!trimmed || duplicate) ? t.label : trimmed }
            : t
        ),
        lastSaved: new Date().toISOString(),
      };
    });
  }, [setState]);

  const updateTableSettings = useCallback((tableId, patch = {}) => {
    setState(prev => ({
      ...prev,
      tables: prev.tables.map(table => {
        if (table.id !== tableId) return table;
        const occupied = (table.guestIds ?? []).filter(Boolean).length;
        const nextCapacity = patch.seats !== undefined
          ? Math.max(occupied, normalizeTableCapacity(patch.seats, table.seats))
          : normalizeTableCapacity(table.seats);
        const nextType = patch.type !== undefined ? normalizeTableType(patch.type) : normalizeTableType(table.type);
        const nextRotation = patch.rotation !== undefined
          ? normalizeTableRotation(patch.rotation, nextType)
          : normalizeTableRotation(table.rotation, nextType);
        const hasCustomShapePatch = Object.prototype.hasOwnProperty.call(patch, 'customShape');
        const customShape = normalizeTableCustomShape(
          hasCustomShapePatch ? patch.customShape : table.customShape
        );

        return {
          ...table,
          type: nextType,
          rotation: nextRotation,
          seats: nextCapacity,
          guestIds: normalizeSeatArray(table.guestIds, nextCapacity),
          customShape: customShape ?? undefined,
        };
      }),
      lastSaved: new Date().toISOString(),
    }));
  }, [setState]);

  const updateTablePosition = useCallback((tableId, pos) => {
    setState(prev => ({
      ...prev,
      tablePositions: { ...prev.tablePositions, [tableId]: pos },
      lastSaved: new Date().toISOString(),
    }));
  }, [setState]);
  const createVenueElement = useCallback((type = 'custom') => {
    setState(prev => {
      const element = buildVenueElement({
        type,
        index: (prev.venueElements ?? []).length,
      });
      return {
        ...prev,
        venueElements: [...(prev.venueElements ?? []), element],
        canvasLayerOrder: addCanvasLayerRef(
          normalizeCanvasLayerOrder(prev.canvasLayerOrder, prev.tables, prev.venueElements),
          makeCanvasLayerRef(CANVAS_LAYER_VENUE, element.id)
        ),
        lastSaved: new Date().toISOString(),
      };
    });
  }, [setState]);

  const updateVenueElement = useCallback((elementId, patch = {}) => {
    setState(prev => ({
      ...prev,
      venueElements: (prev.venueElements ?? []).map(element => {
        if (element.id !== elementId) return element;
        return normalizeVenueElementPatch(element, patch);
      }),
      lastSaved: new Date().toISOString(),
    }));
  }, [setState]);

  const duplicateVenueElement = useCallback((elementId) => {
    setState(prev => {
      const source = (prev.venueElements ?? []).find(element => element.id === elementId);
      if (!source) return prev;
      const sourceLabel = String(source.label ?? '').trim();
      const duplicate = buildVenueElement({
        ...source,
        id: uuidv4(),
        label: sourceLabel ? `${sourceLabel} 複本` : '',
        x: clampVenueNumber((source.x ?? 120) + 28, 0, MAX_CANVAS_SIZE, 148),
        y: clampVenueNumber((source.y ?? 120) + 28, 0, MAX_CANVAS_SIZE, 148),
        locked: false,
      });
      return {
        ...prev,
        venueElements: [...(prev.venueElements ?? []), duplicate],
        canvasLayerOrder: addCanvasLayerRef(
          normalizeCanvasLayerOrder(prev.canvasLayerOrder, prev.tables, prev.venueElements),
          makeCanvasLayerRef(CANVAS_LAYER_VENUE, duplicate.id)
        ),
        lastSaved: new Date().toISOString(),
      };
    });
  }, [setState]);

  const removeVenueElement = useCallback((elementId) => {
    setState(prev => {
      const nextVenueElements = (prev.venueElements ?? []).filter(element => element.id !== elementId);
      return {
        ...prev,
        venueElements: nextVenueElements,
        canvasLayerOrder: removeCanvasLayerRef(
          normalizeCanvasLayerOrder(prev.canvasLayerOrder, prev.tables, nextVenueElements),
          makeCanvasLayerRef(CANVAS_LAYER_VENUE, elementId)
        ),
        lastSaved: new Date().toISOString(),
      };
    });
  }, [setState]);

  /**
   * Bulk import guests — dedup by name only (trimmed, case-sensitive).
   * Covers guests in the unassigned pool AND those already seated at tables.
   * Patches import-managed fields and applies incoming table labels when present.
   * Returns counts so the caller can show an accurate toast.
   */
  const importGuests = useCallback((guestList, options = {}) => {
    let importResult = {
      added: 0,
      updated: 0,
      skipped: 0,
      sourceDuplicateRows: 0,
      assigned: 0,
      createdTables: 0,
      unassignedDueToFullTables: 0,
    };

    setState(prev => {
      const { nextState, result } = applyGuestImport(prev, guestList, options);
      importResult = result;
      return {
        ...nextState,
        canvasLayerOrder: normalizeCanvasLayerOrder(nextState.canvasLayerOrder, nextState.tables, nextState.venueElements),
      };
    }, { largeImportRows: options.largeImportRows });

    return importResult;
  }, [setState]);

  const applyAutoSeatPlan = useCallback((plan) => {
    if (!plan?.nextState) {
      return { success: false, reason: '沒有可套用的自動排座預覽' };
    }

    const currentFingerprint = buildAutoSeatFingerprint(stateRef.current, plan.rules);
    if (currentFingerprint !== plan.sourceFingerprint) {
      return { success: false, reason: '座位資料已變更，請重新產生預覽。' };
    }

    const nextState = {
      ...plan.nextState,
      seatingRules: normalizeSeatingRules(plan.rules),
      lockedAssignments: normalizeLockedAssignments(plan.nextState.lockedAssignments),
      canvasLayerOrder: normalizeCanvasLayerOrder(
        plan.nextState.canvasLayerOrder,
        plan.nextState.tables,
        plan.nextState.venueElements
      ),
      guestGroups: normalizeGuestGroups(
        plan.nextState.guestGroups,
        plan.nextState.guests.map(guest => guest.id),
        plan.nextState.lockedAssignments
      ),
      lastSaved: new Date().toISOString(),
    };

    if (!validateTableCapacity(nextState.tables)) {
      return { success: false, reason: '自動排座結果超過桌次容量，已取消套用。' };
    }

    setState(nextState);
    return { success: true };
  }, [setState, stateRef]);

  const createGuestGroup = useCallback((groupInput) => {
    setState(prev => {
      const validGuestIds = prev.guests.map(guest => guest.id);
      const guestIds = Array.from(new Set(groupInput.guestIds ?? []))
        .filter(guestId => validGuestIds.includes(guestId));
      if (guestIds.length === 0) return prev;

      const nextGroups = normalizeGuestGroups([
        ...(prev.guestGroups ?? []),
        {
          id: uuidv4(),
          name: groupInput.name?.trim() || `群組 ${((prev.guestGroups ?? []).length + 1)}`,
          guestIds,
          sourcePartyId: null,
          preference: normalizeGroupPreference(groupInput.preference),
          locked: false,
          notes: groupInput.notes?.trim() ?? '',
        },
      ], validGuestIds, prev.lockedAssignments);

      return {
        ...prev,
        guestGroups: nextGroups,
        lastSaved: new Date().toISOString(),
      };
    });
  }, [setState]);

  const updateGuestGroup = useCallback((groupId, patch) => {
    setState(prev => {
      const validGuestIds = prev.guests.map(guest => guest.id);
      const nextGroups = normalizeGuestGroups(
        (prev.guestGroups ?? []).map(group => {
          if (group.id !== groupId) return group;
          return {
            ...group,
            ...patch,
            name: patch.name !== undefined ? patch.name : group.name,
            preference: patch.preference !== undefined
              ? normalizeGroupPreference(patch.preference)
              : group.preference,
          };
        }),
        validGuestIds,
        prev.lockedAssignments
      );

      return {
        ...prev,
        guestGroups: nextGroups,
        lastSaved: new Date().toISOString(),
      };
    });
  }, [setState]);

  const addGuestToGroup = useCallback((groupId, guestIds) => {
    setState(prev => {
      const requestedGuestIds = (Array.isArray(guestIds) ? guestIds : [guestIds])
        .map(guestId => String(guestId ?? '').trim())
        .filter(Boolean);
      const uniqueRequestedGuestIds = Array.from(new Set(requestedGuestIds));
      const validGuestIds = prev.guests.map(guest => guest.id);
      const validGuestIdSet = new Set(validGuestIds);
      const targetGroup = (prev.guestGroups ?? []).find(group => group.id === groupId);
      if (uniqueRequestedGuestIds.length === 0 || !targetGroup) return prev;

      const existingGuestIds = new Set(targetGroup.guestIds ?? []);
      const guestIdsToAdd = uniqueRequestedGuestIds.filter(guestId =>
        validGuestIdSet.has(guestId) && !existingGuestIds.has(guestId)
      );
      if (guestIdsToAdd.length === 0) return prev;

      const lockedAssignments = targetGroup.locked
        ? guestIdsToAdd.reduce(
          (acc, guestId) => ({ ...acc, [guestId]: true }),
          { ...(prev.lockedAssignments ?? {}) }
        )
        : (prev.lockedAssignments ?? {});

      return {
        ...prev,
        lockedAssignments,
        guestGroups: appendGuestsToGroup(
          prev.guestGroups,
          groupId,
          guestIdsToAdd,
          validGuestIds,
          lockedAssignments
        ),
        lastSaved: new Date().toISOString(),
      };
    });
  }, [setState]);

  const removeGuestFromGroup = useCallback((groupId, guestId) => {
    setState(prev => ({
      ...prev,
      guestGroups: normalizeGuestGroups(
        (prev.guestGroups ?? []).map(group =>
          group.id === groupId
            ? { ...group, guestIds: group.guestIds.filter(id => id !== guestId) }
            : group
        ),
        prev.guests.map(guest => guest.id),
        prev.lockedAssignments
      ),
      lastSaved: new Date().toISOString(),
    }));
  }, [setState]);

  const removeGuestGroup = useCallback((groupId) => {
    setState(prev => ({
      ...prev,
      guestGroups: (prev.guestGroups ?? []).filter(group => group.id !== groupId),
      lastSaved: new Date().toISOString(),
    }));
  }, [setState]);

  const toggleGuestLock = useCallback((guestId, locked) => {
    setState(prev => {
      const guestExists = prev.guests.some(guest => guest.id === guestId);
      if (!guestExists) return prev;

      const lockedAssignments = { ...(prev.lockedAssignments ?? {}) };
      if (locked) lockedAssignments[guestId] = true;
      else delete lockedAssignments[guestId];

      return {
        ...prev,
        lockedAssignments,
        guestGroups: syncGuestGroupLocks(prev.guestGroups, lockedAssignments),
        lastSaved: new Date().toISOString(),
      };
    });
  }, [setState]);

  const toggleGroupLock = useCallback((groupId, locked) => {
    setState(prev => {
      const targetGroup = (prev.guestGroups ?? []).find(group => group.id === groupId);
      if (!targetGroup) return prev;

      const validGuestIds = new Set(prev.guests.map(guest => guest.id));
      const lockedAssignments = { ...(prev.lockedAssignments ?? {}) };
      targetGroup.guestIds
        .filter(guestId => validGuestIds.has(guestId))
        .forEach(guestId => {
          if (locked) lockedAssignments[guestId] = true;
          else delete lockedAssignments[guestId];
        });

      return {
        ...prev,
        lockedAssignments,
        guestGroups: syncGuestGroupLocks(
          (prev.guestGroups ?? []).map(group =>
            group.id === groupId ? { ...group, locked } : group
          ),
          lockedAssignments
        ),
        lastSaved: new Date().toISOString(),
      };
    });
  }, [setState]);

  const reorderCanvasLayer = useCallback((targetRef, action) => {
    setState(prev => {
      const currentOrder = normalizeCanvasLayerOrder(prev.canvasLayerOrder, prev.tables, prev.venueElements);
      const nextOrder = moveCanvasLayerRef(currentOrder, targetRef, action);
      if (JSON.stringify(currentOrder) === JSON.stringify(nextOrder)) return prev;
      return {
        ...prev,
        canvasLayerOrder: nextOrder,
        lastSaved: new Date().toISOString(),
      };
    });
  }, [setState]);

  const reorderCanvasLayerToIndex = useCallback((targetRef, toIndex) => {
    setState(prev => {
      const currentOrder = normalizeCanvasLayerOrder(prev.canvasLayerOrder, prev.tables, prev.venueElements);
      const nextOrder = moveCanvasLayerToIndex(currentOrder, targetRef, toIndex);
      if (JSON.stringify(currentOrder) === JSON.stringify(nextOrder)) return prev;
      return {
        ...prev,
        canvasLayerOrder: nextOrder,
        lastSaved: new Date().toISOString(),
      };
    });
  }, [setState]);

  const resetAll = useCallback(() => {
    setState(buildInitialState());
  }, [setState]);

  const restoreState = useCallback((nextState) => {
    setState({
      ...normalizeSeatingState(nextState),
      lastSaved: new Date().toISOString(),
    });
  }, [setState]);

  // ─── Derived helpers ─────────────────────────────────────────────────────────

  const getGuestById = useCallback((id) => state.guests.find(g => g.id === id), [state.guests]);
  const getTableById = useCallback((id) => state.tables.find(t => t.id === id), [state.tables]);

  const derivedGuestState = useMemo(
    () => deriveGuestTableState(state.guests, state.tables),
    [state.guests, state.tables]
  );
  const derivedGuests = derivedGuestState.guests;
  const assignedSeatCount = derivedGuests.filter(guest => guest.tableId != null).length;
  const unassignedSeatCount = derivedGuests.length - assignedSeatCount;

  const stats = {
    total: state.guests.length,
    partyTotal: (state.partyRows ?? []).length,
    seatTotal: derivedGuests.length,
    assigned: assignedSeatCount,
    assignedSeats: assignedSeatCount,
    unassigned: unassignedSeatCount,
    unassignedSeats: unassignedSeatCount,
  };

  return {
    state,
    events,
    currentEvent,
    createEvent,
    updateEvent,
    switchEvent,
    duplicateEvent,
    deleteEvent,
    clearAllLocalData,
    storageReady,
    storageStatus,
    stats,
    getGuestById,
    getTableById,
    addGuest,
    updateGuest,
    removeGuest,
    moveGuest,
    reorderUnassignedGuest,
    batchMoveGuests,
    swapSeatsInTable,
    swapGuestsBetweenSeats,
    addTable,
    removeTable,
    renameTable,
    updateTableSettings,
    importGuests,
    applyAutoSeatPlan,
    createGuestGroup,
    updateGuestGroup,
    addGuestToGroup,
    removeGuestFromGroup,
    removeGuestGroup,
    toggleGuestLock,
    toggleGroupLock,
    updateTablePosition,
    createVenueElement,
    updateVenueElement,
    duplicateVenueElement,
    removeVenueElement,
    reorderCanvasLayer,
    reorderCanvasLayerToIndex,
    restoreState,
    resetAll,
    saveNow,
    backup,
    markBackedUp,
    getBackupBaseline,
    createRestorePoint,
    readRestorePoint,
    verifyStored,
    replaceContent,
    saveFailure,
    retryFailedSave,
    dismissSaveFailure,
    loadFailed,
    conflict,
    hasUnsavedChanges,
    loadLatestVersion,
    saveAsNewActivity,
    getEditBlockReason,
  };
}

function clampVenueNumber(value, min, max, fallback) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, Math.round(parsed)));
}

function buildVenueElement(input = {}) {
  const type = normalizeVenueElementType(input.type);
  const index = Number.isInteger(input.index) ? input.index : 0;
  const defaults = getVenueElementDefaults(type, index);
  const rawRotation = Number(input.rotation);
  const customShape = type === 'custom-shape'
    ? normalizeVenueCustomShape(input.customShape) ?? createDefaultVenueCustomShape()
    : undefined;

  return {
    id: input.id ?? uuidv4(),
    type,
    label: normalizeVenueElementLabel(input, defaults.label),
    x: clampVenueNumber(input.x, 0, MAX_CANVAS_SIZE, defaults.x),
    y: clampVenueNumber(input.y, 0, MAX_CANVAS_SIZE, defaults.y),
    width: clampVenueNumber(input.width, MIN_VENUE_ELEMENT_WIDTH, MAX_VENUE_ELEMENT_WIDTH, defaults.width),
    height: clampVenueNumber(input.height, MIN_VENUE_ELEMENT_HEIGHT, MAX_VENUE_ELEMENT_HEIGHT, defaults.height),
    rotation: Number.isFinite(rawRotation) ? ((rawRotation % 360) + 360) % 360 : 0,
    labelFontSize: normalizeVenueLabelFontSize(input.labelFontSize),
    locked: input.locked === true,
    customShape,
  };
}

function normalizeVenueElementPatch(element, patch) {
  return buildVenueElement({
    ...element,
    ...patch,
    id: element.id,
    type: patch.type !== undefined ? patch.type : element.type,
    label: patch.label !== undefined ? patch.label : element.label,
    rotation: patch.rotation !== undefined ? patch.rotation : element.rotation,
    locked: patch.locked !== undefined ? patch.locked === true : element.locked === true,
  });
}

function normalizeVenueElementLabel(input, fallback) {
  if (!Object.prototype.hasOwnProperty.call(input, 'label') || input.label == null) {
    return fallback;
  }

  return String(input.label).trim();
}

function getVenueElementDefaults(type, index = 0) {
  const offset = (index % 8) * 24;
  const presets = {
    rectangle: { label: '方形', width: 180, height: 72, x: 160 + offset, y: 240 + offset },
    entrance: { label: '入口', width: 140, height: 56, x: 80 + offset, y: 1840 + offset },
    photo: { label: '拍照區', width: 180, height: 72, x: 1180 + offset, y: 140 + offset },
    service: { label: '服務台', width: 160, height: 64, x: 120 + offset, y: 150 + offset },
    pillar: { label: '圓形', width: 80, height: 80, x: 860 + offset, y: 520 + offset },
    'custom-shape': { label: '自訂形', width: 180, height: 96, x: 160 + offset, y: 240 + offset },
    custom: { label: '場地元素', width: 160, height: 64, x: 160 + offset, y: 240 + offset },
  };
  return presets[type] ?? presets.custom;
}
function normalizeVenueElementType(value) {
  const normalized = String(value ?? 'custom').trim() || 'custom';
  return normalized === 'stage' ? 'rectangle' : normalized;
}
