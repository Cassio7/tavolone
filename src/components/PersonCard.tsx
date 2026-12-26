import { PopoverClose, PopoverContent } from '@ui-sdk/react/popover';
import type { Action } from '../store';
import type { Person, State } from '../types';

export function MenuSelect({ state, value, onChange }: { state: State; value: string | null; onChange: (id: string | null) => void }) {
  return (
    <select className="menu-sel" name="menu" autoComplete="off" value={value ?? ''} onChange={(e) => onChange(e.target.value || null)} aria-label="Menu">
      <option value="">— menu —</option>
      {state.menus.map((m) => (
        <option key={m.id} value={m.id}>
          {m.name}
        </option>
      ))}
    </select>
  );
}

interface Props {
  person: Person;
  state: State;
  dispatch: (a: Action) => void;
  side: 'left' | 'right';
  /** Mostra "Elimina": solo nella lista, dove non si confonde con il liberare la sedia. */
  removable?: boolean;
}

/** Scheda per modificare una persona, da mettere dentro un Popover. */
export function PersonCard({ person, state, dispatch, side, removable }: Props) {
  const update = (patch: Partial<Pick<Person, 'name' | 'menuId' | 'variant'>>) => dispatch({ type: 'updatePerson', id: person.id, patch });
  return (
    <PopoverContent className="person-card" side={side} align="start" sideOffset={8} collisionPadding={12} aria-label={`Modifica ${person.name}`}>
      <label>
        <span>Nome</span>
        <input name="person-name" autoComplete="off" value={person.name} onChange={(e) => update({ name: e.target.value })} />
      </label>
      <label>
        <span>Menu</span>
        <MenuSelect state={state} value={person.menuId} onChange={(menuId) => update({ menuId })} />
      </label>
      <label>
        <span>Variante</span>
        <input name="variant" autoComplete="off" list="variant-options" placeholder="es. Vegano…" value={person.variant} onChange={(e) => update({ variant: e.target.value })} />
      </label>
      <div className="person-card-actions">
        {removable && (
          <button className="btn ghost danger" onClick={() => dispatch({ type: 'removePerson', id: person.id })}>
            Elimina
          </button>
        )}
        <PopoverClose className="btn">Fatto</PopoverClose>
      </div>
    </PopoverContent>
  );
}
