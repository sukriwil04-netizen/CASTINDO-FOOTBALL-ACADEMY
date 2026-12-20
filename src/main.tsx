import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { ErrorBoundary } from './components/common/ErrorBoundary.tsx';
import { clearStaticAssetCachesOnly } from './utils/appUpdateEvaluator.ts';

const CHUNK_RELOAD_GUARD_KEY = 'cfa_chunk_reload_guard_v1';

function isChunkLoadFailureMessage(message: unknown): boolean {
  if (typeof message !== 'string') return false;
  return /Failed to fetch dynamically imported module|Loading chunk [\d]+ failed|ChunkLoadError|Importing a module script failed/i.test(
    message
  );
}

async function recoverFromStaleBundleOnce() {
  if (typeof window === 'undefined') return;
  try {
    const lastReloadAt = Number(window.sessionStorage.getItem(CHUNK_RELOAD_GUARD_KEY) || '0');
    const now = Date.now();
    if (now - lastReloadAt < 15000) {
      return;
    }
    window.sessionStorage.setItem(CHUNK_RELOAD_GUARD_KEY, String(now));
  } catch {
    // proceed even if sessionStorage is restricted
  }

  await clearStaticAssetCachesOnly();
  window.location.reload();
}

if (typeof window !== 'undefined') {
  window.addEventListener('vite:preloadError', (event: Event) => {
    event.preventDefault?.();
    void recoverFromStaleBundleOnce();
  });

  window.addEventListener('unhandledrejection', (event: PromiseRejectionEvent) => {
    const msg = event?.reason?.message || String(event?.reason || '');
    if (isChunkLoadFailureMessage(msg)) {
      event.preventDefault?.();
      void recoverFromStaleBundleOnce();
    }
  });
}

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);
