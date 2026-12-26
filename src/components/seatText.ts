import { SEAT_R, type Point } from '../geometry';

/** Testi di una sedia, comuni alla pianta a schermo e a quella stampata. */

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  const letters = parts.length === 1 ? parts[0].slice(0, 2) : parts[0][0] + parts[parts.length - 1][0];
  return letters.toUpperCase();
}

export function shortName(name: string): string {
  const first = name.trim().split(/\s+/)[0] ?? '';
  return first.length > 9 ? first.slice(0, 8) + '…' : first;
}

/** Dove scrivere il nome: fuori dalla sedia, dalla parte opposta al tavolo. */
export function seatLabel(pos: Point, normal: Point) {
  const side = Math.abs(normal.x) > 0.35;
  return {
    x: pos.x + normal.x * (SEAT_R + 6),
    y: pos.y + normal.y * (SEAT_R + 6) + (side ? 0 : normal.y * 6),
    textAnchor: normal.x > 0.35 ? ('start' as const) : normal.x < -0.35 ? ('end' as const) : ('middle' as const),
  };
}
