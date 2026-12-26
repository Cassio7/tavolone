import type { Person, SeatRef, State } from './types';

export const NO_MENU_COLOR = '#6b7079';
export const NO_MENU_LABEL = 'senza menu';

export interface VariantCount {
  name: string;
  count: number;
}

export interface MenuCount {
  menuId: string | null;
  name: string;
  color: string;
  count: number;
  /** Varianti non vuote dentro questo menu, dalla più frequente. */
  variants: VariantCount[];
}

/** Quanti di ogni menu tra le persone date, nell'ordine dei menu. */
export function countMenus(state: State, personIds: Iterable<string | null>): MenuCount[] {
  const people = new Map(state.people.map((p) => [p.id, p]));
  const menuIds = new Set(state.menus.map((m) => m.id));
  const counts = new Map<string | null, { count: number; variants: Map<string, VariantCount> }>();
  for (const id of personIds) {
    if (!id) continue;
    const p = people.get(id);
    if (!p) continue;
    const key = p.menuId && menuIds.has(p.menuId) ? p.menuId : null;
    let c = counts.get(key);
    if (!c) counts.set(key, (c = { count: 0, variants: new Map() }));
    c.count++;
    const variant = p.variant.trim();
    if (variant) {
      const vk = variant.toLowerCase();
      const v = c.variants.get(vk) ?? { name: variant, count: 0 };
      v.count++;
      c.variants.set(vk, v);
    }
  }
  const build = (menuId: string | null, name: string, color: string): MenuCount => {
    const c = counts.get(menuId)!;
    return { menuId, name, color, count: c.count, variants: [...c.variants.values()].sort((a, b) => b.count - a.count) };
  };
  const out = state.menus.filter((m) => counts.has(m.id)).map((m) => build(m.id, m.name, m.color));
  if (counts.has(null)) out.push(build(null, NO_MENU_LABEL, NO_MENU_COLOR));
  return out;
}

export function tableMenuCounts(state: State, tableId: string): MenuCount[] {
  return countMenus(state, state.seating[tableId] ?? []);
}

export function formatCounts(counts: MenuCount[]): string {
  if (!counts.length) return '—';
  return counts
    .map((c) => `${c.count} ${c.name}` + (c.variants.length ? ` (${formatVariants(c.variants)})` : ''))
    .join(', ');
}

export function formatVariants(variants: VariantCount[]): string {
  return variants.map((v) => `${v.count} ${v.name}`).join(', ');
}

/** personId -> sedia occupata. */
export function seatMap(state: State): Map<string, SeatRef> {
  const out = new Map<string, SeatRef>();
  for (const [tableId, seats] of Object.entries(state.seating)) {
    seats.forEach((pid, seat) => {
      if (pid) out.set(pid, { tableId, seat });
    });
  }
  return out;
}

export function unseatedPeople(state: State): Person[] {
  const seated = seatMap(state);
  return state.people.filter((p) => !seated.has(p.id));
}

export function menuNameOf(state: State, p: Person): string {
  const menu = state.menus.find((m) => m.id === p.menuId)?.name ?? NO_MENU_LABEL;
  return p.variant.trim() ? `${menu}, ${p.variant.trim()}` : menu;
}

/** Varianti già usate, per suggerirle mentre si scrive. */
export function knownVariants(state: State): string[] {
  const seen = new Map<string, string>();
  for (const p of state.people) {
    const v = p.variant.trim();
    if (v && !seen.has(v.toLowerCase())) seen.set(v.toLowerCase(), v);
  }
  return [...seen.values()].sort((a, b) => a.localeCompare(b, 'it'));
}

export function menuColorOf(state: State, p: Person | undefined): string {
  if (!p?.menuId) return NO_MENU_COLOR;
  return state.menus.find((m) => m.id === p.menuId)?.color ?? NO_MENU_COLOR;
}

/** Riepilogo testuale da incollare in chat o mandare al ristorante. */
export function summaryText(state: State): string {
  const people = new Map(state.people.map((p) => [p.id, p]));
  const lines: string[] = [];
  for (const t of state.tables) {
    const ids = (state.seating[t.id] ?? []).filter((id): id is string => !!id);
    lines.push(`${t.name} (${ids.length}/${t.seats} posti): ${formatCounts(tableMenuCounts(state, t.id))}`);
    const names = ids.map((id) => people.get(id)).filter((p): p is Person => !!p);
    if (names.length) lines.push(`  ${names.map((p) => `${p.name} (${menuNameOf(state, p)})`).join(', ')}`);
  }
  lines.push('', `Totale (${state.people.length} persone): ${formatCounts(countMenus(state, state.people.map((p) => p.id)))}`);
  const un = unseatedPeople(state);
  if (un.length) lines.push(`Da sistemare: ${un.map((p) => p.name).join(', ')}`);
  return lines.join('\n');
}

const csvCell = (v: string | number) => {
  const s = String(v);
  return /[";\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/**
 * Una riga per persona, raggruppate per tavolo in ordine di posto; in fondo chi è da sistemare.
 * Separatore ";" perché è quello che Excel si aspetta con le impostazioni italiane.
 */
export function seatingCsv(state: State): string {
  const people = new Map(state.people.map((p) => [p.id, p]));
  const rows: (string | number)[][] = [['Tavolo', 'Posto', 'Nome', 'Menu', 'Variante']];
  const add = (table: string, seat: number | '', p: Person) =>
    rows.push([table, seat, p.name, state.menus.find((m) => m.id === p.menuId)?.name ?? '', p.variant.trim()]);
  for (const t of state.tables) {
    (state.seating[t.id] ?? []).forEach((id, i) => {
      const p = id ? people.get(id) : undefined;
      if (p) add(t.name, i + 1, p);
    });
  }
  for (const p of unseatedPeople(state)) add('Da sistemare', '', p);
  return rows.map((r) => r.map(csvCell).join(';') + '\r\n').join('');
}

/** Bianco se si legge bene sul colore dato (almeno 4,5:1), altrimenti nero. */
export function textOn(color: string): '#ffffff' | '#000000' {
  const hex = /^#([0-9a-f]{6})$/i.exec(color)?.[1];
  if (!hex) return '#ffffff';
  const [r, g, b] = [0, 2, 4].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return 1.05 / (luminance + 0.05) >= 4.5 ? '#ffffff' : '#000000';
}
