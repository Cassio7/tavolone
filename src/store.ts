import { arrangeTables, baseRoom, clampPosition, findFreeSpot } from './geometry';
import { seatMap } from './summary';
import type { Menu, Person, Shape, State, Table } from './types';

export const MAX_SEATS = 40;
/** Colori dei nuovi menu: il testo bianco sopra si legge bene (almeno 4,5:1). */
export const PALETTE = ['#c23b4e', '#24789b', '#2f7d4b', '#8e44ad', '#b85c00', '#00796b', '#96606b', '#5060b8', '#80604f', '#857000'];

export const uid = () => crypto.randomUUID();
export const emptyState = (): State => ({ menus: [], people: [], tables: [], seating: {} });

export interface NewPerson {
  name: string;
  menuId?: string | null;
  menuName?: string;
}

/**
 * Legge un elenco incollato: una persona per riga, colonne separate da tab
 * (copiato da un foglio di calcolo), punto e virgola, virgola o almeno due spazi
 * (tab trasformati in spazi da qualche app). Colonne: nome e menu; un'eventuale terza
 * colonna completa il nome del menu ("Thai", "Carne" -> "Thai Carne").
 */
export function parsePeopleList(text: string): NewPerson[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.split(line.includes('\t') ? '\t' : /[;,]/.test(line) ? /[;,]/ : /\s{2,}/).map((x) => x.trim()))
    .filter(([name]) => name)
    .map(([name, ...menu]) => ({ name, menuName: menu.filter(Boolean).join(' ') || undefined }));
}

export type Action =
  | { type: 'addMenu'; name: string; id?: string }
  | { type: 'updateMenu'; id: string; patch: Partial<Omit<Menu, 'id'>> }
  | { type: 'removeMenu'; id: string }
  | { type: 'addPeople'; people: NewPerson[] }
  | { type: 'updatePerson'; id: string; patch: Partial<Omit<Person, 'id'>> }
  | { type: 'removePerson'; id: string }
  | { type: 'addTable'; id: string; shape: Shape; seats: number }
  | { type: 'updateTable'; id: string; patch: Partial<Pick<Table, 'name' | 'shape' | 'seats' | 'rotation'>> }
  | { type: 'moveTable'; id: string; x: number; y: number }
  | { type: 'removeTable'; id: string }
  | { type: 'assign'; personId: string; tableId: string; seat: number }
  | { type: 'unassign'; personId: string }
  | { type: 'clearSeat'; tableId: string; seat: number }
  | { type: 'clearTable'; tableId: string }
  | { type: 'fillTable'; tableId: string }
  | { type: 'arrange' }
  | { type: 'load'; state: State };

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
export const findMenu = (menus: Menu[], name: string) => menus.find((m) => sameName(m.name, name));
const clampSeats = (n: number) => Math.min(MAX_SEATS, Math.max(1, Math.round(n) || 1));

/** Numero di posti scritto a mano; se il testo non è un numero resta quello attuale. */
export function parseSeats(text: string, current: number): number {
  const n = Number(text);
  return text.trim() && Number.isFinite(n) ? clampSeats(n) : current;
}

const totalSeats = (tables: Table[]) => tables.reduce((n, t) => n + t.seats, 0);

function nextColor(menus: Menu[]): string {
  const used = new Set(menus.map((m) => m.color.toLowerCase()));
  return PALETTE.find((c) => !used.has(c)) ?? PALETTE[menus.length % PALETTE.length];
}

function nextTableName(tables: Table[]): string {
  let max = 0;
  for (const t of tables) {
    const m = /^Tavolo (\d+)$/.exec(t.name.trim());
    if (m) max = Math.max(max, Number(m[1]));
  }
  return `Tavolo ${Math.max(max, tables.length) + 1}`;
}

/** Cambia il numero di sedie; chi resterebbe in piedi passa su una sedia libera, se c'è. */
function resizeSeats(seats: (string | null)[], n: number): (string | null)[] {
  if (n >= seats.length) return [...seats, ...Array<null>(n - seats.length).fill(null)];
  const kept = seats.slice(0, n);
  const overflow = seats.slice(n).filter((id): id is string => !!id);
  for (let i = 0; i < n && overflow.length; i++) if (kept[i] === null) kept[i] = overflow.shift()!;
  return kept;
}

export function reducer(s: State, a: Action): State {
  switch (a.type) {
    case 'addMenu': {
      const name = a.name.trim();
      if (!name || findMenu(s.menus, name)) return s;
      return { ...s, menus: [...s.menus, { id: a.id ?? uid(), name, color: nextColor(s.menus) }] };
    }
    case 'updateMenu':
      return { ...s, menus: s.menus.map((m) => (m.id === a.id ? { ...m, ...a.patch } : m)) };
    case 'removeMenu':
      return {
        ...s,
        menus: s.menus.filter((m) => m.id !== a.id),
        people: s.people.map((p) => (p.menuId === a.id ? { ...p, menuId: null } : p)),
      };

    case 'addPeople': {
      let menus = s.menus;
      const people = [...s.people];
      for (const p of a.people) {
        const name = p.name.trim();
        if (!name) continue;
        let menuId = p.menuId ?? null;
        const menuName = p.menuName?.trim();
        if (menuName) {
          let m = findMenu(menus, menuName);
          if (!m) {
            m = { id: uid(), name: menuName, color: nextColor(menus) };
            menus = [...menus, m];
          }
          menuId = m.id;
        }
        people.push({ id: uid(), name, menuId });
      }
      return people.length === s.people.length ? s : { ...s, menus, people };
    }
    case 'updatePerson':
      return { ...s, people: s.people.map((p) => (p.id === a.id ? { ...p, ...a.patch } : p)) };
    case 'removePerson': {
      const seating: State['seating'] = {};
      for (const [tid, seats] of Object.entries(s.seating)) seating[tid] = seats.map((id) => (id === a.id ? null : id));
      return { ...s, people: s.people.filter((p) => p.id !== a.id), seating };
    }

    case 'addTable': {
      const seats = clampSeats(a.seats);
      const shape = { shape: a.shape, seats, rotation: 0 };
      const room = baseRoom(totalSeats(s.tables) + seats, s.people.length);
      const pos = findFreeSpot(s.tables, shape, room.width);
      const table: Table = { id: a.id, name: nextTableName(s.tables), ...shape, ...pos };
      return { ...s, tables: [...s.tables, table], seating: { ...s.seating, [a.id]: Array<null>(seats).fill(null) } };
    }
    case 'updateTable': {
      const t = s.tables.find((x) => x.id === a.id);
      if (!t) return s;
      const next: Table = { ...t, ...a.patch };
      next.seats = clampSeats(next.seats);
      next.rotation = ((next.rotation % 360) + 360) % 360;
      Object.assign(next, clampPosition(next, next.x, next.y));
      const seating =
        next.seats === t.seats ? s.seating : { ...s.seating, [t.id]: resizeSeats(s.seating[t.id] ?? [], next.seats) };
      return { ...s, tables: s.tables.map((x) => (x.id === t.id ? next : x)), seating };
    }
    case 'moveTable': {
      const t = s.tables.find((x) => x.id === a.id);
      if (!t) return s;
      const p = clampPosition(t, a.x, a.y);
      if (p.x === t.x && p.y === t.y) return s;
      return { ...s, tables: s.tables.map((x) => (x.id === t.id ? { ...x, ...p } : x)) };
    }
    case 'removeTable': {
      const seating = { ...s.seating };
      delete seating[a.id];
      return { ...s, tables: s.tables.filter((t) => t.id !== a.id), seating };
    }

    case 'assign': {
      const target = s.seating[a.tableId];
      if (!target || a.seat < 0 || a.seat >= target.length) return s;
      if (!s.people.some((p) => p.id === a.personId)) return s;
      const occupant = target[a.seat];
      if (occupant === a.personId) return s;
      const from = seatMap(s).get(a.personId);
      const seating = { ...s.seating, [a.tableId]: [...target] };
      // Se la sedia è occupata, chi c'era prende il posto lasciato libero (scambio).
      if (from) {
        seating[from.tableId] = from.tableId === a.tableId ? seating[a.tableId] : [...seating[from.tableId]];
        seating[from.tableId][from.seat] = occupant ?? null;
      }
      seating[a.tableId][a.seat] = a.personId;
      return { ...s, seating };
    }
    case 'unassign': {
      const from = seatMap(s).get(a.personId);
      if (!from) return s;
      const seats = [...s.seating[from.tableId]];
      seats[from.seat] = null;
      return { ...s, seating: { ...s.seating, [from.tableId]: seats } };
    }
    case 'clearSeat': {
      const seats = s.seating[a.tableId];
      if (!seats?.[a.seat]) return s;
      const next = [...seats];
      next[a.seat] = null;
      return { ...s, seating: { ...s.seating, [a.tableId]: next } };
    }
    case 'clearTable': {
      const seats = s.seating[a.tableId];
      if (!seats?.some(Boolean)) return s;
      return { ...s, seating: { ...s.seating, [a.tableId]: seats.map(() => null) } };
    }
    case 'fillTable': {
      const seats = s.seating[a.tableId];
      if (!seats) return s;
      const seated = seatMap(s);
      const waiting = s.people.filter((p) => !seated.has(p.id)).map((p) => p.id);
      if (!waiting.length || !seats.includes(null)) return s;
      return { ...s, seating: { ...s.seating, [a.tableId]: seats.map((id) => id ?? waiting.shift() ?? null) } };
    }

    case 'arrange': {
      const room = baseRoom(totalSeats(s.tables), s.people.length);
      const pos = arrangeTables(s.tables, room.width);
      return { ...s, tables: s.tables.map((t) => ({ ...t, ...pos.get(t.id) })) };
    }
    case 'load':
      return normalize(a.state);
  }
}

// ---------- Annulla / ripeti ----------

export interface History {
  past: State[];
  present: State;
  future: State[];
  /** Azioni consecutive con la stessa chiave (trascinare un tavolo, scrivere un nome) diventano un solo passo. */
  lastKey: string | null;
}

export type HistoryAction = Action | { type: 'undo' } | { type: 'redo' };

export const initHistory = (present: State): History => ({ past: [], present, future: [], lastKey: null });

function coalesceKey(a: Action): string | null {
  switch (a.type) {
    case 'moveTable':
      return `move:${a.id}`;
    case 'updatePerson':
      return 'name' in a.patch ? `person-name:${a.id}` : null;
    case 'updateTable':
      return 'name' in a.patch ? `table-name:${a.id}` : null;
    case 'updateMenu':
      return `menu:${a.id}:${Object.keys(a.patch).join(',')}`;
    default:
      return null;
  }
}

export function historyReducer(h: History, a: HistoryAction): History {
  if (a.type === 'undo') {
    if (!h.past.length) return h;
    return { past: h.past.slice(0, -1), present: h.past[h.past.length - 1], future: [h.present, ...h.future], lastKey: null };
  }
  if (a.type === 'redo') {
    if (!h.future.length) return h;
    return { past: [...h.past, h.present], present: h.future[0], future: h.future.slice(1), lastKey: null };
  }
  const next = reducer(h.present, a);
  if (next === h.present) return h;
  const key = coalesceKey(a);
  if (key && key === h.lastKey) return { ...h, present: next, future: [], lastKey: key };
  return { past: [...h.past.slice(-99), h.present], present: next, future: [], lastKey: key };
}

// ---------- Caricamento / validazione ----------

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const str = (v: unknown, d = '') => (typeof v === 'string' ? v : d);
const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d);

/** Rende coerente uno stato letto da file o da localStorage. */
export function normalize(raw: unknown): State {
  const r = isObj(raw) ? raw : {};
  const menus: Menu[] = arr(r.menus)
    .filter(isObj)
    .map((m, i) => ({ id: str(m.id) || uid(), name: str(m.name, 'Menu'), color: str(m.color) || PALETTE[i % PALETTE.length] }));
  const byId = new Map(menus.map((m) => [m.id, m]));
  const people: Person[] = arr(r.people)
    .filter(isObj)
    .map((p) => {
      let menu = byId.get(str(p.menuId));
      // Salvataggi vecchi: la variante ("Carne") diventa un menu a sé ("Thai Carne").
      const variant = str(p.variant).trim();
      if (variant) {
        const name = menu ? `${menu.name} ${variant}` : variant;
        menu = findMenu(menus, name);
        if (!menu) menus.push((menu = { id: uid(), name, color: nextColor(menus) }));
      }
      return { id: str(p.id) || uid(), name: str(p.name, '?'), menuId: menu?.id ?? null };
    });
  const personIds = new Set(people.map((p) => p.id));
  const tables: Table[] = arr(r.tables)
    .filter(isObj)
    .map((t, i) => ({
      id: str(t.id) || uid(),
      name: str(t.name, `Tavolo ${i + 1}`),
      shape: t.shape === 'rect' ? 'rect' : 'round',
      seats: clampSeats(num(t.seats, 8)),
      x: num(t.x, 300),
      y: num(t.y, 300),
      rotation: num(t.rotation, 0),
    }));
  const rawSeating = isObj(r.seating) ? r.seating : {};
  const seen = new Set<string>();
  const seating: State['seating'] = {};
  for (const t of tables) {
    const src = arr(rawSeating[t.id]);
    seating[t.id] = Array.from({ length: t.seats }, (_, i) => {
      const id = src[i];
      if (typeof id === 'string' && personIds.has(id) && !seen.has(id)) {
        seen.add(id);
        return id;
      }
      return null;
    });
  }
  return { menus, people, tables, seating };
}

/** Legge un file esportato; lancia un errore se non è un salvataggio di Tavolone. */
export function parseExport(text: string): State {
  const raw: unknown = JSON.parse(text);
  if (!isObj(raw) || ![raw.menus, raw.people, raw.tables].every(Array.isArray) || !isObj(raw.seating)) {
    throw new Error('Non è un salvataggio di Tavolone');
  }
  return normalize(raw);
}

const STORAGE_KEY = 'tavolone:v1';

export function loadState(): State {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? normalize(JSON.parse(raw)) : emptyState();
  } catch {
    return emptyState();
  }
}

export function saveState(s: State) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
  } catch {
    // spazio pieno o storage bloccato: pazienza, si può sempre esportare
  }
}
