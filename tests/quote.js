// The quote of the day: first at launch, always on Home, and the choices in Settings.
const suite = require('./setup.js');

suite(async ({ btn, day, far, main, nav, ok, seed, shot, said }) => {
  const state = (id, quotes) => ({ ...seed(id, 60, far), quotes, installDismissed: true });
  const hash = (p) => p.evaluate(() => location.hash);
  const saved = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('speakeasy.v1')).quotes);
  const open = (name, learner, steps, o = {}) => shot(name, learner, steps, { quote: 1, pop: 1, ...o });

  await Promise.all([
    open('q-es', state('es'), async (p) => {
      ok((await hash(p)) === '#/quote', 'the quote opens the first launch of the day');
      await p.screenshot({ path: 'es.png' });
      const quote = p.locator('.hero .display');
      const spanish = await quote.innerText();
      ok((await quote.getAttribute('lang')) === 'es', 'it is in the language being learned');
      await quote.click();
      ok((await quote.getAttribute('lang')) === 'en' && (await quote.innerText()) !== spanish, 'tapping the quote shows English');
      await p.screenshot({ path: 'es-english.png', fullPage: true });
      await btn(p, 'Show in Spanish').click();
      ok((await quote.innerText()) === spanish, 'and the button goes back');
      await p.getByRole('button', { name: 'Listen to quote', exact: true }).click();
      ok((await said(p)).length === 1, 'it can be heard');
      await btn(p, 'Continue').click();
      ok((await hash(p)) === '#/pop', 'the pop quiz follows');
      ok((await saved(p)).shown === day(0), 'the day is saved');
    }),
    open('q-again', state('es', { shown: day(0) }), async (p) => {
      ok((await hash(p)) === '#/pop', 'the second launch of the day has no quote');
      await btn(p, /skip/i).click();
      await p.screenshot({ path: 'home.png', fullPage: true });
      await btn(p, /Quote of the day/).click();
      ok((await hash(p)) === '#/quote', 'Home opens it again');
      await btn(p, 'Go to Home').click();
      ok((await hash(p)) === '#/home', 'and returns Home');
    }),
    open('q-off', state('fr', { daily: false }), async (p) => {
      ok((await hash(p)) === '#/pop', 'no quote at launch when turned off');
      await nav(p, '#/settings/quotes');
      const box = (name) => p.getByRole('checkbox', { name });
      for (const name of ['Proverbs', 'Older authors', 'Zen teachers']) await box(name).uncheck();
      ok(await box('Stoic philosophers').isDisabled(), 'the last kind stays on');
      await p.screenshot({ path: 'settings.png', fullPage: true });
      await nav(p, '#/quote');
      ok(/Stoic philosopher/.test(await main(p)) && /This translation was made for/.test(await main(p)), 'only the chosen kind, marked as a translation');
      await p.screenshot({ path: 'fr-stoic.png', fullPage: true });
    }),
    open('q-new', { ...state('es'), progress: {} }, async (p) => {
      ok((await hash(p)) !== '#/quote', 'someone still setting up sees no quote');
    }),
    open('q-ru', state('ru'), (p) => p.screenshot({ path: 'ru.png', fullPage: true }), { w: 320, h: 568, dark: 1 }),
    open('q-ga-zen', state('ga', { off: ['proverb', 'author', 'stoic'] }), async (p) => {
      ok((await hash(p)) === '#/quote', 'a language without the chosen kind still has a quote');
    }),
    open('q-ga', state('ga'), async (p) => {
      ok(await p.locator('.hero .reading').isVisible(), 'Irish shows how it sounds');
      await p.screenshot({ path: 'ga.png', fullPage: true });
    }, { w: 320, h: 568 }),
  ]);
});
