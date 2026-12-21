import { useCallback, useReducer } from 'react'

// Design state with undo/redo. Rapid edits to the same control (dragging the
// colour picker, typing) are merged into one history step.
const LIMIT = 80
const MERGE_MS = 700

function reducer(state, action) {
  switch (action.type) {
    case 'set': {
      const next = action.update(state.present)
      if (JSON.stringify(next) === JSON.stringify(state.present)) return state
      const now = Date.now()
      const merge = action.key && action.key === state.lastKey && now - state.lastTime < MERGE_MS
      return {
        past: merge ? state.past : [...state.past, state.present].slice(-LIMIT),
        present: next,
        future: [],
        lastKey: action.key || null,
        lastTime: now,
      }
    }
    case 'undo': {
      if (!state.past.length) return state
      return {
        past: state.past.slice(0, -1),
        present: state.past[state.past.length - 1],
        future: [state.present, ...state.future],
        lastKey: null,
        lastTime: 0,
      }
    }
    case 'redo': {
      if (!state.future.length) return state
      return {
        past: [...state.past, state.present],
        present: state.future[0],
        future: state.future.slice(1),
        lastKey: null,
        lastTime: 0,
      }
    }
    default:
      return state
  }
}

export function useDesign(initial) {
  const [state, dispatch] = useReducer(reducer, null, () => ({ past: [], present: initial, future: [], lastKey: null, lastTime: 0 }))
  const update = useCallback((fn, key) => dispatch({ type: 'set', update: fn, key }), [])
  const undo = useCallback(() => dispatch({ type: 'undo' }), [])
  const redo = useCallback(() => dispatch({ type: 'redo' }), [])
  return { design: state.present, update, undo, redo, canUndo: state.past.length > 0, canRedo: state.future.length > 0 }
}
