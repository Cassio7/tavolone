import { confirm } from '@ui-sdk/react/alert-dialog';
import { OverlayHost } from '@ui-sdk/react/overlays';
import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { FloorPlan } from './components/FloorPlan';
import { Inspector } from './components/Inspector';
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
      const el = e.target as HTMLElement | null;
      // Con una finestra di conferma aperta, Esc e ⌘Z non devono agire sulla pianta.
      if (el?.closest('[role="alertdialog"]')) return;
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
            <button className="btn ghost" onClick={() => dispatchHistory({ type: 'undo' })} disabled={!history.past.length} title="Annulla (⌘Z)">
              ↶ Annulla
            </button>
            <button className="btn ghost" onClick={() => dispatchHistory({ type: 'redo' })} disabled={!history.future.length} title="Ripeti (⇧⌘Z)">
              ↷ Ripeti
            </button>
            <span className="sep" />
            <button className="btn ghost" onClick={exportJson} title="Salva tutto in un file .json da riaprire con Importa">
              Esporta
            </button>
            <button className="btn ghost" onClick={exportCsv} disabled={!state.people.length} title="Elenco delle persone tavolo per tavolo, per Excel o Fogli Google">
              Esporta CSV
            </button>
            <button className="btn ghost" onClick={() => fileRef.current?.click()}>
              Importa
            </button>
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
            <button className="btn ghost" onClick={() => replaceAll(sampleState(), 'Sostituire tutto con i dati di esempio?')}>
              Esempio
            </button>
            <button className="btn ghost" onClick={() => replaceAll(emptyState(), 'Cancellare persone, menu e tavoli?', 'Svuota')}>
              Svuota
            </button>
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
      <OverlayHost />
    </PersonDragProvider>
  );
}
