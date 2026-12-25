// The page speaks five languages. Its English text stands in the code and is the key to the others, which come from tongues/de.js and so on.
// tools/tongues.mjs says which texts are missing there. theme.js picks the language, start.js fetches it.
// The board runs on old TVs and tablets, so this file and all others it loads do without the newest words of JavaScript: tools/tv.mjs says where one slipped in.
const LOCALE = { en: 'en-GB', de: 'de-DE', nl: 'nl-NL', fr: 'fr-FR', ro: 'ro-RO' }, home = typeof document === 'undefined' ? 'en' : document.documentElement.lang; // the satellites' worker has no page
export const lang = LOCALE[home] ? home : 'en', locale = LOCALE[lang];
const book = (lang !== 'en' && globalThis.book) || {}, rule = Intl.PluralRules ? new Intl.PluralRules(lang) : { select: (n) => (n === 1 ? 'one' : 'other') }, WHICH = { one: 0, few: 1 };
// What stands behind a # is for the translators only: the same English words can need others elsewhere
const find = (x) => { const y = book[x]; if (y !== undefined) return y; if (lang !== 'en' && globalThis.untold) globalThis.untold.add(x); return x.replace(/#.*/, ''); }; // untold: for the tests
export const number = (n, d = 0) => n.toLocaleString(locale, { maximumFractionDigits: d, minimumFractionDigits: 0 }).replace(/\u202f/g, '\u00a0');
// tr('{0} {0?plane is|planes are} over {1}', 3, 'you'): {0} is the first value. {0?one|more} goes by its number; in Romanian it has a third part, for 20 and more.
export const tr = (text, ...v) => find(text).replace(/\{(\d)(?:\?([^}]*)|\.(\w+))?\}/g, (_, i, choice, form) => {
  const x = v[i]; if (choice !== undefined) { const c = choice.split('|'), k = WHICH[rule.select(Math.abs(x))]; return c[Math.min(k === undefined ? 2 : k, c.length - 1)]; }
  return form ? x[form] : typeof x === 'number' ? number(x, x % 1 ? 1 : 0) : x;
});
// A word that changes with the sentence around it: 'south|in the south|from the south|to the south'. {0} in a text is the plain word, {0.in} the second form and so on
export const word = (text) => { const [a, b, c, d] = find(text).split('|'); return { in: b, from: c, to: d, toString: () => a }; };
// The same with pieces of the page in between: a list of texts and elements
export const mixed = (text, ...v) => find(text).split(/\{(\d)\}/).map((x, i) => (i % 2 ? v[+x] : x)).filter((x) => x !== '');
export const page = (name) => `${lang === 'en' ? '' : lang + '/'}${name}.html`; // the rules, the privacy page and the credits have a folder for each language
// Warsaw is Warschau in German. Names that are missing stay as they are. land: Naples is Neapel in Italy, but not in Florida; it can also come with the name, 'Naples|US'
export const town = (x, land) => { if (!x) return x; const [name, at = land] = x.split('|'), [own, of] = (book['@' + name] || '').split('|'); return own && (!at || !of || of === at) ? own : name; };
// 'over Rotterdam', but in French "d'Amsterdam" and 'du Havre'. l: the language, when it isn't that of the page
export const de = (x, l = lang) => (l !== 'fr' ? x : /^Le /.test(x) ? 'du ' + x.slice(3) : /^Les /.test(x) ? 'des ' + x.slice(4) : /^[aeiouàâäæéèêëîïôöœùûüı]/i.test(x) ? 'd’' + x : 'de ' + x);
export const named = (x) => String(x || '').split(', ').map((n) => town(n)).join(', '); // 'Jiuquan, China'
