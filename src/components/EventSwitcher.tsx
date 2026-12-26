import { confirm } from '@ui-sdk/react/alert-dialog';
import { Menu, MenuContent, MenuItem, MenuRadioGroup, MenuRadioItem, MenuSeparator, MenuTrigger } from '@ui-sdk/react/menu';
import { useEffect, useRef } from 'react';
import { uid } from '../store';
import { currentEvent, isEmpty, type Workspace, type WorkspaceAction } from '../workspace';

interface Props {
  workspace: Workspace;
  dispatch: (a: WorkspaceAction) => void;
}

/** Nome dell'evento aperto, modificabile, e menu per passare a un altro. */
export function EventSwitcher({ workspace, dispatch }: Props) {
  const event = currentEvent(workspace);
  const nameRef = useRef<HTMLInputElement>(null);
  const selectName = useRef(false);

  // Un evento appena creato ha un nome provvisorio: si seleziona per scriverci sopra.
  useEffect(() => {
    if (!selectName.current) return;
    selectName.current = false;
    // Dopo che il menu, chiudendosi, ha ridato il focus al suo pulsante.
    setTimeout(() => nameRef.current?.select(), 50);
  }, [event.id]);

  const create = (type: 'newEvent' | 'duplicateEvent') => {
    selectName.current = true;
    dispatch({ type, id: uid() });
  };

  const remove = async () => {
    if (!isEmpty(event.history.present)) {
      const ok = await confirm({
        title: `Eliminare ${event.name || 'questo evento'}?`,
        description: 'Persone, menu e tavoli di questo evento andranno persi. Non si può annullare.',
        confirmLabel: 'Elimina',
        cancelLabel: 'Annulla',
      });
      if (!ok) return;
    }
    dispatch({ type: 'removeEvent' });
  };

  return (
    <div className="event-switcher">
      <input
        ref={nameRef}
        name="event-name"
        autoComplete="off"
        aria-label="Nome evento"
        placeholder="Senza nome"
        value={event.name}
        onChange={(e) => dispatch({ type: 'renameEvent', name: e.target.value })}
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      />
      <Menu>
        <MenuTrigger className="icon-btn" aria-label="Eventi" title="Eventi">
          <svg viewBox="0 0 16 16" className="ico" aria-hidden="true">
            <path d="m4 6 4 4 4-4" />
          </svg>
        </MenuTrigger>
        <MenuContent className="menu-popup event-menu" align="end" sideOffset={6}>
          <MenuRadioGroup<string> value={event.id} onValueChange={(id) => id && dispatch({ type: 'switchEvent', id })}>
            {workspace.events.map((e) => (
              <MenuRadioItem key={e.id} value={e.id} closeOnSelect>
                <span className="person-name">{e.name || 'Senza nome'}</span>
              </MenuRadioItem>
            ))}
          </MenuRadioGroup>
          <MenuSeparator />
          <MenuItem value="new" onSelect={() => create('newEvent')}>
            Nuovo evento
          </MenuItem>
          <MenuItem value="duplicate" onSelect={() => create('duplicateEvent')}>
            Duplica questo evento
          </MenuItem>
          {/* Senza void il menu resterebbe aperto ad aspettare la risposta alla conferma. */}
          <MenuItem value="remove" destructive onSelect={() => void remove()}>
            Elimina questo evento
          </MenuItem>
        </MenuContent>
      </Menu>
    </div>
  );
}
