import { confirm } from '@ui-sdk/react/alert-dialog';
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from '@ui-sdk/react/menu';
import { OverlayHost } from '@ui-sdk/react/overlays';
import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { DotsIcon } from './components/DotsIcon';
import { EventSwitcher } from './components/EventSwitcher';
import { FloorPlan } from './components/FloorPlan';
import { Inspector } from './components/Inspector';
import { PrintView } from './components/PrintView';
import { Sidebar } from './components/Sidebar';
import { PersonDragProvider } from './drag';
import { sampleState } from './sample';
import { emptyState, uid, type Action } from './store';
import { seatingCsv } from './summary';
import type { Selection } from './types';
import { currentEvent, exportEvent, importEvent, loadWorkspace, readWorkspace, saveWorkspace, STORAGE_KEY, workspaceReducer } from './workspace';

export default function App() {
  const [workspace, dispatchWorkspace] = useReducer(workspaceReducer, undefined, loadWorkspace);
  const event = currentEvent(workspace);
  const { history } = event;
  const state = history.present;
  const dispatch = useCallback((a: Action) => dispatchWorkspace(a), []);
  const [selection, setSelection] = useState<Selection>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    // Subito: un salvataggio in ritardo potrebbe coprire quello di un'altra scheda.
    // Ciò che arriva da un'altra scheda non si riscrive, o le due si rimbalzerebbero dati vecchi.
    if (!workspace.synced) saveWorkspace(workspace);
  }, [workspace]);

  useEffect(() => {
    const sync = () => dispatchWorkspace({ type: 'sync', saved: readWorkspace() });
    const onStorage = (e: StorageEvent) => e.key === STORAGE_KEY && sync();
    // Una pagina ripresa con "indietro" non ha ricevuto i cambiamenti nel frattempo.
    const onPageShow = (e: PageTransitionEvent) => e.persisted && sync();
    window.addEventListener('storage', onStorage);
    window.addEventListener('pageshow', onPageShow);
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('pageshow', onPageShow);
    };
  }, []);

  // Passando a un altro evento non resta niente di selezionato (una copia ha gli stessi tavoli).
  useEffect(() => setSelection(null), [event.id]);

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
        dispatchWorkspace({ type: e.shiftKey ? 'redo' : 'undo' });
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        dispatchWorkspace({ type: 'redo' });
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
    const slug = event.name.trim().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'tavoli';
    a.download = `${slug}-${new Date().toISOString().slice(0, 10)}.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportJson = () => download(exportEvent(event), 'application/json', 'json');
  // Il BOM iniziale serve a Excel per leggere bene le lettere accentate.
  const exportCsv = () => download('\uFEFF' + seatingCsv(state), 'text/csv;charset=utf-8', 'csv');

  const importJson = async (file: File) => {
    try {
      dispatchWorkspace({ type: 'newEvent', id: uid(), ...importEvent(await file.text(), file.name) });
    } catch {
      alert('File non valido: serve un .json esportato da Tavolone.');
    }
  };

  const clearEvent = async () => {
    if (state.people.length || state.tables.length) {
      if (!(await confirm({ title: 'Cancellare persone, menu e tavoli di questo evento?', confirmLabel: 'Svuota', cancelLabel: 'Annulla' }))) return;
    }
    dispatch({ type: 'load', state: emptyState() });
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
            <span className="app-name">Tavolone</span>
          </h1>
          <EventSwitcher workspace={workspace} dispatch={dispatchWorkspace} />
          <div className="topbar-actions">
            <button className="icon-btn" onClick={() => dispatchWorkspace({ type: 'undo' })} disabled={!history.past.length} aria-label="Annulla" title="Annulla (⌘Z)">
              <svg viewBox="0 0 16 16" className="ico" aria-hidden="true">
                <path d="M5.5 2.5 2.5 5.5l3 3M2.5 5.5h7a4 4 0 0 1 0 8h-3" />
              </svg>
            </button>
            <button className="icon-btn" onClick={() => dispatchWorkspace({ type: 'redo' })} disabled={!history.future.length} aria-label="Ripeti" title="Ripeti (⇧⌘Z)">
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
                <MenuItem value="sample" onSelect={() => dispatchWorkspace({ type: 'newEvent', id: uid(), name: 'Esempio', state: sampleState() })}>
                  Carica esempio
                </MenuItem>
                {/* Senza void il menu resterebbe aperto ad aspettare la risposta alla conferma. */}
                <MenuItem value="clear" destructive onSelect={() => void clearEvent()}>
                  Svuota evento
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
        <Sidebar key={`Sidebar:${event.id}`} state={state} dispatch={dispatch} onLocate={(s) => setSelection(s)} />
        <FloorPlan key={`FloorPlan:${event.id}`} state={state} dispatch={dispatch} selection={validSelection} setSelection={setSelection} />
        <Inspector key={`Inspector:${event.id}`} state={state} dispatch={dispatch} selection={validSelection} setSelection={setSelection} />
      </div>
      <PrintView title={event.name} state={state} />
      <OverlayHost />
    </PersonDragProvider>
  );
}
