import type { Shape, Table } from './types';

// Tutte le misure sono in centimetri.
export const SEAT_R = 22;
const SEAT_GAP = 30; // distanza dal bordo del tavolo al centro della sedia
const SEAT_PITCH = 62; // spazio per persona lungo un lato
const RECT_DEPTH = 85;
const WALL_MARGIN = 80;
const TABLE_GAP = 120; // corridoio tra tavoli
const M2_PER_SEAT = 1.8; // superficie di sala per posto, corridoi inclusi
const ROOM_ASPECT = 1.5;
const SNAP = 5;

export interface Point {
  x: number;
  y: number;
}

export interface TableGeometry {
  /** Misure del piano del tavolo, non ruotato. */
  width: number;
  height: number;
  /** Centri delle sedie relativi al centro del tavolo, non ruotati, in senso orario. */
  seats: Point[];
  /** Direzione (versore) verso l'esterno del tavolo per ogni sedia: serve a posizionare il nome. */
  normals: Point[];
}

type TableShapeInfo = Pick<Table, 'shape' | 'seats' | 'rotation'>;

const snap = (v: number) => Math.round(v / SNAP) * SNAP;
const ceil50 = (v: number) => Math.ceil(v / 50) * 50;

export function tableGeometry(shape: Shape, seats: number): TableGeometry {
  const n = Math.max(1, Math.floor(seats));
  if (shape === 'round') {
    const d = Math.max(80, (n * SEAT_PITCH) / Math.PI);
    const r = d / 2 + SEAT_GAP;
    const pts = Array.from({ length: n }, (_, i) => {
      const a = -Math.PI / 2 + (i * 2 * Math.PI) / n;
      return { x: r * Math.cos(a), y: r * Math.sin(a) };
    });
    return { width: d, height: d, seats: pts, normals: pts.map((p) => ({ x: p.x / r, y: p.y / r })) };
  }

  // Rettangolare: posti sui due lati lunghi, uno a capotavola se dispari.
  const head = n > 2 && n % 2 === 1 ? 1 : 0;
  const top = Math.ceil((n - head) / 2);
  const bottom = n - head - top;
  const length = Math.max(top, 1) * SEAT_PITCH + 30;
  const sideY = RECT_DEPTH / 2 + SEAT_GAP - 6;
  const pts: Point[] = [];
  const normals: Point[] = [];
  for (let i = 0; i < top; i++) {
    pts.push({ x: (i - (top - 1) / 2) * SEAT_PITCH, y: -sideY });
    normals.push({ x: 0, y: -1 });
  }
  if (head) {
    pts.push({ x: length / 2 + SEAT_GAP - 6, y: 0 });
    normals.push({ x: 1, y: 0 });
  }
  for (let i = bottom - 1; i >= 0; i--) {
    pts.push({ x: (i - (bottom - 1) / 2) * SEAT_PITCH, y: sideY });
    normals.push({ x: 0, y: 1 });
  }
  return { width: length, height: RECT_DEPTH, seats: pts, normals };
}

export function rotate(p: Point, deg: number): Point {
  const r = (deg * Math.PI) / 180;
  const c = Math.cos(r);
  const s = Math.sin(r);
  return { x: p.x * c - p.y * s, y: p.x * s + p.y * c };
}

/** Centri delle sedie in coordinate della sala. */
export function seatPositions(t: Table): Point[] {
  return seatLayout(t).map((s) => s.pos);
}

/** Sedie in coordinate della sala, con la direzione verso l'esterno (già ruotata). */
export function seatLayout(t: Table): { pos: Point; normal: Point }[] {
  const g = tableGeometry(t.shape, t.seats);
  return g.seats.map((p, i) => {
    const q = rotate(p, t.rotation);
    return { pos: { x: t.x + q.x, y: t.y + q.y }, normal: rotate(g.normals[i], t.rotation) };
  });
}

/** Metà larghezza/altezza dell'ingombro (tavolo + sedie) dopo la rotazione. */
export function tableHalfExtent(t: TableShapeInfo): { hw: number; hh: number } {
  const g = tableGeometry(t.shape, t.seats);
  const pts: Point[] = [];
  if (t.shape === 'round') {
    const r = g.width / 2;
    for (let k = 0; k < 8; k++) pts.push({ x: r * Math.cos((k * Math.PI) / 4), y: r * Math.sin((k * Math.PI) / 4) });
  } else {
    const w = g.width / 2;
    const h = g.height / 2;
    pts.push({ x: -w, y: -h }, { x: w, y: -h }, { x: w, y: h }, { x: -w, y: h });
  }
  for (const s of g.seats) {
    pts.push(
      { x: s.x - SEAT_R, y: s.y - SEAT_R },
      { x: s.x + SEAT_R, y: s.y - SEAT_R },
      { x: s.x + SEAT_R, y: s.y + SEAT_R },
      { x: s.x - SEAT_R, y: s.y + SEAT_R },
    );
  }
  let hw = 0;
  let hh = 0;
  for (const p of pts) {
    const q = rotate(p, t.rotation);
    hw = Math.max(hw, Math.abs(q.x));
    hh = Math.max(hh, Math.abs(q.y));
  }
  return { hw, hh };
}

export interface Room {
  width: number;
  height: number;
}

/** Sala minima per ospitare i posti (o le persone, se sono di più). */
export function baseRoom(totalSeats: number, people: number): Room {
  const capacity = Math.max(totalSeats, people, 12);
  const area = capacity * M2_PER_SEAT * 10_000;
  const width = Math.sqrt(area * ROOM_ASPECT);
  return { width: ceil50(width), height: ceil50(area / width) };
}

/** Sala minima, allargata quanto serve per contenere tutti i tavoli. */
export function roomFor(tables: Table[], people: number): Room {
  const seats = tables.reduce((n, t) => n + t.seats, 0);
  let { width, height } = baseRoom(seats, people);
  for (const t of tables) {
    const e = tableHalfExtent(t);
    width = Math.max(width, t.x + e.hw + WALL_MARGIN);
    height = Math.max(height, t.y + e.hh + WALL_MARGIN);
  }
  return { width: ceil50(width), height: ceil50(height) };
}

/** Tiene il tavolo dentro la sala (lati sinistro e superiore) e lo allinea alla griglia. */
export function clampPosition(t: TableShapeInfo, x: number, y: number): Point {
  const { hw, hh } = tableHalfExtent(t);
  return { x: Math.max(snap(hw + 20), snap(x)), y: Math.max(snap(hh + 20), snap(y)) };
}

/** Dispone i tavoli a file, dal più grande al più piccolo. */
export function arrangeTables(tables: Table[], roomWidth: number): Map<string, Point> {
  const out = new Map<string, Point>();
  const order = [...tables].sort((a, b) => b.seats - a.seats);
  let cx = WALL_MARGIN;
  let cy = WALL_MARGIN;
  let rowH = 0;
  for (const t of order) {
    const { hw, hh } = tableHalfExtent(t);
    if (cx > WALL_MARGIN && cx + 2 * hw > roomWidth - WALL_MARGIN) {
      cx = WALL_MARGIN;
      cy += rowH + TABLE_GAP;
      rowH = 0;
    }
    out.set(t.id, { x: snap(cx + hw), y: snap(cy + hh) });
    cx += 2 * hw + TABLE_GAP;
    rowH = Math.max(rowH, 2 * hh);
  }
  return out;
}

/** Primo punto libero (da sinistra in alto) dove mettere un nuovo tavolo. */
export function findFreeSpot(tables: Table[], t: TableShapeInfo, roomWidth: number): Point {
  const { hw, hh } = tableHalfExtent(t);
  const others = tables.map((o) => ({ o, e: tableHalfExtent(o) }));
  const gap = TABLE_GAP * 0.75;
  const isFree = (x: number, y: number) =>
    others.every(({ o, e }) => Math.abs(x - o.x) >= hw + e.hw + gap || Math.abs(y - o.y) >= hh + e.hh + gap);
  const maxX = Math.max(roomWidth - WALL_MARGIN - hw, WALL_MARGIN + hw);
  for (let y = WALL_MARGIN + hh; y < 50_000; y += 25) {
    for (let x = WALL_MARGIN + hw; x <= maxX; x += 25) {
      if (isFree(x, y)) return { x: snap(x), y: snap(y) };
    }
  }
  return { x: snap(WALL_MARGIN + hw), y: snap(WALL_MARGIN + hh) };
}
