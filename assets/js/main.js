import { start } from './views/app.js';
import { warmCache } from './packs.js';
import { sendReports } from './report.js';
import { countToday, sendCounts } from './count.js';
import { startTimer } from './timer.js';
import { watchForFailures } from './views/crash.js';

watchForFailures();

// The app works without a service worker; it only adds offline support.
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.addEventListener('controllerchange', warmCache);
  navigator.serviceWorker.register('./sw.js').catch((error) => console.warn(error));
}

start();
startTimer();

// Reports and counts made without internet go out when it is back.
window.addEventListener('online', () => { sendReports(); sendCounts(); });
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  sendReports();
  countToday();
});
sendReports();
countToday();
