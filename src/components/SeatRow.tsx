import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxGroup,
  ComboboxGroupLabel,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  ComboboxSeparator,
  ComboboxTrigger,
} from '@ui-sdk/react/combobox';
import { Popover, PopoverTrigger } from '@ui-sdk/react/popover';
import { useState } from 'react';
import type { Action } from '../store';
import { menuColorOf, menuNameOf, textOn } from '../summary';
import type { Person, State } from '../types';
import { PersonCard } from './PersonCard';

export interface SeatOption {
  person: Person;
  /** Dove siede adesso, es. "posto 3" o "Tavolo 2". */
  place?: string;
}

export interface SeatOptionGroup {
  label: string;
  options: SeatOption[];
}

interface Props {
  state: State;
  dispatch: (a: Action) => void;
  tableId: string;
  seat: number;
  person: Person | undefined;
  groups: SeatOptionGroup[];
  selected: boolean;
  onSelect: () => void;
}

const FREE = '__libera__';

export function SeatRow({ state, dispatch, tableId, seat, person, groups, selected, onSelect }: Props) {
  const [button, setButton] = useState<HTMLButtonElement | null>(null);
  const [query, setQuery] = useState('');
  const visible = groups
    .map((g) => ({ ...g, options: g.options.filter((o) => o.person.id !== person?.id) }))
    .filter((g) => g.options.length > 0);

  return (
    <li className={selected ? 'sel' : ''}>
      <Combobox<string>
        value={person?.id ?? null}
        onValueChange={(next) => {
          if (next === FREE) dispatch({ type: 'clearSeat', tableId, seat });
          else if (next) dispatch({ type: 'assign', personId: next, tableId, seat });
        }}
        itemToLabel={(id) => state.people.find((p) => p.id === id)?.name ?? ''}
        query={query}
        onQueryChange={setQuery}
        autoHighlight
        announcement={(c) => (c.type === 'results' ? (c.count === 1 ? '1 persona' : `${c.count} persone`) : null)}
        onOpenChange={(open) => {
          if (!open) return;
          setQuery('');
          onSelect();
        }}
        onOpenChangeComplete={(open) => !open && button?.focus()}
      >
        <ComboboxTrigger ref={setButton} className="seat-open" aria-label={`Posto ${seat + 1}: ${person ? person.name : 'libero'}`} title={person ? 'Cambia chi siede qui' : 'Scegli chi siede qui'}>
          <span className="seat-num" style={person ? { background: menuColorOf(state, person), color: textOn(menuColorOf(state, person)) } : undefined}>
            {seat + 1}
          </span>
          <span className={person ? 'person-name' : 'person-name hint'}>{person ? person.name || 'Senza nome' : 'Libero'}</span>
        </ComboboxTrigger>
        <ComboboxContent className="seat-popup" anchor={button} align="start" sideOffset={4} collisionPadding={12}>
          <ComboboxInput autoFocus name="seat-search" autoComplete="off" aria-label="Cerca chi far sedere" placeholder="Cerca una persona…" />
          <ComboboxEmpty className="hint">Nessuna persona trovata.</ComboboxEmpty>
          <ComboboxList className="seat-options">
            {person && (
              <>
                <ComboboxItem value={FREE} label="Libera la sedia">
                  Libera la sedia
                </ComboboxItem>
                {visible.length > 0 && <ComboboxSeparator />}
              </>
            )}
            {visible.map((g) => (
              <ComboboxGroup key={g.label}>
                <ComboboxGroupLabel>{g.label}</ComboboxGroupLabel>
                {g.options.map(({ person: p, place }) => (
                  <ComboboxItem key={p.id} value={p.id} label={p.name}>
                    <span className="dot" style={{ background: menuColorOf(state, p) }} />
                    <span className="person-name">{p.name || 'Senza nome'}</span>
                    {place && <span className="place">{place}</span>}
                  </ComboboxItem>
                ))}
              </ComboboxGroup>
            ))}
          </ComboboxList>
        </ComboboxContent>
      </Combobox>
      {person && (
        <Popover onOpenChange={(open) => open && onSelect()}>
          <PopoverTrigger className="loc" aria-label={`Modifica ${person.name}: ${menuNameOf(state, person)}`} title="Modifica menu e variante">
            <span>{menuNameOf(state, person)}</span>
          </PopoverTrigger>
          <PersonCard person={person} state={state} dispatch={dispatch} side="left" />
        </Popover>
      )}
    </li>
  );
}
