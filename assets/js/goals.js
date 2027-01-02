// Why someone is learning, and what that puts first once the basics are known.

/** Topics a pack does not have are left out. An empty list keeps the usual order. */
export const GOALS = [
  { id: 'travel', label: 'Travel', about: 'Getting around, food and places to stay', topics: ['travel', 'food'] },
  { id: 'family', label: 'Talk with family or a partner', about: 'People, feelings and home life', topics: ['people', 'feelings', 'home'] },
  { id: 'live', label: 'Live there', about: 'Home, errands, health and daily life', topics: ['home', 'food', 'health', 'travel'] },
  { id: 'work', label: 'Work or study', about: 'Jobs, school, dates and times', topics: ['work', 'time'] },
  { id: 'culture', label: 'Enjoy shows, music and books', about: 'People, feelings and description', topics: ['feelings', 'people', 'describing'] },
  { id: 'any', label: 'Just curious', about: 'The most useful words first', topics: [] },
];

export const goalOf = (progress) => GOALS.find((g) => g.id === progress.goal) || null;
export const goalTopics = (pack, progress) => (goalOf(progress)?.topics || [])
  .map((id) => pack.topics.find((t) => t.id === id)).filter(Boolean);

/** The words everyone starts with: no goal is reachable without them. */
export const coreCards = (pack) => pack.cards.slice(0, pack.bandSize);

/** New words a day, and roughly how long that takes once reviews build up. */
export const PACES = [
  { quota: 3, label: 'About 5 minutes a day', about: '3 new words' },
  { quota: 5, label: 'About 10 minutes a day', about: '5 new words' },
  { quota: 10, label: 'About 15 minutes a day', about: '10 new words' },
];
