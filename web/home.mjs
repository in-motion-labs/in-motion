import { initMetrics } from './metrics.mjs';
import { initDialogs } from './dialogs.mjs';

if (!document.documentElement.hidden) {
  initDialogs();
  initMetrics();
}
