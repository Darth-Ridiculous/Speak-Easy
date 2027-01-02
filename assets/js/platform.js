// What kind of device and browser this is, installing the app, and keeping its storage.
const ua = navigator.userAgent;

// iPads call themselves Macs; no Mac has a touch screen.
export const isIOS = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
export const isPhone = isIOS || /Android/.test(ua);
/** Browsers inside other apps cannot install anything. */
export const inOtherApp = /FBAN|FBAV|Instagram|Line\//.test(ua);

export const installed = () => navigator.standalone === true
  || window.matchMedia('(display-mode: standalone)').matches;

let prompt = null; // Chrome's offer to install, kept until the learner asks for it
const listeners = new Set();
window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  prompt = event;
  for (const listener of listeners) listener();
});

export const canPrompt = () => prompt !== null;
export function onPromptReady(listener) {
  listeners.clear(); // only the screen being shown cares
  listeners.add(listener);
}

/** Shows the browser's own install dialog. Resolves to true if the learner accepted. */
export async function promptInstall() {
  const event = prompt;
  prompt = null; // each offer works once
  if (!event) return false;
  await event.prompt();
  return (await event.userChoice).outcome === 'accepted';
}

let persisted = false;

/** Asks the browser not to clear progress when space runs low. */
export async function protectStorage() {
  try {
    persisted = await navigator.storage.persisted() || await navigator.storage.persist();
  } catch {
    persisted = false; // not supported here
  }
}

/** Safari clears sites that go unused for a week, whatever they ask for; installed apps are spared. */
export const atRisk = () => !installed() && (isIOS || !persisted);

/** Hands a file to the learner. Returns false if they closed the share sheet. */
export async function giveFile(text, name, type) {
  const file = new File([text], name, { type });
  if (installed() && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return true;
    } catch (error) {
      if (error.name === 'AbortError') return false;
    }
  }
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  return true;
}
