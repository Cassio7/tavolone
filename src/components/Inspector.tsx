import { confirm } from '@ui-sdk/react/alert-dialog';
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from '@ui-sdk/react/menu';
import { SegmentedControl, SegmentedControlItem } from '@ui-sdk/react/segmented-control';
import { useMemo, useState, type CSSProperties } from 'react';
import { MAX_SEATS, parseSeats, type Action } from '../store';
import { countMenus, formatVariants, seatMap, summaryText, tableMenuCounts, unseatedPeople, type MenuCount } from '../summary';
import type { Selection, State, Table } from '../types';
import { DotsIcon } from './DotsIcon';
import { SeatRow, type SeatOptionGroup } from './SeatRow';

interface Props {
  state: State;
  dispatch: (a: Action) => void;
  selection: Selection;
  setSelection: (s: Selection) => void;
}

export function Inspector(props: Props) {
  const table = props.selection && props.state.tables.find((t) => t.id === props.selection!.tableId);
  return <aside className="inspector">{table ? <TableDetail {...props} table={table} /> : <Summary {...props} />}</aside>;
}

export function MenuChips({ counts }: { counts: MenuCount[] }) {
  if (!counts.length) return <span className="hint">nessuno</span>;
  return (
    <span className="chips">
      {counts.map((c) => (
        <span key={c.menuId ?? 'none'} className="chip" style={{ '--c': c.color } as CSSProperties}>
          <b>{c.count}</b> {c.name}
          {c.variants.length > 0 && <small>({formatVariants(c.variants)})</small>}
        </span>
      ))}
    </span>
  );
}

/**
 * Applica il numero solo con Invio o uscendo dal campo: scrivendo "12" il tavolo
 * passerebbe altrimenti da 1 posto, facendo alzare chi è seduto.
 */
function SeatsInput({ value, onCommit }: { value: number; onCommit: (seats: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft === null) return;
    const seats = parseSeats(draft, value);
    setDraft(null);
    if (seats !== value) onCommit(seats);
  };
  return (
    <input
      type="number"
      min={1}
      max={MAX_SEATS}
      value={draft ?? value}
      aria-label="Numero di posti"
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') commit();
        else if (e.key === 'Escape') setDraft(null);
      }}
    />
  );
}

function TableDetail({ state, dispatch, selection, setSelection, table: t }: Props & { table: Table }) {
  const seats = useMemo(() => seatMap(state), [state]);
  const tableNames = useMemo(() => new Map(state.tables.map((x) => [x.id, x.name])), [state.tables]);
  const occ = state.seating[t.id] ?? [];
  const counts = tableMenuCounts(state, t.id);
  const waiting = unseatedPeople(state);
  const seatedPeople = state.people.filter((p) => seats.has(p.id));
  const groups: SeatOptionGroup[] = [
    { label: 'Da sistemare', options: waiting.map((person) => ({ person })) },
    {
      label: 'Scambia con questo tavolo',
      options: seatedPeople.filter((p) => seats.get(p.id)!.tableId === t.id).map((person) => ({ person, place: `posto ${seats.get(person.id)!.seat + 1}` })),
    },
    {
      label: 'Sposta da un altro tavolo',
      options: seatedPeople.filter((p) => seats.get(p.id)!.tableId !== t.id).map((person) => ({ person, place: tableNames.get(seats.get(person.id)!.tableId) })),
    },
  ];
  const seated = occ.filter(Boolean).length;
  const update = (patch: Partial<Pick<Table, 'name' | 'shape' | 'seats' | 'rotation'>>) => dispatch({ type: 'updateTable', id: t.id, patch });

  const remove = async () => {
    if (seated) {
      const ok = await confirm({
        title: `Eliminare ${t.name}?`,
        description: `Le persone sedute (${seated}) torneranno da sistemare.`,
        confirmLabel: 'Elimina',
        cancelLabel: 'Annulla',
      });
      if (!ok) return;
    }
    dispatch({ type: 'removeTable', id: t.id });
    setSelection(null);
  };

  return (
    <div className="panel">
      <button className="back" onClick={() => setSelection(null)}>
        ← Riepilogo
      </button>
      <div className="title-row">
        <input className="title-input" name="table-name" autoComplete="off" value={t.name} onChange={(e) => update({ name: e.target.value })} aria-label="Nome tavolo" />
        <Menu>
          <MenuTrigger className="icon-btn" aria-label="Azioni sul tavolo" title="Azioni sul tavolo">
            <DotsIcon />
          </MenuTrigger>
          <MenuContent className="menu-popup" align="end" sideOffset={6}>
            {t.shape === 'rect' && (
              <MenuItem value="rotate" onSelect={() => update({ rotation: t.rotation + 90 })}>
                Ruota 90°
              </MenuItem>
            )}
            <MenuItem value="clear" disabled={!seated} onSelect={() => dispatch({ type: 'clearTable', tableId: t.id })}>
              Libera tutte le sedie
            </MenuItem>
            <MenuSeparator />
            {/* Senza void il menu resterebbe aperto ad aspettare la risposta alla conferma. */}
            <MenuItem value="remove" destructive onSelect={() => void remove()}>
              Elimina tavolo
            </MenuItem>
          </MenuContent>
        </Menu>
      </div>

      <div className="field">
        <span>Forma</span>
        <SegmentedControl<Table['shape']> className="segmented" aria-label="Forma" value={t.shape} onValueChange={(shape) => shape && update({ shape })}>
          <SegmentedControlItem value="round">Tondo</SegmentedControlItem>
          <SegmentedControlItem value="rect">Rettangolare</SegmentedControlItem>
        </SegmentedControl>
      </div>
      <div className="field">
        <span>Posti</span>
        <div className="stepper">
          <button onClick={() => update({ seats: t.seats - 1 })} disabled={t.seats <= 1} aria-label="Meno posti">
            −
          </button>
          <SeatsInput key={t.id} value={t.seats} onCommit={(seats) => update({ seats })} />
          <button onClick={() => update({ seats: t.seats + 1 })} disabled={t.seats >= MAX_SEATS} aria-label="Più posti">
            +
          </button>
        </div>
      </div>

      <h3>Menu al tavolo</h3>
      <MenuChips counts={counts} />

      <h3>
        Sedie{' '}
        <span className="count">
          {seated}/{t.seats}
        </span>
      </h3>
      <ol className="seat-list">
        {occ.map((pid, i) => (
          <SeatRow
            key={`${t.id}:${i}`}
            state={state}
            dispatch={dispatch}
            tableId={t.id}
            seat={i}
            person={pid ? state.people.find((p) => p.id === pid) : undefined}
            groups={groups}
            selected={selection?.seat === i}
            onSelect={() => setSelection({ tableId: t.id, seat: i })}
          />
        ))}
      </ol>
      {waiting.length > 0 && seated < t.seats && (
        <div className="actions">
          <button className="btn" onClick={() => dispatch({ type: 'fillTable', tableId: t.id })}>
            Riempi con chi è da sistemare
          </button>
        </div>
      )}
    </div>
  );
}

function Summary({ state, setSelection }: Props) {
  const [copied, setCopied] = useState(false);
  const seatCount = state.tables.reduce((n, t) => n + t.seats, 0);
  const waiting = unseatedPeople(state);
  const seated = state.people.length - waiting.length;
  const total = countMenus(state, state.people.map((p) => p.id));

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(summaryText(state));
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      alert(summaryText(state));
    }
  };

  return (
    <div className="panel">
      <h2>Riepilogo</h2>
      <div className="stats">
        <div>
          <b>{state.people.length}</b>
          <span>persone</span>
        </div>
        <div>
          <b>{seatCount}</b>
          <span>posti</span>
        </div>
        <div>
          <b>{seated}</b>
          <span>seduti</span>
        </div>
        <div className={waiting.length ? 'warn' : ''}>
          <b>{waiting.length}</b>
          <span>da sistemare</span>
        </div>
      </div>
      {state.people.length > seatCount && state.tables.length > 0 && (
        <p className="alert">Mancano {state.people.length - seatCount} posti: aggiungi un tavolo o allarga quelli che ci sono.</p>
      )}

      <h3>Per tavolo</h3>
      {state.tables.length ? (
        <ul className="table-summary">
          {state.tables.map((t) => {
            const n = (state.seating[t.id] ?? []).filter(Boolean).length;
            return (
              <li key={t.id}>
                <button onClick={() => setSelection({ tableId: t.id })}>
                  <span className="t-head">
                    <b>{t.name}</b>
                    <span className={'hint' + (n === t.seats ? ' ok' : '')}>
                      {n}/{t.seats}
                    </span>
                  </span>
                  <MenuChips counts={tableMenuCounts(state, t.id)} />
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="hint">Nessun tavolo ancora.</p>
      )}

      <h3>Totale menu</h3>
      <MenuChips counts={total} />

      <div className="actions">
        <button className="btn" onClick={copy} disabled={!state.tables.length && !state.people.length}>
          {copied ? 'Copiato ✓' : 'Copia riepilogo'}
        </button>
      </div>
      <p className="hint">Tocca un tavolo nella pianta (o qui sopra) per modificarlo e scegliere chi siede dove.</p>
    </div>
  );
}
