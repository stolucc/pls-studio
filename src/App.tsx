import { AnalysesWorkspace } from './components/analyses/AnalysesWorkspace';
import { useAnalyses } from './analyses/store';
import { DataWorkspace } from './components/DataViewer';
import { ReactFlowProvider } from '@xyflow/react';
import { useEffect, useState } from 'react';
import { startAutoCalculate } from './autoCalculate';
import { scheduleRWarmUp } from './rengine/warmup';
import { Canvas } from './components/Canvas';
import { DataPanel } from './components/DataPanel';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Inspector } from './components/Inspector';
import { ConfirmModal, Toasts } from './components/Overlays';
import { ResultsPanel } from './components/ResultsPanel';
import { RStatusPill } from './components/RStatusPill';
import { TopBar } from './components/TopBar';
import { Tour } from './components/tour/Tour';
import { EXAMPLES, HomeScreen } from './components/HomeScreen';
import { ValidationPage } from './components/validation/ValidationPage';
import { AuthDialog } from './components/cloud/AuthDialog';
import { useAuth } from './cloud/auth';
import { handleUrlParams } from './cloud/invites';
import './cloud/keep';
import { autosave, importCsv, migrateAutosave, openProject, saveProject } from './io';
import { useStore } from './store';
import { Lessons } from './lessons/Lessons';

function isTyping(e: KeyboardEvent) {
  const t = e.target as HTMLElement | null;
  return !!t && (t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName));
}

export default function App() {
  const [resultsHeight, setResultsHeight] = useState(320);
  const view = useStore((s) => s.view);
  const workspace = useStore((s) => s.workspace);
  const validationFocus = useStore((s) => s.validationFocus);
  const validationReturn = useStore((s) => s.validationReturn);
  const projectName = useStore((s) => s.projectName);

  useEffect(() => startAutoCalculate(), []);
  // R in the browser starts in the background once the app is idle, ready for the first calculation.
  useEffect(
    () => scheduleRWarmUp({ engineIsR: () => useStore.getState().settings.engine === 'r' }),
    [],
  );
  // The validation page has its own address (#validation), so that it can be linked to and bookmarked.
  useEffect(() => {
    const fromHash = () => {
      const s = useStore.getState();
      if (window.location.hash === '#validation' && s.view !== 'validation') s.openValidation();
      else if (window.location.hash !== '#validation' && s.view === 'validation')
        s.closeValidation();
    };
    fromHash();
    window.addEventListener('hashchange', fromHash);
    const unsub = useStore.subscribe((s, prev) => {
      if (s.view === prev.view) return;
      const url = new URL(window.location.href);
      url.hash = s.view === 'validation' ? 'validation' : '';
      if (url.href !== window.location.href)
        window.history.replaceState(window.history.state, '', url.href.replace(/#$/, ''));
    });
    return () => {
      window.removeEventListener('hashchange', fromHash);
      unsub();
    };
  }, []);

  useEffect(() => {
    void migrateAutosave();
    void useAuth.getState().refresh().then(handleUrlParams);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const unsub = useStore.subscribe((s, prev) => {
      if (
        s.model === prev.model &&
        s.settings === prev.settings &&
        s.data === prev.data &&
        s.projectName === prev.projectName
      )
        return;
      clearTimeout(timer);
      timer = setTimeout(() => void autosave(), 800);
    });
    // So is the analysis log (a change to it is an unsaved change).
    const unsubCards = useAnalyses.subscribe((s, prev) => {
      if (s.cards === prev.cards) return;
      useStore.setState({ dirty: true });
      clearTimeout(timer);
      timer = setTimeout(() => void autosave(), 800);
    });
    return () => {
      unsub();
      unsubCards();
      clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const s = useStore.getState();
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === 'o') {
        e.preventDefault();
        void openProject();
        return;
      }
      // Everything else is an editor shortcut.
      if (s.view !== 'editor') return;
      if (mod && e.key.toLowerCase() === 's') {
        e.preventDefault();
        saveProject();
        return;
      }
      if (mod && e.key === 'Enter') {
        e.preventDefault();
        void import('./analyses/calculate').then((m) =>
          m.calculateHere(e.shiftKey ? 'boot' : 'estimate'),
        );
        return;
      }
      if (isTyping(e)) return;
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) s.redo();
        else s.undo();
        return;
      }
      if (mod && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        s.redo();
        return;
      }
      // The rest act on the diagram.
      if (s.workspace !== 'model') return;
      if (
        (e.key === 'Delete' || e.key === 'Backspace') &&
        (s.selection.moderations?.length || s.selection.correlations?.length)
      ) {
        e.preventDefault();
        s.deleteItems([], [], s.selection.moderations ?? [], s.selection.correlations ?? []);
        return;
      }
      if (mod || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k === 'v') s.setTool('select');
      else if (k === 'c') s.setTool('construct');
      else if (k === 'p') s.setTool('connect');
      else if (k === 'r' && s.settings.method === 'cbsem') s.setTool('correlate');
      else if (k === 'escape') {
        s.setTool('select');
        s.setSelection({ nodes: [], edges: [] });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  if (view === 'validation') {
    return (
      <>
        <ValidationPage
          onBack={() => useStore.getState().closeValidation()}
          focus={validationFocus ?? undefined}
          backLabel={validationReturn === 'editor' ? `Back to “${projectName}”` : 'Home'}
          titles={Object.fromEntries(EXAMPLES.map((e) => [e.id, e.title]))}
        />
        <ConfirmModal />
        <Toasts />
        <RStatusPill />
        <Tour />
        <Lessons />
      </>
    );
  }

  if (view === 'home') {
    return (
      <>
        <HomeScreen />
        <AuthDialog />
        <ConfirmModal />
        <Toasts />
        <RStatusPill />
        <Tour />
        <Lessons />
      </>
    );
  }

  return (
    <ReactFlowProvider>
      <div className="app">
        <TopBar />
        <div className="workspace">
          <div className="data-col" inert={workspace === 'analyses'}>
            <DataPanel />
          </div>
          {/* The diagram stays mounted (and laid out) behind the Data tab, so switching back keeps its viewport. */}
          <main className="center" inert={workspace !== 'model'}>
            <ErrorBoundary area="the diagram">
              <Canvas onImport={() => void importCsv()} />
            </ErrorBoundary>
            <ErrorBoundary area="the results">
              <ResultsPanel height={resultsHeight} onResize={setResultsHeight} />
            </ErrorBoundary>
          </main>
          <div className="inspector-col" inert={workspace !== 'model'}>
            <ErrorBoundary area="the Inspector">
              <Inspector />
            </ErrorBoundary>
          </div>
          {workspace === 'data' && <DataWorkspace />}
          {workspace === 'analyses' && <AnalysesWorkspace />}
        </div>
      </div>
      <AuthDialog />
      <ConfirmModal />
      <Toasts />
      <RStatusPill />
      <Tour />
      <Lessons />
    </ReactFlowProvider>
  );
}
