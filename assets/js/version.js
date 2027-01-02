// The version of the code running in this page, sent with every report. It is installed in the
// same cache as the other modules, so it names what actually ran, even while a newer service
// worker is taking over. sw.js cannot import a module and must change itself to be updated, so
// it repeats the number as SHELL_VERSION; scripts/check-version.mjs fails if the two differ.
export const APP_VERSION = 'v39';
