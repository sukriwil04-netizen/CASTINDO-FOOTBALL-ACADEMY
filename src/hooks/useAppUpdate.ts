import { useAppUpdateContext } from '../context/AppUpdateContext.tsx';
import { APP_VERSION_PUBLISHED_EVENT } from '../utils/appUpdateEvaluator.ts';

export { APP_VERSION_PUBLISHED_EVENT };

/**
 * Thin consumer hook backed by the single app-level <AppUpdateProvider>.
 * Ensures PWAStatusBanner and AppUpdateManagementCard share one Service Worker
 * registration, one polling interval, and synchronized update state.
 */
export function useAppUpdate() {
  return useAppUpdateContext();
}
