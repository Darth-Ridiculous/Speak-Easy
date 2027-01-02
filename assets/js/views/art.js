// Drawings for tiles and tabs, in the colour of the language being learned.
const NS = 'http://www.w3.org/2000/svg';

// Each shape is [class, path]. Fills: a = accent, s = soft accent, i = ink, p = page.
// Lines: la = accent, li = ink, lp = page.
const ART = {
  speak: [['s', 'M14 12h68a8 8 0 0 1 8 8v44a8 8 0 0 1-8 8H42L26 88V72H14a8 8 0 0 1-8-8V20a8 8 0 0 1 8-8z'],
    ['a', 'M39 30a9 9 0 0 1 18 0v12a9 9 0 0 1-18 0z'], ['li', 'M32 41a16 16 0 0 0 32 0M48 57v8']],
  talks: [['s', 'M12 8h46a8 8 0 0 1 8 8v28a8 8 0 0 1-8 8H32L18 66V52h-6a8 8 0 0 1-8-8V16a8 8 0 0 1 8-8z'],
    ['a', 'M44 36h40a8 8 0 0 1 8 8v24a8 8 0 0 1-8 8h-4v14L66 76H44a8 8 0 0 1-8-8V44a8 8 0 0 1 8-8z'],
    ['li', 'M18 22h34'], ['lp', 'M50 51h28M50 62h18']],
  test: [['s', 'M20 6h42l18 18v60a6 6 0 0 1-6 6H20a6 6 0 0 1-6-6V12a6 6 0 0 1 6-6z'], ['a', 'M62 6l18 18H62z'],
    ['li', 'M26 32h22M26 46h42'], ['la', 'M28 66l12 11 24-22']],
  listen: [['s', 'M48 10a38 38 0 1 0 0 76 38 38 0 0 0 0-76z'], ['li', 'M22 56V46a26 26 0 0 1 52 0v10'],
    ['a', 'M14 54a6 6 0 0 1 6-6h10v28H20a6 6 0 0 1-6-6zM66 48h10a6 6 0 0 1 6 6v16a6 6 0 0 1-6 6H66z']],
  stories: [['a', 'M6 20h84v62H6z'], ['s', 'M10 14c14-4 28-2 38 6v56c-10-8-24-10-38-6z'],
    ['p', 'M86 14c-14-4-28-2-38 6v56c10-8 24-10 38-6z'], ['li', 'M19 30c8-1 14 0 20 3M19 44c8-1 14 0 20 3M77 30c-8-1-14 0-20 3M77 44c-8-1-14 0-20 3']],
  learn: [['a', 'M26 8h54a6 6 0 0 1 6 6v52a6 6 0 0 1-6 6H26z'], ['s', 'M14 22h52a6 6 0 0 1 6 6v54a6 6 0 0 1-6 6H14a6 6 0 0 1-6-6V28a6 6 0 0 1 6-6z'],
    ['li', 'M40 41v28M26 55h28']],
  own: [['s', 'M12 8h56v80H12z'], ['li', 'M24 28h30M24 44h20'], ['a', 'M78 22l12 12-36 36-16 4 4-16z'], ['lp', 'M70 32l10 10']],
  expressions: [['a', 'M14 12h68a8 8 0 0 1 8 8v44a8 8 0 0 1-8 8H70v16L54 72H14a8 8 0 0 1-8-8V20a8 8 0 0 1 8-8z'],
    ['p', 'M24 30h18v14c0 8-5 13-13 14v-7c4-1 6-3 6-7H24zM53 30h18v14c0 8-5 13-13 14v-7c4-1 6-3 6-7H53z']],
  tricky: [['s', 'M48 6l42 42-42 42L6 48z'], ['la', 'M36 38c0-16 25-15 25 0 0 10-13 9-13 20'], ['i', 'M48 65a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9z']],
  verbs: [['s', 'M48 8a40 40 0 1 0 0 80 40 40 0 0 0 0-80z'], ['la', 'M25 45a24 24 0 0 1 41-13'], ['a', 'M73 20v20H53z'],
    ['li', 'M71 51a24 24 0 0 1-41 13'], ['i', 'M23 76V56h20z']],
  alphabet: [['a', 'M8 8h50v50H8z'], ['s', 'M38 38h50v50H38z'], ['lp', 'M21 48l12-30 12 30M25 39h16'],
    ['li', 'M73 58v20M73 68a9 9 0 1 1-18 0 9 9 0 0 1 18 0z']],
  topics: [['i', 'M44 6h8v84h-8z'], ['a', 'M18 14h56l14 12-14 12H18z'], ['s', 'M78 44H24L10 56l14 12h54z']],
  weak: [['s', 'M6 68h24v20H6z'], ['s', 'M36 50h24v38H36z'], ['a', 'M66 30h24v58H66z'], ['li', 'M10 50L50 14M32 12h20v20']],
  progress: [['s', 'M8 54h20v34H8z'], ['a', 'M38 34h20v54H38z'], ['i', 'M68 10h20v78H68z']],
  chain: [['la', 'M22 32h22a16 16 0 0 1 0 32H22a16 16 0 0 1 0-32z'], ['li', 'M52 32h22a16 16 0 0 1 0 32H52a16 16 0 0 1 0-32z'],
    ['la', 'M44 32a16 16 0 0 1 16 16']],
  match: [['a', 'M6 10h38v16a9 9 0 1 1 0 18v16H6z'], ['s', 'M52 36h38v50H52V70a9 9 0 1 0 0-18z'], ['lp', 'M15 24h16M15 36h10'], ['li', 'M68 64h13M68 75h13']],
  builder: [['s', 'M4 60h40v28H4z'], ['i', 'M50 60h16v28H50z'], ['s', 'M72 60h20v28H72z'], ['a', 'M36 10l38 8-5 26-38-8z'], ['lp', 'M43 23l20 4'], ['li', 'M12 74h22M78 74h8']],
  ears: [['s', 'M48 8a40 40 0 1 0 0 80 40 40 0 0 0 0-80z'], ['a', 'M20 38h12l16-14v48L32 58H20z'], ['li', 'M58 38a14 14 0 0 1 0 20M67 28a28 28 0 0 1 0 40']],
  tune: [['i', 'M48 6a42 42 0 1 0 0 84 42 42 0 0 0 0-84z'], ['a', 'M48 29a19 19 0 1 0 0 38 19 19 0 0 0 0-38z'],
    ['p', 'M48 43a5 5 0 1 0 0 10 5 5 0 0 0 0-10z'], ['lp', 'M17 42a32 32 0 0 1 19-23M79 54a32 32 0 0 1-19 23']],
  words: [['s', 'M12 8h72v80H12z'], ['la', 'M42 62V28l24-6v34'], ['a', 'M34 53a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM58 47a9 9 0 1 0 0 18 9 9 0 0 0 0-18z']],
};

const ICONS = {
  home: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z',
  practice: 'M4 20l1-5L16 4l4 4L9 19zM13 7l4 4',
  games: 'M4 4h7v7H4zM13 13h7v7h-7zM16.5 3.5l4 4-4 4-4-4zM7.5 13a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z',
  songs: 'M9 18V6l11-2v12M6.5 15.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zM17.5 13.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z',
  progress: 'M5 20v-6M12 20V9M19 20V4',
};

function svg(size, attrs, paths) {
  const node = document.createElementNS(NS, 'svg');
  node.setAttribute('viewBox', `0 0 ${size} ${size}`);
  node.setAttribute('aria-hidden', 'true');
  node.setAttribute('class', attrs);
  for (const [name, d] of paths) {
    const path = document.createElementNS(NS, 'path');
    if (name) path.setAttribute('class', name);
    path.setAttribute('d', d);
    node.append(path);
  }
  return node;
}

export const art = (name) => svg(96, 'art', ART[name]);
export const tabIcon = (name) => svg(24, 'tab-icon', [['', ICONS[name]]]);
