import { describe, expect, it } from 'vitest';
import { emptyState, reducer } from './store';
import { currentEvent, exportEvent, importEvent, parseWorkspace, serializeWorkspace, workspaceReducer, type Workspace } from './workspace';

const anna = reducer(emptyState(), { type: 'addPeople', people: [{ name: 'Anna', menuName: 'Thai' }] });
const names = (w: Workspace) => currentEvent(w).history.present.people.map((p) => p.name);
const add = (w: Workspace, name: string) => workspaceReducer(w, { type: 'addPeople', people: [{ name }] });

describe('eventi', () => {
  it('trasforma il salvataggio a evento singolo nel primo evento', () => {
    const w = parseWorkspace(null, JSON.stringify(anna));
    expect(w.events.map((e) => e.name)).toEqual(['La mia cena']);
    expect(currentEvent(w).history.present).toEqual(anna);
  });

  it('parte da un evento vuoto se non c’è niente o i dati sono rotti', () => {
    for (const saved of [null, 'boh', '{"events":[]}']) expect(currentEvent(parseWorkspace(saved, null)).history.present).toEqual(emptyState());
  });

  it('tiene separati persone e annulla di ogni evento', () => {
    let w = add(parseWorkspace(null, null), 'Anna');
    const first = w.currentId;
    w = add(workspaceReducer(w, { type: 'newEvent', id: 'b' }), 'Bruno');
    expect(names(w)).toEqual(['Bruno']);
    w = workspaceReducer(workspaceReducer(w, { type: 'switchEvent', id: first }), { type: 'undo' });
    expect(names(w)).toEqual([]);
    expect(names(workspaceReducer(w, { type: 'switchEvent', id: 'b' }))).toEqual(['Bruno']);
  });

  it('duplica, rinomina ed elimina; ne resta sempre almeno uno', () => {
    let w = add(parseWorkspace(null, null), 'Anna');
    w = workspaceReducer(w, { type: 'duplicateEvent', id: 'b' });
    expect(currentEvent(w).name).toBe('La mia cena (copia)');
    expect(names(w)).toEqual(['Anna']);
    w = workspaceReducer(w, { type: 'renameEvent', name: 'Natale' });
    expect(w.events.map((e) => e.name)).toEqual(['La mia cena', 'Natale']);
    w = workspaceReducer(workspaceReducer(w, { type: 'removeEvent' }), { type: 'removeEvent' });
    expect(w.events).toHaveLength(1);
    expect(names(w)).toEqual([]);
  });

  it('salva e rilegge tutti gli eventi e quello aperto', () => {
    let w = add(parseWorkspace(null, null), 'Anna');
    w = workspaceReducer(w, { type: 'newEvent', id: 'b', name: 'Capodanno' });
    const back = parseWorkspace(serializeWorkspace(w), null);
    expect(serializeWorkspace(back)).toBe(serializeWorkspace(w));
    expect(currentEvent(back).name).toBe('Capodanno');
  });

  it('un file importato riempie un evento mai toccato, altrimenti ne crea uno', () => {
    let w = workspaceReducer(parseWorkspace(null, null), { type: 'newEvent', id: 'a', name: 'Uno', state: anna });
    expect(w.events.map((e) => e.name)).toEqual(['Uno']);
    w = workspaceReducer(w, { type: 'newEvent', id: 'b', name: 'Due', state: anna });
    expect(w.events.map((e) => e.name)).toEqual(['Uno', 'Due']);
  });

  it('il file esportato porta il nome; quelli vecchi prendono il nome del file', () => {
    const w = workspaceReducer(parseWorkspace(null, JSON.stringify(anna)), { type: 'renameEvent', name: 'Natale' });
    expect(importEvent(exportEvent(currentEvent(w)), 'x.json')).toEqual({ name: 'Natale', state: anna });
    expect(importEvent(JSON.stringify(anna), 'tavoli-2026.json').name).toBe('tavoli-2026');
  });
});

describe('schede aperte insieme', () => {
  const sync = (w: Workspace, from: Workspace) => workspaceReducer(w, { type: 'sync', saved: serializeWorkspace(from) });
  const start = () => workspaceReducer(add(parseWorkspace(null, null), 'Anna'), { type: 'newEvent', id: 'b' });

  it('prende il lavoro dell’altra scheda senza cambiare l’evento aperto', () => {
    const a = start();
    const first = a.events[0].id;
    const b = workspaceReducer(parseWorkspace(serializeWorkspace(a), null), { type: 'switchEvent', id: first });
    const merged = sync(b, add(a, 'Bruno'));
    expect(merged.currentId).toBe(first);
    expect(merged.events[1].history.present.people.map((p) => p.name)).toEqual(['Bruno']);
    expect(merged.synced).toBe(true);
    expect(add(merged, 'Carla').synced).toBeUndefined();
  });

  it('non cambia niente, annulla compreso, se gli eventi sono uguali', () => {
    let a = start();
    const t = 't';
    a = workspaceReducer(a, { type: 'addTable', id: t, shape: 'rect', seats: 4 });
    expect(sync(a, a)).toBe(a);
    expect(workspaceReducer(a, { type: 'sync', saved: null })).toBe(a);
    const renamed = sync(a, workspaceReducer(a, { type: 'renameEvent', name: 'Natale' }));
    expect(currentEvent(renamed).history.past).toHaveLength(1);
  });

  it('se l’evento aperto è stato eliminato passa a un altro', () => {
    const a = start();
    expect(sync(a, workspaceReducer(a, { type: 'removeEvent' })).currentId).toBe(a.events[0].id);
  });
});
