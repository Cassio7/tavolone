import { PopoverClose, PopoverContent } from '@ui-sdk/react/popover';
import type { Action } from '../store';
import type { Person, State } from '../types';
import { MenuPicker } from './MenuPicker';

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
  const update = (patch: Partial<Pick<Person, 'name' | 'menuId'>>) => dispatch({ type: 'updatePerson', id: person.id, patch });
  return (
    <PopoverContent className="person-card" side={side} align="start" sideOffset={8} collisionPadding={12} aria-label={`Modifica ${person.name}`}>
      <label>
        <span>Nome</span>
        <input name="person-name" autoComplete="off" value={person.name} onChange={(e) => update({ name: e.target.value })} />
      </label>
      <MenuPicker state={state} dispatch={dispatch} value={person.menuId} onChange={(menuId) => update({ menuId })} />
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
