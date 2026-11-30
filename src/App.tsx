import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { StationCanvas } from './components/canvas/StationCanvas';
import { ToastContainer } from './components/common/ToastContainer';
import { BlockPalette } from './components/layout/BlockPalette';
import { Header } from './components/layout/Header';
import { PropertiesInspector } from './components/layout/PropertiesInspector';
import { useCloudSync } from './hooks/useCloudSync';
import { useStationStore } from './store/useStationStore';

const SummaryModal = lazy(() =>
  import('./components/modals/SummaryModal').then((m) => ({
    default: m.SummaryModal,
  }))
);
const FuelSettingsModal = lazy(() =>
  import('./components/modals/FuelSettingsModal').then((m) => ({
    default: m.FuelSettingsModal,
  }))
);
const ShortcutsModal = lazy(() =>
  import('./components/modals/ShortcutsModal').then((m) => ({
    default: m.ShortcutsModal,
  }))
);
const AuditModal = lazy(() =>
  import('./components/modals/AuditModal').then((m) => ({
    default: m.AuditModal,
  }))
);
const ChangeHistoryModal = lazy(() =>
  import('./components/modals/ChangeHistoryModal').then((m) => ({
    default: m.ChangeHistoryModal,
  }))
);
const StationsLibraryModal = lazy(() =>
  import('./components/modals/StationsLibraryModal').then((m) => ({
    default: m.StationsLibraryModal,
  }))
);
const AuthModal = lazy(() =>
  import('./components/modals/AuthModal').then((m) => ({
    default: m.AuthModal,
  }))
);

export function App(): React.ReactElement {
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [fuelsOpen, setFuelsOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [auditOpen, setAuditOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyStationId, setHistoryStationId] = useState<string | null>(null);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);

  useCloudSync();

  const darkMode = useStationStore((s) => s.darkMode);
  const fieldMode = useStationStore((s) => s.fieldMode);

  // Sync Tailwind v4 `.dark` class on <html>
  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
  }, [darkMode]);

  const modalStateRef = useRef({
    summaryOpen,
    fuelsOpen,
    shortcutsOpen,
    auditOpen,
    historyOpen,
    libraryOpen,
    authOpen,
  });
  modalStateRef.current = {
    summaryOpen,
    fuelsOpen,
    shortcutsOpen,
    auditOpen,
    historyOpen,
    libraryOpen,
    authOpen,
  };

  const openSummary = useCallback(() => setSummaryOpen(true), []);
  const openFuels = useCallback(() => setFuelsOpen(true), []);
  const openShortcuts = useCallback(() => setShortcutsOpen(true), []);
  const openAudit = useCallback(() => setAuditOpen(true), []);
  const openHistory = useCallback((stationId?: string) => {
    setHistoryStationId(stationId ?? null);
    setHistoryOpen(true);
  }, []);
  const handleOpenActiveHistory = useCallback(() => {
    openHistory();
  }, [openHistory]);
  const openLibrary = useCallback(() => setLibraryOpen(true), []);
  const openAuth = useCallback(() => setAuthOpen(true), []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditingText =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if (isEditingText) return;

      const store = useStationStore.getState();
      const mod = e.ctrlKey || e.metaKey;

      if (e.key === 'Escape') {
        const m = modalStateRef.current;
        if (m.summaryOpen) setSummaryOpen(false);
        else if (m.fuelsOpen) setFuelsOpen(false);
        else if (m.shortcutsOpen) setShortcutsOpen(false);
        else if (m.auditOpen) setAuditOpen(false);
        else if (m.historyOpen) setHistoryOpen(false);
        else if (m.libraryOpen) setLibraryOpen(false);
        else if (m.authOpen) setAuthOpen(false);
        else store.selectEntity(null);
        return;
      }
      if (!mod && (e.key === '+' || e.key === '=')) {
        e.preventDefault();
        store.setViewport((p) => ({ ...p, zoom: Math.min(3, p.zoom + 0.15) }));
        return;
      }
      if (!mod && e.key === '-') {
        e.preventDefault();
        store.setViewport((p) => ({ ...p, zoom: Math.max(0.25, p.zoom - 0.15) }));
        return;
      }
      if (!mod && e.key === '0') {
        e.preventDefault();
        store.requestFitToScreen();
        return;
      }

      if (store.fieldMode) return;

      if (mod && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        store.undo();
        return;
      }
      if (
        (mod && e.key.toLowerCase() === 'y') ||
        (mod && e.shiftKey && e.key.toLowerCase() === 'z')
      ) {
        e.preventDefault();
        store.redo();
        return;
      }
      if (mod && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        store.duplicateSelected();
        return;
      }
      if (!mod && e.key.toLowerCase() === 'r') {
        e.preventDefault();
        store.rotateSelected(90);
        return;
      }
      if (!mod && e.key.toLowerCase() === 'l') {
        e.preventDefault();
        store.toggleLockSelected();
        return;
      }
      if (!mod && e.key.toLowerCase() === 'h') {
        e.preventDefault();
        store.setCanvasTool('pan');
        return;
      }
      if (!mod && e.key.toLowerCase() === 'v') {
        e.preventDefault();
        store.setCanvasTool('select');
        return;
      }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        store.deleteSelected();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <Header
        onOpenSummary={openSummary}
        onOpenFuels={openFuels}
        onOpenAudit={openAudit}
        onOpenHistory={handleOpenActiveHistory}
        onOpenLibrary={openLibrary}
        onOpenAuth={openAuth}
      />

      <main className="flex min-h-0 flex-1 overflow-hidden">
        {!fieldMode && <BlockPalette onOpenFuels={openFuels} />}
        <div className="relative min-w-0 flex-1 overflow-hidden">
          <StationCanvas onOpenShortcuts={openShortcuts} />
        </div>
        {!fieldMode && <PropertiesInspector />}
      </main>

      <Suspense fallback={null}>
        {summaryOpen ? (
          <SummaryModal
            open={summaryOpen}
            onClose={() => setSummaryOpen(false)}
          />
        ) : null}
        {fuelsOpen ? (
          <FuelSettingsModal
            open={fuelsOpen}
            onClose={() => setFuelsOpen(false)}
          />
        ) : null}
        {shortcutsOpen ? (
          <ShortcutsModal
            open={shortcutsOpen}
            onClose={() => setShortcutsOpen(false)}
          />
        ) : null}
        {auditOpen ? (
          <AuditModal open={auditOpen} onClose={() => setAuditOpen(false)} />
        ) : null}
        {historyOpen ? (
          <ChangeHistoryModal
            open={historyOpen}
            onClose={() => setHistoryOpen(false)}
            onOpenAuth={openAuth}
            initialStationId={historyStationId}
          />
        ) : null}
        {libraryOpen ? (
          <StationsLibraryModal
            open={libraryOpen}
            onClose={() => setLibraryOpen(false)}
            onOpenAuth={openAuth}
            onOpenHistory={openHistory}
          />
        ) : null}
        {authOpen ? (
          <AuthModal open={authOpen} onClose={() => setAuthOpen(false)} />
        ) : null}
      </Suspense>

      <ToastContainer />
    </div>
  );
}

export default App;
