import { describe, expect, it } from 'vitest';
import { seatNames } from './components/seatText';
import { roomFor, seatPositions, tableGeometry } from './geometry';
import { MAX_SEATS, PALETTE, emptyState, historyReducer, initHistory, normalize, parseExport, parsePeopleList, parseSeats, reducer, uid } from './store';
import { formatCounts, NO_MENU_COLOR, seatingCsv, tableMenuCounts, textOn } from './summary';
import type { State } from './types';

function setup(): { s: State; t1: string; t2: string; ids: Record<string, string> } {
  let s = emptyState();
  s = reducer(s, {
    type: 'addPeople',
    people: [
      { name: 'Io', menuName: 'Sushi' },
      { name: 'Fabio', menuName: 'sushi' },
      { name: 'Giulia', menuName: 'Thai' },
      { name: 'Marco', menuName: 'Sushi' },
      { name: 'Sara', menuName: 'Thai' },
      { name: 'Luca' },
    ],
  });
  const t1 = uid();
  const t2 = uid();
  s = reducer(s, { type: 'addTable', id: t1, shape: 'round', seats: 5 });
  s = reducer(s, { type: 'addTable', id: t2, shape: 'rect', seats: 4 });
  const ids = Object.fromEntries(s.people.map((p) => [p.name, p.id]));
  return { s, t1, t2, ids };
}

describe('menu per tavolo', () => {
  it('conta i menu delle persone sedute (3 sushi, 2 thai)', () => {
    let { s, t1, ids } = setup();
    expect(s.menus.map((m) => m.name)).toEqual(['Sushi', 'Thai']);
    ['Io', 'Fabio', 'Giulia', 'Marco', 'Sara'].forEach((n, i) => {
      s = reducer(s, { type: 'assign', personId: ids[n], tableId: t1, seat: i });
    });
    expect(formatCounts(tableMenuCounts(s, t1))).toBe('3 Sushi, 2 Thai');
  });

  it('conta chi non ha menu', () => {
    let { s, t2, ids } = setup();
    s = reducer(s, { type: 'assign', personId: ids.Luca, tableId: t2, seat: 0 });
    expect(formatCounts(tableMenuCounts(s, t2))).toBe('1 senza menu');
  });
});

describe('sedie', () => {
  it('spostare una persona su una sedia occupata scambia i posti', () => {
    let { s, t1, t2, ids } = setup();
    s = reducer(s, { type: 'assign', personId: ids.Io, tableId: t1, seat: 0 });
    s = reducer(s, { type: 'assign', personId: ids.Fabio, tableId: t2, seat: 2 });
    s = reducer(s, { type: 'assign', personId: ids.Io, tableId: t2, seat: 2 });
    expect(s.seating[t2][2]).toBe(ids.Io);
    expect(s.seating[t1][0]).toBe(ids.Fabio);
  });

  it('una persona libera su sedia occupata manda via chi c’era', () => {
    let { s, t1, ids } = setup();
    s = reducer(s, { type: 'assign', personId: ids.Io, tableId: t1, seat: 0 });
    s = reducer(s, { type: 'assign', personId: ids.Luca, tableId: t1, seat: 0 });
    expect(s.seating[t1]).toEqual([ids.Luca, null, null, null, null]);
  });

  it('togliere posti ricompatta le persone sulle sedie libere', () => {
    let { s, t1, ids } = setup();
    s = reducer(s, { type: 'assign', personId: ids.Io, tableId: t1, seat: 4 });
    s = reducer(s, { type: 'assign', personId: ids.Fabio, tableId: t1, seat: 3 });
    s = reducer(s, { type: 'updateTable', id: t1, patch: { seats: 2 } });
    expect(s.seating[t1]).toEqual([ids.Fabio, ids.Io]);
  });

  it('legge i posti scritti a mano e ignora un campo vuoto o non valido', () => {
    expect(parseSeats('12', 10)).toBe(12);
    expect(parseSeats('', 10)).toBe(10);
    expect(parseSeats('abc', 10)).toBe(10);
    expect(parseSeats('0', 10)).toBe(1);
    expect(parseSeats('999', 10)).toBe(MAX_SEATS);
  });

  it('riempie un tavolo con chi è da sistemare', () => {
    let { s, t2 } = setup();
    s = reducer(s, { type: 'fillTable', tableId: t2 });
    expect(s.seating[t2].every(Boolean)).toBe(true);
  });

  it('eliminare una persona libera la sua sedia', () => {
    let { s, t1, ids } = setup();
    s = reducer(s, { type: 'assign', personId: ids.Io, tableId: t1, seat: 1 });
    s = reducer(s, { type: 'removePerson', id: ids.Io });
    expect(s.seating[t1][1]).toBeNull();
  });
});

describe('geometria e sala', () => {
  it('genera una sedia per posto', () => {
    for (const n of [1, 2, 5, 7, 10]) {
      expect(tableGeometry('round', n).seats).toHaveLength(n);
      expect(tableGeometry('rect', n).seats).toHaveLength(n);
    }
  });

  it('la sala cresce con le persone', () => {
    const small = roomFor([], 30);
    const big = roomFor([], 100);
    expect(big.width * big.height).toBeGreaterThan(small.width * small.height * 3);
    expect((big.width * big.height) / 10_000).toBeGreaterThanOrEqual(100 * 1.8);
  });

  it('i tavoli nuovi non si sovrappongono e stanno in sala', () => {
    let s = emptyState();
    for (let i = 0; i < 8; i++) s = reducer(s, { type: 'addTable', id: uid(), shape: i % 2 ? 'rect' : 'round', seats: 10 });
    const room = roomFor(s.tables, 0);
    const seats = s.tables.flatMap((t) => seatPositions(t));
    for (const p of seats) {
      expect(p.x).toBeGreaterThan(0);
      expect(p.y).toBeGreaterThan(0);
      expect(p.x).toBeLessThan(room.width);
      expect(p.y).toBeLessThan(room.height);
    }
    for (let i = 0; i < seats.length; i++)
      for (let j = i + 1; j < seats.length; j++) expect(Math.hypot(seats[i].x - seats[j].x, seats[i].y - seats[j].y)).toBeGreaterThan(40);
  });
});

describe('storia e caricamento', () => {
  it('annulla un trascinamento di tavolo in un solo passo', () => {
    const { s, t1 } = setup();
    let h = initHistory(s);
    const start = s.tables.find((t) => t.id === t1)!;
    for (let i = 1; i <= 5; i++) h = historyReducer(h, { type: 'moveTable', id: t1, x: start.x + i * 50, y: start.y + 300 });
    h = historyReducer(h, { type: 'undo' });
    expect(h.present.tables.find((t) => t.id === t1)).toEqual(start);
  });

  it('normalize ripara dati incoerenti', () => {
    const s = normalize({
      people: [{ id: 'a', name: 'A', menuId: 'non-esiste' }],
      tables: [{ id: 't', name: 'T', shape: 'rect', seats: 3, x: 100, y: 100 }],
      seating: { t: ['a', 'a', 'fantasma', 'extra'] },
    });
    expect(s.people[0].menuId).toBeNull();
    expect(s.seating.t).toEqual(['a', null, null]);
  });
});

describe('importazione file', () => {
  it('rilegge un file esportato', () => {
    const { s } = setup();
    expect(parseExport(JSON.stringify(s, null, 2))).toEqual(s);
    expect(parseExport(JSON.stringify(emptyState()))).toEqual(emptyState());
  });

  it('rifiuta i file che non sono un salvataggio', () => {
    for (const text of ['non json', '[]', 'null', '{}', '{"name":"x","version":"1"}', '{"people":[],"tables":[]}']) {
      expect(() => parseExport(text)).toThrow();
    }
  });
});

describe('import elenco e varianti', () => {
  const pasted = ['Anna\tThai\tCarne', 'Bruno\tSushi\tNormale', 'Carla Rossi\tThai\tNormale', 'Dario\tThai\tcarne', 'Ezio\tSushi\tVegano', ''].join('\n');

  it('legge nome, menu e variante da righe separate da tab', () => {
    expect(parsePeopleList(pasted)[2]).toEqual({ name: 'Carla Rossi', menuName: 'Thai Normale' });
    expect(parsePeopleList('Giulia Rossi    Thai   Carne')).toEqual([{ name: 'Giulia Rossi', menuName: 'Thai Carne' }]);
    expect(parsePeopleList('Fabio, Sushi\nMarco')).toEqual([
      { name: 'Fabio', menuName: 'Sushi' },
      { name: 'Marco', menuName: undefined },
    ]);
  });

  it('fa di ogni variante un menu a sé', () => {
    let s = reducer(emptyState(), { type: 'addPeople', people: parsePeopleList(pasted) });
    const t = uid();
    s = reducer(s, { type: 'addTable', id: t, shape: 'round', seats: 5 });
    s = reducer(s, { type: 'fillTable', tableId: t });
    expect(formatCounts(tableMenuCounts(s, t))).toBe('2 Thai Carne, 1 Sushi Normale, 1 Thai Normale, 1 Sushi Vegano');
  });

  it('converte le varianti dei salvataggi vecchi in menu', () => {
    const s = normalize({
      menus: [{ id: 'th', name: 'Thai', color: PALETTE[0] }],
      people: [
        { id: 'a', name: 'A', menuId: 'th', variant: 'Carne' },
        { id: 'b', name: 'B', menuId: 'th', variant: ' carne ' },
        { id: 'c', name: 'C', menuId: 'th', variant: '' },
        { id: 'd', name: 'D', menuId: null, variant: 'Vegano' },
      ],
    });
    expect(s.menus.map((m) => m.name)).toEqual(['Thai', 'Thai Carne', 'Vegano']);
    expect(new Set(s.menus.map((m) => m.color)).size).toBe(3);
    const [thai, carne, vegano] = s.menus.map((m) => m.id);
    expect(s.people.map((p) => p.menuId)).toEqual([carne, carne, thai, vegano]);
    expect(normalize(s)).toEqual(s);
  });
});

describe('esportazione CSV', () => {
  it('elenca le persone tavolo per tavolo, in ordine di posto, poi chi è da sistemare', () => {
    let { s, t1, t2, ids } = setup();
    s = reducer(s, { type: 'removePerson', id: ids.Marco });
    s = reducer(s, { type: 'removePerson', id: ids.Sara });
    s = reducer(s, { type: 'assign', personId: ids.Io, tableId: t2, seat: 0 });
    s = reducer(s, { type: 'assign', personId: ids.Fabio, tableId: t1, seat: 3 });
    s = reducer(s, { type: 'assign', personId: ids.Giulia, tableId: t1, seat: 1 });
    expect(seatingCsv(s).split('\r\n')).toEqual([
      'Tavolo;Posto;Nome;Menu',
      'Tavolo 1;2;Giulia;Thai',
      'Tavolo 1;4;Fabio;Sushi',
      'Tavolo 2;1;Io;Sushi',
      'Da sistemare;;Luca;',
      '',
    ]);
  });

  it('protegge punto e virgola e virgolette', () => {
    const s = reducer(emptyState(), { type: 'addPeople', people: [{ name: 'Anna "Nina"; Rossi' }] });
    expect(seatingCsv(s)).toContain('Da sistemare;;"Anna ""Nina""; Rossi";');
  });
});

describe('textOn', () => {
  it('usa il bianco su tutti i colori predefiniti', () => {
    for (const c of [...PALETTE, NO_MENU_COLOR]) expect(textOn(c)).toBe('#ffffff');
  });
  it('passa al nero sui colori chiari scelti a mano o salvati in passato', () => {
    expect(textOn('#ffff00')).toBe('#000000');
    expect(textOn('#c0a000')).toBe('#000000');
  });
  it('resta sul bianco se il colore non è leggibile', () => {
    expect(textOn('boh')).toBe('#ffffff');
  });
});

describe('seatNames', () => {
  const names = (...list: string[]) => [...seatNames(list.map((name, i) => ({ id: String(i), name, menuId: null }))).values()];

  it('scrive solo il primo nome se è unico', () => {
    expect(names('Marco Rossi', 'Anna', 'Massimiliano Verdi')).toEqual(['Marco', 'Anna', 'Massimil…']);
  });
  it("aggiunge l'iniziale del cognome agli omonimi", () => {
    expect(names('Marco Rossi', 'marco bianchi', 'Marco De Luca').sort()).toEqual(['Marco D.', 'Marco R.', 'marco B.']);
  });
  it("accorcia il nome per far posto all'iniziale", () => {
    expect(names('Alessandro Neri', 'Alessandro Verdi')).toEqual(['Aless… N.', 'Aless… V.']);
  });
  it("usa più lettere se l'iniziale è la stessa", () => {
    expect(names('Marco Rossi', 'Marco Riva', 'Marco Bo')).toEqual(['Marco Ro.', 'Marco Ri.', 'Marco B.']);
    expect(names('Marco Ross', 'Marco Rossi')).toEqual(['Marco Ross', 'Marco Rossi']);
  });
  it('regge omonimi completi, senza cognome e nomi vuoti', () => {
    expect(names('Marco Rossi', 'Marco Rossi', 'Marco')).toEqual(['Marco R.', 'Marco R.', 'Marco']);
    expect(names('', '  ')).toEqual(['?', '?']);
  });
});
