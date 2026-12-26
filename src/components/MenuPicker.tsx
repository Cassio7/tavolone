import { SegmentedControl, SegmentedControlItem } from '@ui-sdk/react/segmented-control';
import { useState, type KeyboardEvent } from 'react';
import { findMenu, uid, type Action } from '../store';
import { NO_MENU_COLOR } from '../summary';
import type { State } from '../types';

const NONE = 'none';

interface Props {
  state: State;
  dispatch: (a: Action) => void;
  value: string | null;
  onChange: (id: string | null) => void;
  /** Chiamata dopo una scelta fatta col puntatore o creando un menu, per riportare il focus dove serve. */
  onPicked?: () => void;
}

/** Scelta del menu a pulsanti colorati, con la possibilità di crearne uno al volo. */
export function MenuPicker({ state, dispatch, value, onChange, onPicked }: Props) {
  // null = il campo del nuovo menu è chiuso.
  const [draft, setDraft] = useState<string | null>(null);
  const selected = state.menus.some((m) => m.id === value) ? value! : NONE;

  const create = () => {
    const name = (draft ?? '').trim();
    if (name) {
      const existing = findMenu(state.menus, name);
      const id = existing?.id ?? uid();
      if (!existing) dispatch({ type: 'addMenu', id, name });
      onChange(id);
    }
    setDraft(null);
    onPicked?.();
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== 'Enter' && e.key !== 'Escape') return;
    // Invio non deve inviare il modulo attorno, né Esc chiudere la scheda.
    e.preventDefault();
    e.stopPropagation();
    if (e.key === 'Enter') create();
    else setDraft(null);
  };

  return (
    <div className="menu-picker">
      <SegmentedControl<string> className="menu-options" aria-label="Menu" value={selected} onValueChange={(v) => v && onChange(v === NONE ? null : v)}>
        {[...state.menus, { id: NONE, name: 'Nessuno', color: NO_MENU_COLOR }].map((m) => (
          // detail è 0 quando il "clic" arriva dalla tastiera: lì il focus resta sulle scelte.
          <SegmentedControlItem key={m.id} value={m.id} onClick={(e) => e.detail > 0 && onPicked?.()}>
            <span className="dot" style={{ background: m.color }} />
            {m.name || 'Senza nome'}
          </SegmentedControlItem>
        ))}
      </SegmentedControl>
      {draft === null ? (
        <button type="button" className="menu-new" onClick={() => setDraft('')}>
          + Nuovo menu
        </button>
      ) : (
        <input
          autoFocus
          className="menu-new-name"
          name="new-menu"
          autoComplete="off"
          aria-label="Nome nuovo menu"
          placeholder="es. Thai carne, poi Invio"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={onKeyDown}
          onBlur={() => !draft.trim() && setDraft(null)}
        />
      )}
    </div>
  );
}
