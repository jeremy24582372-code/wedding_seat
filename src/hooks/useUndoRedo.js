import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * useUndoRedo — Generic undo/redo hook for seating state.
 *
 * Rather than diffing individual mutations, we snapshot the restore-grade
 * seating state plus the interactive floor-plan settings on each commit. That
 * keeps canvas operations undoable even when a single user action updates
 * multiple state boundaries, such as table position + guest locks.
 *
 * @param {{ maxHistory?: number }} options
 */
export function useUndoRedo({ maxHistory = 30 } = {}) {
  // history[0] is the oldest.  pointer indexes the "current" snapshot.
  const [history, setHistory] = useState([]);
  const [pointer, setPointer] = useState(-1);

  // Avoid stale closures in the keyboard handler
  const historyRef = useRef(history);
  const pointerRef = useRef(pointer);
  useEffect(() => {
    historyRef.current = history;
  }, [history]);

  useEffect(() => {
    pointerRef.current = pointer;
  }, [pointer]);

  const canUndo = pointer > 0;
  const canRedo = pointer < history.length - 1;

  /**
   * Capture a new snapshot.  Called after each state mutation.
   * Any "future" history after the current pointer is discarded (standard undo
   * semantics: new action after undo trims the redo stack).
   */
  const capture = useCallback((state, options = {}) => {
    const snapshot = createUndoSnapshot(state, options);
    if (!snapshot) return;

    setHistory((prev) => {
      const current = pointerRef.current;

      // Don't push duplicates — compare JSON of the last snapshot
      if (current >= 0 && current < prev.length) {
        if (snapshotsEqual(prev[current], snapshot)) return prev;
      }

      // Trim redo future
      const base = prev.slice(0, current + 1);
      const next = [...base, snapshot];

      // Enforce max history depth
      if (next.length > maxHistory) {
        const trimmed = next.slice(next.length - maxHistory);
        setPointer(trimmed.length - 1);
        return trimmed;
      }

      setPointer(next.length - 1);
      return next;
    });
  }, [maxHistory]);

  /**
   * Clear history.  Called after destructive operations like import or
   * restoreState, where undo would not make conceptual sense.
   */
  const clearHistory = useCallback(() => {
    setHistory([]);
    setPointer(-1);
  }, []);

  /**
   * Undo — returns the previous snapshot, or null if at the beginning.
   */
  const undo = useCallback(() => {
    const h = historyRef.current;
    const p = pointerRef.current;
    if (p <= 0) return null;
    const newPointer = p - 1;
    setPointer(newPointer);
    return h[newPointer];
  }, []);

  /**
   * Redo — returns the next snapshot, or null if at the end.
   */
  const redo = useCallback(() => {
    const h = historyRef.current;
    const p = pointerRef.current;
    if (p >= h.length - 1) return null;
    const newPointer = p + 1;
    setPointer(newPointer);
    return h[newPointer];
  }, []);

  return {
    capture,
    clearHistory,
    undo,
    redo,
    canUndo,
    canRedo,
  };
}

// ── Internal helpers ─────────────────────────────────────────────

export function createUndoSnapshot(state, { floorPlanSettings = null } = {}) {
  if (!state || !Array.isArray(state.guests)) return null;
  return {
    appState: {
      guests: state.guests,
      tables: state.tables,
      unassignedGuestIds: state.unassignedGuestIds,
      tablePositions: state.tablePositions ?? {},
      partyRows: state.partyRows ?? [],
      guestGroups: state.guestGroups ?? [],
      seatingRules: state.seatingRules ?? {},
      lockedAssignments: state.lockedAssignments ?? {},
      venueElements: state.venueElements ?? [],
      canvasLayerOrder: state.canvasLayerOrder ?? [],
    },
    floorPlanSettings: floorPlanSettings ?? null,
  };
}

function snapshotsEqual(a, b) {
  if (a === b) return true;
  if (!a || !b) return false;
  // Shallow comparison by JSON — snapshots are small enough for this
  try {
    return JSON.stringify(a) === JSON.stringify(b);
  } catch {
    return false;
  }
}
