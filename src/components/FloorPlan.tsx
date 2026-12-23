import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { usePersonDrag } from '../drag';
import { roomFor, SEAT_R, seatLayout, tableGeometry } from '../geometry';
import { MAX_SEATS, uid, type Action } from '../store';
import { menuColorOf, menuNameOf } from '../summary';
import type { Selection, Shape, State, Table } from '../types';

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

const MIN_SCALE = 0.05;
const MAX_SCALE = 4;
const clampScale = (s: number) => Math.min(MAX_SCALE, Math.max(MIN_SCALE, s));

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  const letters = parts.length === 1 ? parts[0].slice(0, 2) : parts[0][0] + parts[parts.length - 1][0];
  return letters.toUpperCase();
}

function shortName(name: string): string {
  const first = name.trim().split(/\s+/)[0] ?? '';
  return first.length > 9 ? first.slice(0, 8) + '…' : first;
}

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
  const { drag, startDrag } = usePersonDrag();

  const room = useMemo(() => roomFor(state.tables, state.people.length), [state.tables, state.people.length]);
  const people = useMemo(() => new Map(state.people.map((p) => [p.id, p])), [state.people]);
  const seatCount = state.tables.reduce((n, t) => n + t.seats, 0);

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

  const addTable = (shape: Shape) => {
    const id = uid();
    dispatch({ type: 'addTable', id, shape, seats: newSeats });
    setSelection({ tableId: id });
  };

  const vw = size.w / view.scale || 1;
  const vh = size.h / view.scale || 1;

  return (
    <div className="floor" ref={wrapRef}>
      <svg
        ref={svgRef}
        className="floor-svg"
        viewBox={`${view.x} ${view.y} ${vw} ${vh}`}
        onPointerDown={onBackgroundDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={() => (gesture.current = null)}
      >
        <defs>
          <pattern id="grid" width="50" height="50" patternUnits="userSpaceOnUse">
            <path d="M 50 0 L 0 0 0 50" className="grid-line" vectorEffect="non-scaling-stroke" />
          </pattern>
          <pattern id="grid-major" width="100" height="100" patternUnits="userSpaceOnUse">
            <rect width="100" height="100" fill="url(#grid)" />
            <path d="M 100 0 L 0 0 0 100" className="grid-line major" vectorEffect="non-scaling-stroke" />
          </pattern>
        </defs>

        <rect className="room" x={0} y={0} width={room.width} height={room.height} vectorEffect="non-scaling-stroke" />
        <rect x={0} y={0} width={room.width} height={room.height} fill="url(#grid-major)" pointerEvents="none" />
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
              <g transform={`translate(${t.x} ${t.y}) rotate(${t.rotation})`} className="tbl-body" onPointerDown={(e) => onTableDown(e, t)}>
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
                const ux = normal.x;
                const uy = normal.y;
                const side = Math.abs(ux) > 0.35;
                const lx = p.x + ux * (SEAT_R + 6);
                const ly = p.y + uy * (SEAT_R + 6) + (side ? 0 : uy * 6);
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
                    <text className="seat-txt" x={p.x} y={p.y}>
                      {person ? initials(person.name) : i + 1}
                    </text>
                    {person && (
                      <text className="seat-label" x={lx} y={ly} textAnchor={ux > 0.35 ? 'start' : ux < -0.35 ? 'end' : 'middle'}>
                        {shortName(person.name)}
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
          <span className="tool-label">Nuovo tavolo da</span>
          <div className="stepper">
            <button onClick={() => setNewSeats((n) => Math.max(1, n - 1))} aria-label="Meno posti">−</button>
            <input
              type="number"
              aria-label="Posti del nuovo tavolo"
              min={1}
              max={MAX_SEATS}
              value={newSeats}
              onChange={(e) => setNewSeats(Math.min(MAX_SEATS, Math.max(1, Number(e.target.value) || 1)))}
            />
            <button onClick={() => setNewSeats((n) => Math.min(MAX_SEATS, n + 1))} aria-label="Più posti">+</button>
          </div>
          <button className="btn primary" onClick={() => addTable('round')}>
            <svg viewBox="0 0 16 16" className="ico"><circle cx="8" cy="8" r="6" /></svg> Tondo
          </button>
          <button className="btn primary" onClick={() => addTable('rect')}>
            <svg viewBox="0 0 16 16" className="ico"><rect x="1.5" y="4.5" width="13" height="7" rx="1.5" /></svg> Rettangolare
          </button>
        </div>
        <button className="btn" onClick={() => dispatch({ type: 'arrange' })} disabled={!state.tables.length}>
          Disponi in automatico
        </button>
      </div>

      <div className="zoombar" onPointerDown={(e) => e.stopPropagation()}>
        <button onClick={() => zoomAt(1 / 1.25, size.w / 2, size.h / 2)} aria-label="Riduci">−</button>
        <span>{Math.round(view.scale * 250)}%</span>
        <button onClick={() => zoomAt(1.25, size.w / 2, size.h / 2)} aria-label="Ingrandisci">+</button>
        <button onClick={fit}>Adatta</button>
      </div>

      <div className="roominfo">
        {state.tables.length} tavoli · {seatCount} posti · {state.people.length} persone
        {state.people.length > seatCount && <strong className="warn"> · mancano {state.people.length - seatCount} posti</strong>}
      </div>

      {!state.tables.length && (
        <div className="floor-empty">
          <p>
            <strong>La sala è vuota.</strong>
            <br />
            Scegli quanti posti e aggiungi un tavolo dalla barra in alto.
            <br />
            Poi trascina le persone dalla lista sulle sedie.
          </p>
        </div>
      )}
    </div>
  );
}
