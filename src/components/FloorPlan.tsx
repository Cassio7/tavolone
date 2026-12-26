import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { usePersonDrag } from '../drag';
import { clampPosition, roomFor, SEAT_R, seatLayout, tableGeometry } from '../geometry';
import { MAX_SEATS, uid, type Action } from '../store';
import { menuColorOf, menuNameOf } from '../summary';
import type { Selection, Shape, State, Table } from '../types';
import { seatLabel, seatNames } from './seatText';

interface Props {
  state: State;
  dispatch: (a: Action) => void;
  selection: Selection;
  setSelection: (s: Selection) => void;
}

/** Vista: (x, y) è l'angolo in alto a sinistra in cm, scale è pixel per cm. */
interface View {
  x: number;
  y: number;
  scale: number;
}

type Gesture =
  | { kind: 'pan'; sx: number; sy: number; vx: number; vy: number; moved: boolean }
  | { kind: 'table'; id: string; ox: number; oy: number; sx: number; sy: number; moved: boolean };

/** Spostamento con le frecce, in cm; con Maiusc va più veloce. */
const KEY_STEP = 10;
const KEY_STEP_FAST = 50;
const ARROWS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

const MIN_SCALE = 0.05;
const MAX_SCALE = 4;
const clampScale = (s: number) => Math.min(MAX_SCALE, Math.max(MIN_SCALE, s));

const fmtMeters = (cm: number) => (cm / 100).toLocaleString('it-IT', { maximumFractionDigits: 1 });

function replacedInBulk(before: Table[], after: Table[]): boolean {
  if (before === after) return false;
  const ids = new Set(before.map((t) => t.id));
  const kept = after.filter((t) => ids.has(t.id)).length;
  const changed = before.length + after.length - 2 * kept;
  return changed > 1 || (changed === 1 && kept === 0);
}

export function FloorPlan({ state, dispatch, selection, setSelection }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [view, setView] = useState<View>({ x: 0, y: 0, scale: 0.4 });
  const viewRef = useRef(view);
  viewRef.current = view;
  const gesture = useRef<Gesture | null>(null);
  const [newSeats, setNewSeats] = useState(8);
  const [moveStatus, setMoveStatus] = useState('');
  const { drag, startDrag } = usePersonDrag();

  const room = useMemo(() => roomFor(state.tables, state.people.length), [state.tables, state.people.length]);
  const people = useMemo(() => new Map(state.people.map((p) => [p.id, p])), [state.people]);
  const names = useMemo(() => seatNames(state.people), [state.people]);
  const missing = state.people.length - state.tables.reduce((n, t) => n + t.seats, 0);

  useLayoutEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setSize({ w: width, h: height });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const fit = useCallback(() => {
    if (!size.w || !size.h) return;
    const top = 64; // spazio per la barra strumenti
    const pad = 32;
    const scale = clampScale(Math.min((size.w - 2 * pad) / room.width, (size.h - top - 2 * pad) / room.height));
    setView({
      scale,
      x: room.width / 2 - size.w / 2 / scale,
      y: room.height / 2 - (size.h + top) / 2 / scale,
    });
  }, [size, room]);

  // Adatta la vista all'avvio e quando i tavoli cambiano in blocco (esempio, importazione,
  // svuotamento e i relativi annulla/ripeti); non quando se ne aggiunge o toglie uno solo.
  const fittedTables = useRef<Table[] | null>(null);
  useEffect(() => {
    if (!size.w || !size.h) return;
    const before = fittedTables.current;
    fittedTables.current = state.tables;
    if (!before || replacedInBulk(before, state.tables)) fit();
  }, [size, state.tables, fit]);

  const zoomAt = useCallback((factor: number, px: number, py: number) => {
    const v = viewRef.current;
    const scale = clampScale(v.scale * factor);
    const wx = v.x + px / v.scale;
    const wy = v.y + py / v.scale;
    setView({ scale, x: wx - px / scale, y: wy - py / scale });
  }, []);

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = svg.getBoundingClientRect();
      const k = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015));
      zoomAt(k, e.clientX - rect.left, e.clientY - rect.top);
    };
    svg.addEventListener('wheel', onWheel, { passive: false });
    return () => svg.removeEventListener('wheel', onWheel);
  }, [zoomAt]);

  const toWorld = (clientX: number, clientY: number) => {
    const rect = svgRef.current!.getBoundingClientRect();
    const v = viewRef.current;
    return { x: v.x + (clientX - rect.left) / v.scale, y: v.y + (clientY - rect.top) / v.scale };
  };

  const onBackgroundDown = (e: PointerEvent<SVGSVGElement>) => {
    if (e.button !== 0) return;
    svgRef.current!.setPointerCapture(e.pointerId);
    gesture.current = { kind: 'pan', sx: e.clientX, sy: e.clientY, vx: view.x, vy: view.y, moved: false };
  };

  const onTableDown = (e: PointerEvent, t: Table) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    svgRef.current!.setPointerCapture(e.pointerId);
    const w = toWorld(e.clientX, e.clientY);
    gesture.current = { kind: 'table', id: t.id, ox: w.x - t.x, oy: w.y - t.y, sx: e.clientX, sy: e.clientY, moved: false };
  };

  const onSeatDown = (e: PointerEvent, tableId: string, seat: number, personId: string | null) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();
    const select = () => setSelection({ tableId, seat });
    if (personId) startDrag(personId, e, select);
    else select();
  };

  const onPointerMove = (e: PointerEvent) => {
    const g = gesture.current;
    if (!g) return;
    if (!g.moved && Math.hypot(e.clientX - g.sx, e.clientY - g.sy) < 4) return;
    g.moved = true;
    if (g.kind === 'pan') {
      setView((v) => ({ ...v, x: g.vx - (e.clientX - g.sx) / v.scale, y: g.vy - (e.clientY - g.sy) / v.scale }));
    } else {
      const w = toWorld(e.clientX, e.clientY);
      dispatch({ type: 'moveTable', id: g.id, x: w.x - g.ox, y: w.y - g.oy });
    }
  };

  const onPointerUp = () => {
    const g = gesture.current;
    gesture.current = null;
    if (!g || g.moved) return;
    setSelection(g.kind === 'pan' ? null : { tableId: g.id });
  };

  /** Se il punto è fuori dalla vista, lo porta al centro. */
  const reveal = (x: number, y: number) =>
    setView((v) => {
      const w = size.w / v.scale;
      const h = size.h / v.scale;
      if (x >= v.x && x <= v.x + w && y >= v.y && y <= v.y + h) return v;
      return { ...v, x: x - w / 2, y: y - h / 2 };
    });

  const onTableKey = (e: KeyboardEvent, t: Table) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      setSelection({ tableId: t.id });
      return;
    }
    const arrow = ARROWS[e.key];
    if (!arrow) return;
    e.preventDefault();
    const step = e.shiftKey ? KEY_STEP_FAST : KEY_STEP;
    const p = clampPosition(t, t.x + arrow[0] * step, t.y + arrow[1] * step);
    dispatch({ type: 'moveTable', id: t.id, ...p });
    if (selection?.tableId !== t.id) setSelection({ tableId: t.id });
    setMoveStatus(`${t.name}: ${fmtMeters(p.x)} m da sinistra, ${fmtMeters(p.y)} m dall’alto`);
    reveal(p.x, p.y);
  };

  const addTable = (shape: Shape) => {
    const id = uid();
    dispatch({ type: 'addTable', id, shape, seats: newSeats });
    setSelection({ tableId: id });
  };

  const vw = size.w / view.scale || 1;
  const vh = size.h / view.scale || 1;

  return (
    <main className="floor" ref={wrapRef}>
      <svg
        ref={svgRef}
        className="floor-svg"
        role="group"
        aria-label="Pianta della sala"
        viewBox={`${view.x} ${view.y} ${vw} ${vh}`}
        onPointerDown={onBackgroundDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={() => (gesture.current = null)}
      >
        <defs>
          <pattern id="grid" width="100" height="100" patternUnits="userSpaceOnUse">
            <path d="M 100 0 L 0 0 0 100" className="grid-line" vectorEffect="non-scaling-stroke" />
          </pattern>
        </defs>

        <rect className="room" x={0} y={0} width={room.width} height={room.height} vectorEffect="non-scaling-stroke" />
        <rect x={0} y={0} width={room.width} height={room.height} fill="url(#grid)" pointerEvents="none" />
        <text className="room-label" x={0} y={-14 / view.scale} fontSize={13 / view.scale}>
          Sala {fmtMeters(room.width)} × {fmtMeters(room.height)} m
        </text>

        {state.tables.map((t) => {
          const g = tableGeometry(t.shape, t.seats);
          const layout = seatLayout(t);
          const occ = state.seating[t.id] ?? [];
          const seated = occ.filter(Boolean).length;
          const isSel = selection?.tableId === t.id;
          return (
            <g key={t.id} className={'tbl' + (isSel ? ' sel' : '')}>
              <g
                transform={`translate(${t.x} ${t.y}) rotate(${t.rotation})`}
                className="tbl-body"
                role="button"
                tabIndex={0}
                aria-label={`${t.name}, ${seated} di ${t.seats} posti occupati`}
                aria-describedby="table-keys"
                onPointerDown={(e) => onTableDown(e, t)}
                onKeyDown={(e) => onTableKey(e, t)}
                onFocus={(e) => e.currentTarget.matches(':focus-visible') && reveal(t.x, t.y)}
              >
                {t.shape === 'round' ? (
                  <circle r={g.width / 2} vectorEffect="non-scaling-stroke" />
                ) : (
                  <rect x={-g.width / 2} y={-g.height / 2} width={g.width} height={g.height} rx={8} vectorEffect="non-scaling-stroke" />
                )}
              </g>
              <text className="tbl-name" x={t.x} y={t.y - 9}>
                {t.name}
              </text>
              <text className={'tbl-count' + (seated === t.seats ? ' full' : '')} x={t.x} y={t.y + 13}>
                {seated}/{t.seats}
              </text>

              {layout.map(({ pos: p, normal }, i) => {
                const pid = occ[i] ?? null;
                const person = pid ? people.get(pid) : undefined;
                const key = `${t.id}:${i}`;
                const label = seatLabel(p, normal);
                const cls = [
                  'seat',
                  person ? 'taken' : 'free',
                  isSel && selection?.seat === i ? 'sel' : '',
                  drag?.over === key ? 'over' : '',
                  drag && drag.personId === pid ? 'lifted' : '',
                ].join(' ');
                return (
                  <g key={i} data-seat={key} className={cls} onPointerDown={(e) => onSeatDown(e, t.id, i, pid)}>
                    <circle cx={p.x} cy={p.y} r={SEAT_R} style={person ? { fill: menuColorOf(state, person) } : undefined} vectorEffect="non-scaling-stroke" />
                    {person ? (
                      <text className="seat-label" {...label}>
                        {names.get(person.id)}
                      </text>
                    ) : (
                      <text className="seat-txt" x={p.x} y={p.y}>
                        {i + 1}
                      </text>
                    )}
                    <title>{person ? `${person.name} — ${menuNameOf(state, person)}` : `Posto ${i + 1} libero`}</title>
                  </g>
                );
              })}
            </g>
          );
        })}
      </svg>

      <div className="toolbar" onPointerDown={(e) => e.stopPropagation()}>
        <div className="tool-group">
          <span className="tool-label">Tavolo da</span>
          <div className="stepper">
            <button onClick={() => setNewSeats((n) => Math.max(1, n - 1))} aria-label="Meno posti">−</button>
            <input
              type="number"
              name="new-table-seats"
              autoComplete="off"
              aria-label="Posti del nuovo tavolo"
              min={1}
              max={MAX_SEATS}
              value={newSeats}
              onChange={(e) => setNewSeats(Math.min(MAX_SEATS, Math.max(1, Number(e.target.value) || 1)))}
            />
            <button onClick={() => setNewSeats((n) => Math.min(MAX_SEATS, n + 1))} aria-label="Più posti">+</button>
          </div>
          <button className="btn" onClick={() => addTable('round')} title="Aggiungi un tavolo tondo">
            <svg viewBox="0 0 16 16" className="ico" aria-hidden="true"><circle cx="8" cy="8" r="6" /></svg> Tondo
          </button>
          <button className="btn" onClick={() => addTable('rect')} title="Aggiungi un tavolo rettangolare">
            <svg viewBox="0 0 16 16" className="ico" aria-hidden="true"><rect x="1.5" y="4.5" width="13" height="7" rx="1.5" /></svg> Rettangolare
          </button>
        </div>
        <button className="btn ghost" onClick={() => dispatch({ type: 'arrange' })} disabled={!state.tables.length} title="Disponi i tavoli in automatico">
          Riordina
        </button>
      </div>

      <div className="zoombar" onPointerDown={(e) => e.stopPropagation()}>
        <button onClick={() => zoomAt(1 / 1.25, size.w / 2, size.h / 2)} aria-label="Riduci">−</button>
        <span>{Math.round(view.scale * 250)}%</span>
        <button onClick={() => zoomAt(1.25, size.w / 2, size.h / 2)} aria-label="Ingrandisci">+</button>
        <button onClick={fit}>Adatta</button>
      </div>

      <p id="table-keys" hidden>
        Invio per aprirlo, frecce per spostarlo, Maiusc e frecce per spostarlo più velocemente.
      </p>
      <p className="sr-only" role="status">
        {moveStatus}
      </p>

      {/* Sempre presente, altrimenti gli screen reader non annunciano l'avviso quando compare. */}
      <div role="status">
        {state.tables.length > 0 && missing > 0 && <p className="seats-missing">{missing === 1 ? 'Manca 1 posto' : `Mancano ${missing} posti`}</p>}
      </div>

      {!state.tables.length && (
        <div className="floor-empty">
          <p>
            <strong>La sala è vuota</strong>
            <br />
            Aggiungi un tavolo dalla barra in alto.
          </p>
        </div>
      )}
    </main>
  );
}
