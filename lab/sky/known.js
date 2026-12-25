// What else people type into the search of the map: things this site has a page for, and famous ones that no longer fly or are too far out for the map.
// Loaded when the search opens. The dates are from the official catalogue of everything that ever flew (celestrak.org/pub/satcat.csv). It has no spatula in it, but every piece lost at the station in 2006 and in 2023 is marked as burned up.
import { tr, locale, page } from './tongue.js';
import { far } from './words.js';

const on = (y, m, d) => new Date(Date.UTC(y, m - 1, d)).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
// The words of all languages stand together, written as tight() of search.js makes them: small, without accents and spaces.
const PAGES = [ // words, page (with a / where it is the same one for all languages), its name, one line about it
  ['pig|pigs|flyingpig|flyingpigs|whenpigsfly|schwein|schweine|wennschweinefliegen|wennschweinefliegenkonnen|varken|varkens|alsvarkensvliegen|wanneervarkensvliegen|cochon|cochons|quandlescochonsvoleront|porc|porci|porcul|candozburaporcul|candvorzburaporcii|candzboaraporcii', 'pigs', () => tr('When pigs fly'), () => tr('Turn all planes on the map into pigs')],
  ['beluga|belugas|belugaxl|whale|whaleplane|walflugzeug|walvis|baleine|balena', 'beluga', () => tr('Where is the Beluga?'), () => tr('The plane that looks like a whale, live on a map')],
  ['moon|mond|maan|lune|luna', 'moon', () => tr('The space station crosses the Moon'), () => tr('When and where you can see it near you')],
  ['eclipse|eclips|eclipsa|solareclipse|sonnenfinsternis|finsternis|zonsverduistering|verduistering|eclipsesolaire|eclipsadesoare', 'eclipse', () => tr('Solar eclipse on August 2, 2027'), () => tr('How much of the Sun disappears at your place')],
  ['astronaut|astronauts|astronauten|astronaute|astronautes|astronauti|cosmonaut|cosmonauts|kosmonaut|kosmonauten|ruimtevaarder|ruimtevaarders|raumfahrer|spationaute|spationautes', 'astronauts', () => tr('Who is in space right now?'), () => tr('Everybody on board the two space stations')],
  ['starlinktrain|starlinkzug|starlinktrein|trainstarlink|trenstarlink|lichterkette|rowoflights|stringoflights|lineoflights|lightsinarow|rijlichtjes|filedelumieres|sirdelumini', 'starlink', () => tr('A row of lights in the sky: was that Starlink?'), () => tr('When they flew over you, and when they come next')],
  ['rockets|raketen|raketten|fusee|fusees|racheta|rachete|launches|nextlaunch|nextrocket|rocketlaunch|rocketlaunches|raketenstart|raketenstarts|nachsterakete|raketlancering|lancering|volgenderaket|lancement|lancements|prochainefusee|lansare|lansari|urmatoarearacheta', 'rocket', () => tr('When is the next rocket launch?'), () => tr('Counted down in your own time, with every delay and the live video')],
  ['helicopter|helicopters|heli|hubschrauber|helikopter|helikopters|helicoptere|helicopteres|elicopter|elicoptere', 'helicopter', () => tr('What helicopter is flying over me right now?'), () => tr('Which one it is, how high it flies and which way to look')],
  ['planes|whatplane|whichplane|flugzeuge|welchesflugzeug|vliegtuigen|welkvliegtuig|avions|quelavion|avioane|ceavion', 'plane', () => tr('What plane is flying over me right now?'), () => tr('The airline, where it comes from and goes to, and which way to look')],
  ['ufo|ufos|ovni|ozn|light|lights|licht|lichter|lichten|lumiere|lumieres|lumina|lumini', 'light', () => tr('What was that light in the sky?'), () => tr('What flew over you in the last two hours, and how to tell it from a plane')],
  ['tv|tele|television|fernseher|televisie|televiseur|televizor|tablet', 'board/', () => tr('Oradaro board'), () => tr('Your planes on a TV or an old tablet: oradaro.com/board')],
  ['stars|sterne|sterren|etoiles|stele|constellations|sternbilder|sterrenbeelden|constelatii|planetarium|venus|mars|jupiter|saturn|saturnus|saturne|projector|beamer|projecteur|proiector', 'ceiling/', () => tr('The sky over your home, live'), () => tr('Planes, stars and satellites on a TV, a tablet or your ceiling: oradaro.com/ceiling')],
];
const GONE = [ // words, the year on its sign, name, what became of it, true: lost at the space station, which is shown below it
  ['suitsat|suitsat1|spacesuit|raumanzug|ruimtepak|combinaisonspatiale|costumspatial', 2006, () => 'SuitSat', () => tr('An empty spacesuit with a radio inside, pushed out of the space station. It burned up on {0}.', on(2006, 9, 7)), true],
  ['spatula|spatel|spatule|spatsat', 2006, () => tr('Spatula'), () => tr('An astronaut lost it on a spacewalk in July 2006. It burned up long ago.'), true],
  ['toolbag|toolkit|werkzeugtasche|gereedschapstas|sacaoutils|geantadescule', 2023, () => tr('Tool bag'), () => tr('Two were lost on spacewalks, in November 2008 and in November 2023. Both have burned up.'), true],
  ['sputnik|sputnik1|spoetnik|spoutnik', 1958, () => 'Sputnik 1', () => tr('The first satellite of all, launched on {0}. It burned up three months later.', on(1957, 10, 4))],
  ['mir|mirstation|raumstationmir|stationmir', 2001, () => 'Mir', () => tr('The Russian space station. It came down over the Pacific on {0}.', on(2001, 3, 23))],
  ['skylab', 1979, () => 'Skylab', () => tr('The first American space station. It came down on {0}, and some pieces hit Australia.', on(1979, 7, 11))],
  ['tiangong1', 2018, () => 'Tiangong-1', () => tr('The first Chinese space station. It came down over the Pacific on {0}.', on(2018, 4, 2))],
  ['spaceshuttle|shuttle|navettespatiale|navetaspatiala|raumfahre', 2011, () => tr('Space Shuttle'), () => tr('It flew for the last time on {0}.', on(2011, 7, 21))],
  ['concorde', 2003, () => 'Concorde', () => tr('It flew for the last time on {0}.', on(2003, 11, 26))],
  ['an225|antonov225|antonovan225|mriya|mrija', 2022, () => 'Antonov An-225', () => tr('There was only one of them, the heaviest plane ever built. It was destroyed in February 2022.')],
  ['starman|tesla|teslaroadster|roadster', 2018, () => 'Starman', () => tr("Elon Musk's old car, with a doll in a spacesuit. Since February 2018 it has been flying around the Sun, not around the Earth.")],
  ['jameswebb|webb|jwst|jameswebbtelescope|webbtelescope', 2021, () => 'James Webb', () => tr('It flies around the Sun, about {0} away from the Earth. That is too far out for this map.', far(15e5))],
  ['voyager|voyager1|voyager2', 1977, () => 'Voyager', () => tr('Voyager 1 and 2 have left all the planets behind. They are too far out for this map.')],
];

// q: what was typed, as tight() makes it. How well it fits: 0 it is called that, 1 it begins like that (five letters at least, or "star" would push away Starlink), 2 it stands in between ("where is the beluga")
export function known(q) {
  const fits = (words) => words.split('|').reduce((r, w) => Math.min(r, w === q ? 0 : q.length > 4 && w.startsWith(q) ? 1 : w.length > 5 && q.includes(w) ? 2 : 9), 9), out = [];
  for (const [words, id, name, sub] of PAGES) { const r = fits(words); if (r < 9) out.push({ r, id, href: id === 'pigs' ? '' : id.endsWith('/') ? id : page(id), name: name(), sub: sub() }); }
  for (const [words, year, name, sub, station] of GONE) { const r = fits(words); if (r < 9) out.push({ r, year, name: name(), sub: sub(), station }); }
  return out.sort((a, b) => a.r - b.r).slice(0, 2);
}
