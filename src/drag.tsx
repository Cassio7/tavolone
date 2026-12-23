import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';
import type { Action } from './store';
import { menuColorOf } from './summary';
import type { State } from './types';

/**
 * Trascinamento di una persona (dalla lista o da una sedia) verso:
 * - un elemento con `data-seat="<tableId>:<indice>"` → la siede lì (scambiando se occupata)
 * - un elemento con `data-drop="unassign"` → la toglie dal tavolo
 * Usa pointer events, così funziona anche col touch e sopra l'SVG.
 */

type DropTarget = { kind: 'seat'; tableId: string; seat: number; key: string } | { kind: 'unassign'; key: 'unassign' };

interface DragState {
  personId: string;
  x: number;
  y: number;
  /** Chiave del bersaglio sotto il puntatore: "<tableId>:<indice>" oppure "unassign". */
  over: string | null;
}

interface DragApi {
  drag: DragState | null;
  /** Inizia un possibile trascinamento; se il puntatore non si muove, chiama onClick. */
  startDrag: (personId: string, e: ReactPointerEvent, onClick?: () => void) => void;
}

const DragContext = createContext<DragApi | null>(null);

function targetAt(x: number, y: number): DropTarget | null {
  const el = document.elementFromPoint(x, y);
  if (!el) return null;
  const seatEl = el.closest('[data-seat]');
  if (seatEl) {
    const key = seatEl.getAttribute('data-seat')!;
    const i = key.lastIndexOf(':');
    return { kind: 'seat', tableId: key.slice(0, i), seat: Number(key.slice(i + 1)), key };
  }
  if (el.closest('[data-drop="unassign"]')) return { kind: 'unassign', key: 'unassign' };
  return null;
}

export function PersonDragProvider({
  state,
  dispatch,
  children,
}: {
  state: State;
  dispatch: (a: Action) => void;
  children: ReactNode;
}) {
  const [drag, setDrag] = useState<DragState | null>(null);
  const cleanupRef = useRef<(() => void) | null>(null);
  useEffect(() => () => cleanupRef.current?.(), []);

  const startDrag = useCallback<DragApi['startDrag']>(
    (personId, e, onClick) => {
      cleanupRef.current?.();
      const sx = e.clientX;
      const sy = e.clientY;
      let moved = false;

      const move = (ev: PointerEvent) => {
        if (!moved && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 5) return;
        moved = true;
        document.body.classList.add('is-dragging');
        setDrag({ personId, x: ev.clientX, y: ev.clientY, over: targetAt(ev.clientX, ev.clientY)?.key ?? null });
      };
      const up = (ev: PointerEvent) => {
        cleanup();
        if (!moved) {
          onClick?.();
          return;
        }
        const t = targetAt(ev.clientX, ev.clientY);
        if (t?.kind === 'seat') dispatch({ type: 'assign', personId, tableId: t.tableId, seat: t.seat });
        else if (t?.kind === 'unassign') dispatch({ type: 'unassign', personId });
      };
      function cleanup() {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        window.removeEventListener('pointercancel', cleanup);
        document.body.classList.remove('is-dragging');
        setDrag(null);
        cleanupRef.current = null;
      }
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
      window.addEventListener('pointercancel', cleanup);
      cleanupRef.current = cleanup;
    },
    [dispatch],
  );

  const person = drag ? state.people.find((p) => p.id === drag.personId) : undefined;

  return (
    <DragContext.Provider value={{ drag, startDrag }}>
      {children}
      {drag && person && (
        <div className="drag-ghost" style={{ left: drag.x, top: drag.y }}>
          <span className="dot" style={{ background: menuColorOf(state, person) }} />
          {person.name}
        </div>
      )}
    </DragContext.Provider>
  );
}

export function usePersonDrag(): DragApi {
  const ctx = useContext(DragContext);
  if (!ctx) throw new Error('usePersonDrag fuori da PersonDragProvider');
  return ctx;
}
