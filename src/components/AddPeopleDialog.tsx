import { confirm } from '@ui-sdk/react/alert-dialog';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@ui-sdk/react/dialog';
import { useEffect, useRef, useState, type ClipboardEvent, type KeyboardEvent } from 'react';
import { findMenu, parsePeopleList, reducer, uid, type Action } from '../store';
import { NO_MENU_COLOR } from '../summary';
import type { State } from '../types';

/** Valore della voce che trasforma la tendina in un campo di testo. */
const NEW_MENU = '\u0000new';

interface Row {
  key: string;
  name: string;
  /** Nome del menu ('' = nessuno): quelli nuovi vengono creati solo salvando. */
  menu: string;
  /** Si sta scrivendo il nome di un menu nuovo. */
  typing?: boolean;
}

const emptyRow = (menu = ''): Row => ({ key: uid(), name: '', menu });

/** In fondo c'è sempre una riga vuota, che riprende il menu di quella sopra. */
const withBlank = (rows: Row[]) => {
  const last = rows[rows.length - 1];
  return !last || last.name.trim() ? [...rows, emptyRow(last?.menu)] : rows;
};

interface Props {
  state: State;
  dispatch: (a: Action) => void;
  open: boolean;
  onClose: () => void;
}

export function AddPeopleDialog({ open, ...props }: Props & { open: boolean }) {
  const [rows, setRows] = useState<Row[]>(() => [emptyRow()]);
  const listRef = useRef<HTMLOListElement>(null);
  const focusRow = useRef<number | null>(null);

  const filled = rows.filter((r) => r.name.trim());
  const count = filled.length;
  const people = count === 1 ? '1 persona' : `${count} persone`;

  // Ricaricare o chiudere la scheda del browser farebbe perdere quello che si è scritto.
  useEffect(() => {
    if (!open || !count) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [open, count]);

  const nameInput = (i: number) => listRef.current?.querySelectorAll<HTMLInputElement>('input[name="person-name"]')[i];

  useEffect(() => {
    if (focusRow.current === null) return;
    nameInput(focusRow.current)?.focus();
    focusRow.current = null;
  }, [rows]);

  const close = () => {
    setRows([emptyRow()]);
    props.onClose();
  };

  const requestClose = async () => {
    if (count) {
      const ok = await confirm({
        title: `Perdere l’inserimento di ${people}?`,
        description: 'Quello che hai scritto non è ancora salvato.',
        confirmLabel: 'Scarta',
        cancelLabel: 'Continua a inserire',
      });
      if (!ok) return;
    }
    close();
  };

  const save = () => {
    if (!count) return;
    props.dispatch({ type: 'addPeople', people: filled.map((r) => ({ name: r.name, menuName: r.menu })) });
    close();
  };

  const update = (key: string, patch: Partial<Row>) =>
    setRows((rs) => {
      const next = rs.map((r) => (r.key === key ? { ...r, ...patch } : r));
      // Scelto il menu dell'ultima persona scritta, anche la riga vuota sotto lo riprende.
      const [row, below] = next.slice(-2);
      if ('menu' in patch && row.key === key && !row.typing && below && !below.name) next[next.length - 1] = { ...below, menu: row.menu };
      return withBlank(next);
    });

  const remove = (i: number) => {
    focusRow.current = Math.max(0, i - 1);
    setRows((rs) => withBlank(rs.filter((_, j) => j !== i)));
  };

  const onNameKey = (e: KeyboardEvent, i: number) => {
    if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
    e.preventDefault();
    if (e.metaKey || e.ctrlKey) save();
    else if (rows[i].name.trim()) nameInput(i + 1)?.focus();
  };

  // Più righe (o colonne di un foglio di calcolo) incollate in un nome diventano una riga a persona.
  const onPaste = (e: ClipboardEvent, i: number) => {
    const text = e.clipboardData.getData('text');
    if (!/[\n\t]/.test(text.trim())) return;
    const pasted = parsePeopleList(text).map((p) => ({
      ...emptyRow(p.menuName ? (findMenu(props.state.menus, p.menuName)?.name ?? p.menuName) : rows[i].menu),
      name: p.name,
    }));
    if (!pasted.length) return;
    e.preventDefault();
    // Una riga già scritta resta; quella vuota viene riempita.
    const at = rows[i].name.trim() ? i + 1 : i;
    const after = rows.slice(i + 1);
    focusRow.current = at + pasted.length;
    setRows(withBlank([...rows.slice(0, at), ...pasted, ...after.filter((r) => r.name.trim())]));
  };

  const menuNames = [...props.state.menus.map((m) => m.name)];
  for (const r of rows) {
    const name = r.menu.trim();
    if (name && !r.typing && !menuNames.some((m) => m.toLowerCase() === name.toLowerCase())) menuNames.push(name);
  }

  // I menu nuovi mostrano già il colore che avranno una volta salvati.
  const preview = menuNames.reduce((s, name) => reducer(s, { type: 'addMenu', name }), props.state).menus;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => !next && close()}
      // Con dei nomi scritti, Esc e il clic fuori non chiudono: prima si chiede.
      dismissible={!count}
      onDismissAttempt={() => void requestClose()}
    >
      <DialogContent className="add-dialog" initialFocus={() => nameInput(0) ?? null}>
        <header>
          <DialogTitle>Aggiungi persone</DialogTitle>
          <button className="icon" aria-label="Chiudi" title="Chiudi" onClick={() => void requestClose()}>
            ×
          </button>
        </header>
        <DialogDescription className="hint">Invio passa alla riga dopo. Puoi anche incollare un elenco “Nome, Menu”.</DialogDescription>

        <ol ref={listRef}>
          {rows.map((r, i) => {
            const blank = i === rows.length - 1 && !r.name;
            const color = findMenu(preview, r.menu)?.color ?? NO_MENU_COLOR;
            return (
              <li key={r.key}>
                <span className="row-num" aria-hidden="true">
                  {i + 1}
                </span>
                <input
                  name="person-name"
                  autoComplete="off"
                  aria-label={`Nome persona ${i + 1}`}
                  placeholder="Nome…"
                  value={r.name}
                  onChange={(e) => update(r.key, { name: e.target.value })}
                  onKeyDown={(e) => onNameKey(e, i)}
                  onPaste={(e) => onPaste(e, i)}
                />
                <span className="dot" style={{ background: color }} />
                {r.typing ? (
                  <input
                    autoFocus
                    className="row-menu"
                    name="new-menu"
                    autoComplete="off"
                    aria-label={`Nuovo menu di persona ${i + 1}`}
                    placeholder="Nuovo menu…"
                    value={r.menu}
                    onChange={(e) => update(r.key, { menu: e.target.value })}
                    onBlur={() => update(r.key, { typing: false, menu: r.menu.trim() })}
                    onKeyDown={(e) => {
                      if (e.key !== 'Enter' && e.key !== 'Escape') return;
                      e.preventDefault();
                      e.stopPropagation();
                      update(r.key, { typing: false, menu: e.key === 'Enter' ? r.menu.trim() : '' });
                      focusRow.current = i;
                    }}
                  />
                ) : (
                  <select
                    className="row-menu"
                    name="menu"
                    autoComplete="off"
                    aria-label={`Menu di persona ${i + 1}`}
                    value={menuNames.find((m) => m.toLowerCase() === r.menu.toLowerCase()) ?? ''}
                    onChange={(e) => update(r.key, e.target.value === NEW_MENU ? { typing: true, menu: '' } : { menu: e.target.value })}
                  >
                    <option value="">Nessun menu</option>
                    {menuNames.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                    <option value={NEW_MENU}>+ Nuovo menu…</option>
                  </select>
                )}
                <button className="icon" aria-label={`Togli la riga ${i + 1}`} title="Togli la riga" disabled={blank} onClick={() => remove(i)}>
                  ×
                </button>
              </li>
            );
          })}
        </ol>

        <footer>
          <button className="btn ghost" onClick={() => void requestClose()}>
            Annulla
          </button>
          <button className="btn primary" disabled={!count} onClick={save}>
            {count ? `Salva ${people}` : 'Salva'}
          </button>
        </footer>
      </DialogContent>
    </Dialog>
  );
}
