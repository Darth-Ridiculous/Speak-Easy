import { start } from './views/app.js';
import { warmCache } from './packs.js';

// The app works without a service worker; it only adds offline support.
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.addEventListener('controllerchange', warmCache);
  navigator.serviceWorker.register('./sw.js').catch((error) => console.warn(error));
}

start();
