import { emptyState, reducer, uid } from './store';
import type { Shape, State } from './types';

const NAMES = [
  'Giovanni', 'Fabio', 'Giulia', 'Marco', 'Sara', 'Luca', 'Chiara', 'Andrea', 'Elena', 'Matteo',
  'Francesca', 'Davide', 'Martina', 'Simone', 'Valentina', 'Alessandro', 'Federica', 'Stefano', 'Silvia', 'Paolo',
  'Laura', 'Giorgio', 'Anna', 'Roberto', 'Elisa', 'Nicola', 'Ilaria', 'Tommaso', 'Marta', 'Riccardo',
  'Beatrice', 'Lorenzo',
];
const MENUS = ['Sushi', 'Thai', 'Thai carne', 'Vegetariano'];
const PATTERN = [0, 0, 1, 2, 0, 1, 3, 0, 2, 1, 0, 3, 1, 0, 2];

/** 32 persone, 4 menu, tavoli da 10, 5, 7 e 10: qualcuno ancora da sistemare. */
export function sampleState(): State {
  let s = emptyState();
  for (const name of MENUS) s = reducer(s, { type: 'addMenu', name });
  s = reducer(s, {
    type: 'addPeople',
    people: NAMES.map((name, i) => ({ name, menuName: MENUS[PATTERN[i % PATTERN.length]] })),
  });
  const tables: [Shape, number][] = [['round', 10], ['rect', 5], ['round', 7], ['rect', 10]];
  for (const [shape, seats] of tables) s = reducer(s, { type: 'addTable', id: uid(), shape, seats });
  s = reducer(s, { type: 'arrange' });
  let k = 0;
  for (const t of s.tables) {
    for (let i = 0; i < t.seats && k < 27; i++) {
      s = reducer(s, { type: 'assign', personId: s.people[k++].id, tableId: t.id, seat: i });
    }
  }
  return s;
}
