import { SEAT_R, type Point } from '../geometry';
import type { Person } from '../types';

/** Testi di una sedia, comuni alla pianta a schermo e a quella stampata. */

/** Oltre, i nomi di due sedie vicine si toccherebbero. */
const MAX_CHARS = 9;
const cut = (text: string, max: number) => (text.length > max ? text.slice(0, max - 1) + '…' : text);

/** Ultima parola del nome, con l'eventuale particella: "Marco De Luca" -> "De Luca". */
const surnameOf = (name: string) => /\s((?:(?:d[aei]|del|della|dal|dalla|l[aeio])\s+)?\S+)$/i.exec(name.trim())?.[1] ?? '';

/**
 * Nome da scrivere accanto alla sedia di ogni persona: solo il primo nome, più l'iniziale
 * del cognome per gli omonimi ("Marco R."), o più lettere se l'iniziale non basta ("Marco Ro.").
 */
export function seatNames(people: Person[]): Map<string, string> {
  const byFirst = new Map<string, { id: string; first: string; surname: string }[]>();
  for (const { id, name } of people) {
    const first = name.trim().split(/\s+/)[0];
    const key = first.toLowerCase();
    byFirst.set(key, [...(byFirst.get(key) ?? []), { id, first, surname: surnameOf(name) }]);
  }
  const out = new Map<string, string>();
  for (const group of byFirst.values()) {
    for (const { id, first, surname } of group) {
      if (group.length === 1 || !surname) {
        out.set(id, cut(first, MAX_CHARS) || '?');
        continue;
      }
      const others = group.filter((o) => o.id !== id && o.surname.toLowerCase() !== surname.toLowerCase());
      let n = 1;
      while (n < surname.length && others.some((o) => o.surname.toLowerCase().startsWith(surname.slice(0, n).toLowerCase()))) n++;
      const suffix = ` ${surname[0].toUpperCase()}${surname.slice(1, n)}${n < surname.length ? '.' : ''}`;
      out.set(id, cut(first, Math.max(5, MAX_CHARS - suffix.length)) + suffix);
    }
  }
  return out;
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
