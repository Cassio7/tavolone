import { confirm } from '@ui-sdk/react/alert-dialog';
import { Popover, PopoverTrigger } from '@ui-sdk/react/popover';
import { Tabs, TabsList, TabsPanel, TabsTab } from '@ui-sdk/react/tabs';
import { useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { usePersonDrag } from '../drag';
import { parsePeopleList, type Action } from '../store';
import { menuColorOf, menuNameOf, NO_MENU_COLOR, seatMap } from '../summary';
import type { Person, SeatRef, State } from '../types';
import { MenuSelect, PersonCard } from './PersonCard';

interface Props {
  state: State;
  dispatch: (a: Action) => void;
  onLocate: (seat: SeatRef) => void;
}

export function Sidebar({ state, dispatch, onLocate }: Props) {
  return (
    <aside className="sidebar">
      <Tabs defaultValue="people" render={<div className="sidebar-tabs" />}>
        <TabsList className="tabs">
          <TabsTab value="people">
            Persone <span className="count">{state.people.length}</span>
          </TabsTab>
          <TabsTab value="menus">
            Menu <span className="count">{state.menus.length}</span>
          </TabsTab>
        </TabsList>
        <TabsPanel value="people" className="tab-panel">
          <PeopleTab state={state} dispatch={dispatch} onLocate={onLocate} />
        </TabsPanel>
        <TabsPanel value="menus" className="tab-panel">
          <MenusTab state={state} dispatch={dispatch} />
        </TabsPanel>
      </Tabs>
    </aside>
  );
}

function PeopleTab({ state, dispatch, onLocate }: Props) {
  const [name, setName] = useState('');
  const [menuId, setMenuId] = useState<string | null>(null);
  const [bulk, setBulk] = useState('');
  const [query, setQuery] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const { drag } = usePersonDrag();

  const seats = useMemo(() => seatMap(state), [state]);
  const tableIndex = useMemo(() => new Map(state.tables.map((t, i) => [t.id, { t, i }])), [state.tables]);

  const q = query.trim().toLowerCase();
  // Chi si sta modificando resta in lista anche se il nuovo nome non corrisponde più alla ricerca.
  const visible = q ? state.people.filter((p) => p.id === editingId || p.name.toLowerCase().includes(q)) : state.people;
  const waiting = visible.filter((p) => !seats.has(p.id));
  const seated = visible
    .filter((p) => seats.has(p.id))
    .sort((a, b) => {
      const sa = seats.get(a.id)!;
      const sb = seats.get(b.id)!;
      return (tableIndex.get(sa.tableId)?.i ?? 0) - (tableIndex.get(sb.tableId)?.i ?? 0) || sa.seat - sb.seat;
    });

  const addOne = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    dispatch({ type: 'addPeople', people: [{ name, menuId: menuId && state.menus.some((m) => m.id === menuId) ? menuId : null }] });
    setName('');
  };

  const parsed = useMemo(() => parsePeopleList(bulk), [bulk]);
  const addBulk = () => {
    const people = parsed;
    if (!people.length) return;
    dispatch({ type: 'addPeople', people });
    setBulk('');
  };

  const dropActive = drag && seats.has(drag.personId);

  return (
    <div className={'people-tab' + (dropActive ? ' drop-ready' : '') + (drag?.over === 'unassign' ? ' drop-over' : '')} data-drop="unassign">
      <form className="add-row" onSubmit={addOne}>
        <input name="new-person" autoComplete="off" placeholder="Nome…" value={name} onChange={(e) => setName(e.target.value)} aria-label="Nome nuova persona" />
        <MenuSelect state={state} value={menuId} onChange={setMenuId} />
        <button className="btn primary" type="submit" disabled={!name.trim()}>
          Aggiungi
        </button>
      </form>

      <details className="bulk">
        <summary>Aggiungi tante persone insieme</summary>
        <textarea
          rows={6}
          value={bulk}
          onChange={(e) => setBulk(e.target.value)}
          placeholder={'Copia le colonne dal foglio di calcolo\n(nome · menu · variante) e incollale qui:\nnon servono virgole.\n\nA mano invece: Fabio, Sushi, Carne'}
        />
        {parsed.length > 0 && (
          <div className="bulk-preview">
            <p className="hint">
              Ho capito {parsed.length} {parsed.length === 1 ? 'persona' : 'persone'}, per esempio:
            </p>
            <ul>
              {parsed.slice(0, 3).map((p, i) => (
                <li key={i}>
                  <b>{p.name}</b> → {p.menuName || <i>nessun menu</i>}
                  {p.variant && <> · {p.variant}</>}
                </li>
              ))}
            </ul>
          </div>
        )}
        <button className="btn primary" onClick={addBulk} disabled={!parsed.length}>
          Aggiungi {parsed.length || ''} {parsed.length === 1 ? 'persona' : 'persone'}
        </button>
        <p className="hint">I menu che non esistono ancora vengono creati. La variante (es. Carne, Vegano) appare nei conteggi: "5 Thai (2 Carne)".</p>
      </details>

      {state.people.length > 8 && (
        <input className="search" type="search" name="search" autoComplete="off" aria-label="Cerca una persona" placeholder="Cerca…" value={query} onChange={(e) => setQuery(e.target.value)} />
      )}

      {dropActive && <div className="drop-hint">Rilascia qui per togliere dal tavolo</div>}

      <section>
        <h3>
          Da sistemare <span className="count">{waiting.length}</span>
        </h3>
        {waiting.length ? (
          <ul className="people-list">
            {waiting.map((p) => (
              <PersonRow key={p.id} person={p} state={state} dispatch={dispatch} onEditingChange={setEditingId} />
            ))}
          </ul>
        ) : (
          <p className="hint">{state.people.length ? 'Tutti seduti 🎉' : 'Aggiungi le persone qui sopra.'}</p>
        )}
        {waiting.length > 0 && state.tables.length > 0 && <p className="hint">Trascina ⠿ su una sedia della pianta.</p>}
      </section>

      {seated.length > 0 && (
        <section>
          <h3>
            Seduti <span className="count">{seated.length}</span>
          </h3>
          <ul className="people-list">
            {seated.map((p) => {
              const seat = seats.get(p.id)!;
              const table = tableIndex.get(seat.tableId)?.t;
              return (
                <PersonRow key={p.id} person={p} state={state} dispatch={dispatch} onEditingChange={setEditingId}>
                  <button className="loc" onClick={() => onLocate(seat)} title={`Mostra ${table?.name}, posto ${seat.seat + 1} sulla pianta`}>
                    <span>{table?.name}</span> · {seat.seat + 1}
                  </button>
                </PersonRow>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}

interface PersonRowProps {
  person: Person;
  state: State;
  dispatch: (a: Action) => void;
  onEditingChange: (id: string | null) => void;
  children?: ReactNode;
}

function PersonRow({ person, state, dispatch, onEditingChange, children }: PersonRowProps) {
  const { drag, startDrag } = usePersonDrag();
  const menuName = menuNameOf(state, person);
  return (
    <li className={'person' + (drag?.personId === person.id ? ' lifted' : '')}>
      <span
        className="grip"
        aria-hidden="true"
        title="Trascina su una sedia"
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          e.preventDefault();
          startDrag(person.id, e);
        }}
      >
        ⠿
      </span>
      <Popover onOpenChange={(open) => onEditingChange(open ? person.id : null)}>
        <PopoverTrigger className="person-open" title={menuName}>
          <span className="dot" style={{ background: menuColorOf(state, person) }} />
          <span className="person-name">{person.name || 'Senza nome'}</span>
          <span className="sr-only">, {menuName}</span>
        </PopoverTrigger>
        <PersonCard person={person} state={state} dispatch={dispatch} side="right" removable />
      </Popover>
      {children}
    </li>
  );
}

function MenusTab({ state, dispatch }: { state: State; dispatch: (a: Action) => void }) {
  const [name, setName] = useState('');
  const counts = useMemo(() => {
    const c = new Map<string | null, number>();
    for (const p of state.people) c.set(p.menuId, (c.get(p.menuId) ?? 0) + 1);
    return c;
  }, [state.people]);

  const add = (e: FormEvent) => {
    e.preventDefault();
    dispatch({ type: 'addMenu', name });
    setName('');
  };

  return (
    <div className="menus-tab">
      <form className="add-row" onSubmit={add}>
        <input placeholder="Nuovo menu (es. Sushi)" value={name} onChange={(e) => setName(e.target.value)} />
        <button className="btn primary" type="submit" disabled={!name.trim()}>
          Aggiungi
        </button>
      </form>
      <ul className="menu-list">
        {state.menus.map((m) => (
          <li key={m.id}>
            <input type="color" value={m.color} onChange={(e) => dispatch({ type: 'updateMenu', id: m.id, patch: { color: e.target.value } })} aria-label="Colore" />
            <input className="name" value={m.name} onChange={(e) => dispatch({ type: 'updateMenu', id: m.id, patch: { name: e.target.value } })} aria-label="Nome menu" />
            <span className="count">{counts.get(m.id) ?? 0}</span>
            <button
              className="icon"
              title="Elimina"
              aria-label={`Elimina ${m.name}`}
              onClick={async () => {
                const n = counts.get(m.id) ?? 0;
                if (n) {
                  const ok = await confirm({
                    title: `Eliminare ${m.name}?`,
                    description: `Le persone che hanno scelto questo menu (${n}) resteranno senza menu.`,
                    confirmLabel: 'Elimina',
                    cancelLabel: 'Annulla',
                  });
                  if (!ok) return;
                }
                dispatch({ type: 'removeMenu', id: m.id });
              }}
            >
              ×
            </button>
          </li>
        ))}
        {(counts.get(null) ?? 0) > 0 && (
          <li className="muted">
            <span className="swatch" style={{ background: NO_MENU_COLOR }} />
            <span className="name">Senza menu</span>
            <span className="count">{counts.get(null)}</span>
            <span />
          </li>
        )}
      </ul>
      {!state.menus.length && <p className="hint">Crea i menu disponibili (Sushi, Thai, …): ognuno ha un colore che vedi sulle sedie.</p>}
    </div>
  );
}
