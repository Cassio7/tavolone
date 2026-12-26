import { confirm } from '@ui-sdk/react/alert-dialog';
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from '@ui-sdk/react/menu';
import { OverlayHost } from '@ui-sdk/react/overlays';
import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { DotsIcon } from './components/DotsIcon';
import { FloorPlan } from './components/FloorPlan';
import { Inspector } from './components/Inspector';
import { PrintView } from './components/PrintView';
import { Sidebar } from './components/Sidebar';
import { PersonDragProvider } from './drag';
import { sampleState } from './sample';
import { emptyState, historyReducer, initHistory, loadState, parseExport, saveState, type Action } from './store';
import { knownVariants, seatingCsv } from './summary';
import type { Selection } from './types';

export default function App() {
  const [history, dispatchHistory] = useReducer(historyReducer, undefined, () => initHistory(loadState()));
  const state = history.present;
  const dispatch = useCallback((a: Action) => dispatchHistory(a), []);
  const [selection, setSelection] = useState<Selection>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const t = setTimeout(() => saveState(state), 250);
    return () => clearTimeout(t);
  }, [state]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Già gestito da altri, es. Esc che chiude il menu ⋯.
      if (e.defaultPrevented) return;
      const el = e.target as HTMLElement | null;
      // Con una conferma, un menu o una scheda aperti, Esc e ⌘Z non devono agire sulla pianta.
      if (el?.closest('[role="alertdialog"], [role="menu"], [role="dialog"]')) return;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT')) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        dispatchHistory({ type: e.shiftKey ? 'redo' : 'undo' });
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        dispatchHistory({ type: 'redo' });
      } else if (e.key === 'Escape') {
        setSelection(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const validSelection = selection && state.tables.some((t) => t.id === selection.tableId) ? selection : null;

  const download = (content: string, type: string, ext: string) => {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `tavoli-${new Date().toISOString().slice(0, 10)}.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportJson = () => download(JSON.stringify(state, null, 2), 'application/json', 'json');
  // Il BOM iniziale serve a Excel per leggere bene le lettere accentate.
  const exportCsv = () => download('\uFEFF' + seatingCsv(state), 'text/csv;charset=utf-8', 'csv');

  const importJson = async (file: File) => {
    try {
      await replaceAll(parseExport(await file.text()), 'Sostituire tutto con i dati del file?');
    } catch {
      alert('File non valido: serve un .json esportato da Tavolone.');
    }
  };

  const replaceAll = async (next: typeof state, title: string, confirmLabel = 'Sostituisci') => {
    if (state.people.length || state.tables.length) {
      if (!(await confirm({ title, confirmLabel, cancelLabel: 'Annulla' }))) return;
    }
    dispatch({ type: 'load', state: next });
    setSelection(null);
  };

  return (
    <PersonDragProvider state={state} dispatch={dispatch}>
      <div className="app">
        <header className="topbar">
          <h1>
            <svg viewBox="0 0 24 24" className="logo" aria-hidden>
              <circle cx="12" cy="12" r="6" />
              <circle cx="12" cy="2.8" r="2.2" />
              <circle cx="12" cy="21.2" r="2.2" />
              <circle cx="2.8" cy="12" r="2.2" />
              <circle cx="21.2" cy="12" r="2.2" />
            </svg>
            Tavolone
          </h1>
          <div className="topbar-actions">
            <button className="icon-btn" onClick={() => dispatchHistory({ type: 'undo' })} disabled={!history.past.length} aria-label="Annulla" title="Annulla (⌘Z)">
              <svg viewBox="0 0 16 16" className="ico" aria-hidden="true">
                <path d="M5.5 2.5 2.5 5.5l3 3M2.5 5.5h7a4 4 0 0 1 0 8h-3" />
              </svg>
            </button>
            <button className="icon-btn" onClick={() => dispatchHistory({ type: 'redo' })} disabled={!history.future.length} aria-label="Ripeti" title="Ripeti (⇧⌘Z)">
              <svg viewBox="0 0 16 16" className="ico" aria-hidden="true">
                <path d="m10.5 2.5 3 3-3 3M13.5 5.5h-7a4 4 0 0 0 0 8h3" />
              </svg>
            </button>
            <Menu>
              <MenuTrigger className="icon-btn" aria-label="Altre azioni" title="Altre azioni">
                <DotsIcon />
              </MenuTrigger>
              <MenuContent className="menu-popup" align="end" sideOffset={6}>
                <MenuItem value="export" onSelect={exportJson}>
                  Esporta
                </MenuItem>
                <MenuItem value="export-csv" onSelect={exportCsv} disabled={!state.people.length}>
                  Esporta CSV
                </MenuItem>
                <MenuItem value="print" onSelect={() => window.print()} disabled={!state.tables.length}>
                  Stampa…
                </MenuItem>
                <MenuItem value="import" onSelect={() => fileRef.current?.click()}>
                  Importa…
                </MenuItem>
                <MenuSeparator />
                {/* Senza void il menu resterebbe aperto ad aspettare la risposta alla conferma. */}
                <MenuItem value="sample" onSelect={() => void replaceAll(sampleState(), 'Sostituire tutto con i dati di esempio?')}>
                  Carica esempio
                </MenuItem>
                <MenuItem value="clear" destructive onSelect={() => void replaceAll(emptyState(), 'Cancellare persone, menu e tavoli?', 'Svuota')}>
                  Svuota tutto
                </MenuItem>
              </MenuContent>
            </Menu>
            <input
              ref={fileRef}
              type="file"
              accept="application/json,.json"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) importJson(f);
                e.target.value = '';
              }}
            />
          </div>
        </header>
        <datalist id="variant-options">
          {knownVariants(state).map((v) => (
            <option key={v} value={v} />
          ))}
        </datalist>
        <Sidebar state={state} dispatch={dispatch} onLocate={(s) => setSelection(s)} />
        <FloorPlan state={state} dispatch={dispatch} selection={validSelection} setSelection={setSelection} />
        <Inspector state={state} dispatch={dispatch} selection={validSelection} setSelection={setSelection} />
      </div>
      <PrintView state={state} />
      <OverlayHost />
    </PersonDragProvider>
  );
}
