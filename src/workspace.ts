import { emptyState, historyReducer, initHistory, normalize, parseExport, uid, type History, type HistoryAction } from './store';
import type { State } from './types';

/** Un evento ha le sue persone, i suoi menu, i suoi tavoli e il suo annulla/ripeti. */
export interface EventEntry {
  id: string;
  name: string;
  history: History;
}

export interface Workspace {
  events: EventEntry[];
  currentId: string;
  /** L'ultimo cambiamento arriva da un'altra scheda, che l'ha già salvato. */
  synced?: boolean;
}

export type WorkspaceAction =
  | HistoryAction
  | { type: 'newEvent'; id: string; name?: string; state?: State }
  | { type: 'duplicateEvent'; id: string }
  | { type: 'renameEvent'; name: string }
  | { type: 'switchEvent'; id: string }
  | { type: 'removeEvent' }
  | { type: 'sync'; saved: string | null };

const FIRST_NAME = 'La mia cena';
const entry = (id: string, name: string, state: State): EventEntry => ({ id, name, history: initHistory(state) });

export const currentEvent = (w: Workspace): EventEntry => w.events.find((e) => e.id === w.currentId) ?? w.events[0];

export const isEmpty = (s: State) => !s.menus.length && !s.people.length && !s.tables.length;

function nextEventName(events: EventEntry[]): string {
  let n = events.length + 1;
  while (events.some((e) => e.name === `Evento ${n}`)) n++;
  return `Evento ${n}`;
}

export function workspaceReducer(w: Workspace, a: WorkspaceAction): Workspace {
  if (a.type === 'sync') return sync(w, a.saved);
  const next = apply(w, a);
  return next === w ? w : { events: next.events, currentId: next.currentId };
}

/**
 * Prende gli eventi salvati da un'altra scheda; ognuna resta sull'evento che ha aperto.
 * Degli eventi cambiati si perde l'annulla: riporterebbe indietro il lavoro dell'altra scheda.
 */
function sync(w: Workspace, saved: string | null): Workspace {
  const data = readJson(saved);
  if (!isObj(data) || !Array.isArray(data.events) || !data.events.length) return w;
  const mine = new Map(w.events.map((e) => [e.id, e]));
  const events = parseWorkspace(saved, null).events.map((theirs) => {
    const old = mine.get(theirs.id);
    if (!old || !sameState(old.history.present, theirs.history.present)) return theirs;
    return old.name === theirs.name ? old : { ...old, name: theirs.name };
  });
  if (events.length === w.events.length && events.every((e, i) => e === w.events[i])) return w;
  const currentId = events.some((e) => e.id === w.currentId) ? w.currentId : events[0].id;
  return { events, currentId, synced: true };
}

// normalize mette le chiavi sempre nello stesso ordine.
const sameState = (a: State, b: State) => JSON.stringify(normalize(a)) === JSON.stringify(normalize(b));

function apply(w: Workspace, a: Exclude<WorkspaceAction, { type: 'sync' }>): Workspace {
  const current = currentEvent(w);
  const replaceCurrent = (next: EventEntry): Workspace => ({ events: w.events.map((e) => (e === current ? next : e)), currentId: next.id });

  switch (a.type) {
    case 'newEvent': {
      const next = entry(a.id, a.name?.trim() || nextEventName(w.events), a.state ?? emptyState());
      // Aprendo un file o l'esempio, un evento mai toccato viene riempito invece di restare lì vuoto.
      if (a.state && isEmpty(current.history.present) && !current.history.past.length) return replaceCurrent(next);
      return { events: [...w.events, next], currentId: a.id };
    }
    case 'duplicateEvent':
      return { events: [...w.events, entry(a.id, `${current.name} (copia)`, current.history.present)], currentId: a.id };
    case 'renameEvent':
      return replaceCurrent({ ...current, name: a.name });
    case 'switchEvent':
      return w.events.some((e) => e.id === a.id) ? { ...w, currentId: a.id } : w;
    case 'removeEvent': {
      const i = w.events.indexOf(current);
      const events = w.events.filter((e) => e !== current);
      if (!events.length) events.push(entry(uid(), FIRST_NAME, emptyState()));
      return { events, currentId: events[Math.min(i, events.length - 1)].id };
    }
    default: {
      const history = historyReducer(current.history, a);
      return history === current.history ? w : replaceCurrent({ ...current, history });
    }
  }
}

// ---------- Salvataggio ----------

export const STORAGE_KEY = 'tavolone:v2';
/** Salvataggio di quando c'era un evento solo: resta dov'è, come copia di sicurezza. */
const OLD_KEY = 'tavolone:v1';

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

const readJson = (raw: string | null): unknown => {
  try {
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

export function parseWorkspace(saved: string | null, old: string | null): Workspace {
  const data = readJson(saved);
  const events = (isObj(data) && Array.isArray(data.events) ? data.events : [])
    .filter(isObj)
    .map((e) => entry(typeof e.id === 'string' && e.id ? e.id : uid(), typeof e.name === 'string' ? e.name : FIRST_NAME, normalize(e.state)));
  if (!events.length) events.push(entry(uid(), FIRST_NAME, normalize(readJson(old))));
  const currentId = events.find((e) => isObj(data) && e.id === data.currentId)?.id ?? events[0].id;
  return { events, currentId };
}

export const serializeWorkspace = ({ events, currentId }: Workspace) =>
  JSON.stringify({ currentId, events: events.map((e) => ({ id: e.id, name: e.name, state: e.history.present })) });

export function readWorkspace(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

export function loadWorkspace(): Workspace {
  try {
    return parseWorkspace(localStorage.getItem(STORAGE_KEY), localStorage.getItem(OLD_KEY));
  } catch {
    return parseWorkspace(null, null);
  }
}

export function saveWorkspace(w: Workspace) {
  try {
    localStorage.setItem(STORAGE_KEY, serializeWorkspace(w));
  } catch {
    // spazio pieno o storage bloccato: pazienza, si può sempre esportare
  }
}

// ---------- File ----------

export const exportEvent = (e: EventEntry) => JSON.stringify({ name: e.name, ...e.history.present }, null, 2);

/** Legge un file esportato; senza nome dentro (file vecchi) usa quello del file. */
export function importEvent(text: string, fileName: string): { name: string; state: State } {
  const state = parseExport(text);
  const { name } = JSON.parse(text) as { name?: unknown };
  return { name: typeof name === 'string' && name.trim() ? name : fileName.replace(/\.json$/i, ''), state };
}
