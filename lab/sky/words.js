// Everything the page says about a thing in the sky. Facts only, in plain words.
import { wind, howHigh, norm360 } from './engine.js';

export const nf = (n, d = 0) => n.toLocaleString('en-GB', { maximumFractionDigits: d, minimumFractionDigits: 0 });
export const hm = (t) => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
export const day = (t, now = Date.now()) => {
  const a = new Date(t), b = new Date(now), k = Math.round((new Date(a.getFullYear(), a.getMonth(), a.getDate()) - new Date(b.getFullYear(), b.getMonth(), b.getDate())) / 864e5);
  if (k === 0) return a.getHours() >= 17 && b.getHours() < 24 ? 'tonight' : 'today';
  if (k === 1) return 'tomorrow'; if (k === -1) return 'yesterday';
  return a.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
};
export function far(km) {
  if (km < 10) return nf(km, 1) + ' km';
  if (km < 1000) return nf(Math.round(km)) + ' km';
  if (km < 1e6) return nf(Math.round(km / 100) * 100) + ' km';
  return nf(km / 1e6, km < 1e8 ? 1 : 0) + ' million km';
}
export function byLight(km) {
  const s = km / 299792.458;
  if (s < 90) return nf(s, 1) + ' seconds'; if (s < 7200) return nf(Math.round(s / 60)) + ' minutes';
  return nf(s / 3600, 1) + ' hours';
}
export const inTime = (ms) => {
  const m = Math.round(ms / 60000), h = Math.floor(m / 60), d = Math.floor(h / 24);
  if (m < 1) return 'now'; if (m < 60) return `in ${m} min`; if (h < 24) return `in ${h} h ${m % 60 ? (m % 60) + ' min' : ''}`.trim(); return `in ${d} ${d === 1 ? 'day' : 'days'}${h % 24 && d < 3 ? ` ${h % 24} h` : ''}`;
};
export const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
export const where = (r) => (r.alt >= 80 ? 'Straight up' : `${cap(wind(r.az))}, ${howHigh(r.alt).replace(' above the horizon', ' up')}`);
const ARROW = ['↑', '↗', '→', '↘', '↓', '↙', '←', '↖'];
export const arrow = (deg) => ARROW[Math.round(norm360(deg) / 45) % 8];

/* ---------- satellites ---------- */
const STAGE = [[/^SL-16/, 'Zenit'], [/^SL-14/, 'Tsyklon'], [/^SL-8/, 'Kosmos'], [/^SL-3/, 'Vostok'], [/^SL-4/, 'Soyuz'], [/^SL-6/, 'Molniya'], [/^SL-12/, 'Proton'], [/^CZ-/, 'Long March'], [/^H-2A/, 'H-IIA'], [/^ARIANE/, 'Ariane'], [/^DELTA/, 'Delta'], [/^ATLAS|CENTAUR/, 'Atlas'], [/^TITAN/, 'Titan'], [/^THOR/, 'Thor'], [/^GSLV/, 'GSLV'], [/^FALCON/, 'Falcon 9']];
const FLEET = [
  [/^STARLINK/, "One of SpaceX's internet satellites."], [/^ONEWEB/, 'One of the OneWeb internet satellites.'], [/^(KUIPER|LEO-|AMAZON)/, "One of Amazon's internet satellites."],
  [/^QIANFAN/, 'One of the Chinese Qianfan internet satellites.'], [/^HULIANWANG/, 'One of the Chinese Guowang internet satellites.'], [/^(SPACEMOBILE|BLUEBIRD)/, 'A satellite with a huge flat antenna, made to reach ordinary phones. One of the brightest up there.'],
  [/^NAVSTAR|^GPS/, 'A GPS satellite. Your phone may be using it right now to know where it is.'], [/GALILEO|^GSAT0/, 'A Galileo satellite, the European GPS. Your phone may be using it right now.'], [/^BEIDOU/, 'A BeiDou satellite, the Chinese GPS.'],
  [/^HST/, 'The Hubble Space Telescope, up there since 1990.'], [/^ISS|^POISK|^NAUKA/, 'The International Space Station. People have lived there without a break since November 2000.'], [/^CSS|TIANHE|WENTIAN|MENGTIAN/, 'Tiangong, the Chinese space station. People live on board.'],
  [/^(FLOCK|SKYSAT|PELICAN)/, 'It photographs the Earth, every day.'], [/^SENTINEL/, 'A European satellite that watches land, sea and air.'], [/^IRIDIUM/, 'It carries satellite phone calls.'], [/^ENVISAT/, 'A European satellite as big as a bus. It went silent in 2012 and nobody can steer it any more.'], [/^ACS3/, 'A NASA test of a solar sail: a sail pushed by sunlight.'],
];
const KIND_WORDS = { station: 'Part of a space station, or a ship visiting one.', internet: 'An internet satellite.', navigation: 'A navigation satellite.', weather: 'A weather satellite.', photos: 'It takes pictures of the Earth.', phone: 'It carries calls and messages.', tv: 'A television satellite. It stands still in the sky, always above the same place.', military: 'A government or military satellite. Not much is said about what it does.', science: 'A science satellite.', rocket: 'A used rocket stage that never came down.', other: 'A satellite.' };
export function satWords(name, kind, year) {
  const n = name.replace(/\s+/g, ' ').trim();
  if (/^ISS/.test(n)) return { title: 'Space station (ISS)', what: FLEET.find((f) => f[0].test('ISS'))[1] };
  if (/^CSS/.test(n)) return { title: 'Chinese space station', what: FLEET.find((f) => f[0].test('CSS'))[1] };
  if (/^HST/.test(n)) return { title: 'Hubble telescope', what: FLEET.find((f) => f[0].test('HST'))[1] };
  if (/ R\/B/.test(n)) { const s = STAGE.find((f) => f[0].test(n)); return { title: s ? `Old ${s[1]} rocket stage` : 'Old rocket stage', what: `Left over from a launch in ${year}. It has been circling the Earth ever since.` }; }
  const f = FLEET.find((q) => q[0].test(n));
  if (/^\d{4}-\d{3}[A-Z]*$/.test(n)) return { title: 'Satellite without a name', what: `It has been up there since ${n.slice(0, 4)}, and nobody has published what it is.` };
  const dtc = /\[DTC\]/.test(n), ob = n.match(/^(.*?) OBJECT ([A-Z]+)$/); if (ob) return { title: `New satellite ${ob[2]}`, what: `It came up with ${cap(ob[1].toLowerCase())} and has no public name yet.` };
  const nice = n.replace(/\s*\[(DTC|\+|-|P|S|B|D)\]/g, '').replace(/^STARLINK-/, 'Starlink ').replace(/^HULIANWANG DIGUI-/, 'Guowang ').replace(/^HULIANWANG JISHU SHIYAN /, 'Guowang test ').replace(/^ONEWEB-/, 'OneWeb ').replace(/^KUIPER-/, 'Kuiper ').replace(/^NAVSTAR (\d+).*/, 'GPS satellite $1').replace(/^COSMOS/, 'Kosmos').replace(/^SPACEMOBILE-/, 'BlueBird ');
  return { title: (/[a-z]/.test(nice) ? nice : cap(nice.toLowerCase()).replace(/\b([a-z])/g, (m, a, i) => (i ? a.toUpperCase() : a))).replace(/\(([A-Z]{4,})(?=[ )-])/g, (m, a) => '(' + cap(a.toLowerCase())), what: dtc ? "One of SpaceX's satellites that reach ordinary phones, where there is no mast." : f ? f[1] : KIND_WORDS[kind] || KIND_WORDS.other };
}
export const FLEETS = [[/^STARLINK/, 'Starlink'], [/^ONEWEB/, 'OneWeb'], [/^(KUIPER|LEO-|AMAZON)/, 'Amazon'], [/^QIANFAN/, 'Qianfan'], [/^HULIANWANG/, 'Guowang'], [/^(NAVSTAR|GPS|GSAT0|BEIDOU|IRNSS|NVS|QZS)|GLONASS|GALILEO|COSMOS \d+ \(7/, 'navigation'], [/ R\/B/, 'old rocket stages']];
// Rough brightness 1000 km away and half lit; smaller is brighter. Used only to say bright, average or faint.
export function satStd(name) {
  const T = [[/^ISS/, -1.8], [/^CSS/, -0.3], [/^SPACEMOBILE|^BLUEBIRD/, 1.2], [/^HST/, 2.2], [/^ACS3/, 2.4], [/^SL-16/, 2.9], [/^H-2A/, 3.3], [/^ARIANE 5/, 3.2], [/^(ENVISAT|TERRA|AQUA|MIDORI|OKEAN)/, 3.8], [/^CZ-/, 3.7], [/^(SL-14|SL-3|SL-4|ATLAS|TITAN|DELTA)/, 4.1], [/^SL-8/, 4.6]];
  const f = T.find((q) => q[0].test(name)); return f ? f[1] : 4.3;
}
export const howBright = (m) => (m < -1.5 ? 'very bright, hard to miss' : m < 0.8 ? 'bright' : m < 2.3 ? 'easy to see' : m < 3.6 ? 'a small point of light' : 'faint');

/* ---------- planes ---------- */
const TYPE = [[/^A19N|^A319/, 'Airbus A319'], [/^A20N/, 'Airbus A320neo'], [/^A320/, 'Airbus A320'], [/^A21N/, 'Airbus A321neo'], [/^A321/, 'Airbus A321'], [/^A318/, 'Airbus A318'], [/^BCS/, 'Airbus A220'], [/^A33/, 'Airbus A330'], [/^A34/, 'Airbus A340'], [/^A35/, 'Airbus A350'], [/^A38/, 'Airbus A380'], [/^A30|^A31/, 'Airbus A300'],
  [/^B3[789]M/, 'Boeing 737 MAX'], [/^B73/, 'Boeing 737'], [/^B74/, 'Boeing 747'], [/^B75/, 'Boeing 757'], [/^B76/, 'Boeing 767'], [/^B77/, 'Boeing 777'], [/^B78/, 'Boeing 787'], [/^(E17|E19|E75|E29|E13|E14)/, 'Embraer jet'], [/^CRJ/, 'Canadair jet'], [/^AT7/, 'ATR 72'], [/^AT4/, 'ATR 42'], [/^DH8/, 'Dash 8'], [/^C1[2-9]\d|^C172/, 'Cessna'], [/^(P28|PA)/, 'Piper'], [/^SR2/, 'Cirrus'], [/^C(25|5|6|7)\w/, 'Cessna Citation'], [/^GL(F|EX|5T|7T)/, 'business jet'], [/^(LJ|FA|F2TH|CL|E5|E55|HDJT)/, 'business jet'], [/^PC12/, 'Pilatus PC-12'], [/^BE/, 'Beechcraft'], [/^C130|^C30J/, 'Hercules transport plane'], [/^C17$/, 'C-17 transport plane'], [/^A400/, 'Airbus A400M transport plane'], [/^(EC|H1[2-7]|AS|R44|R22|B06|B47|A139|S76|S92)/, 'helicopter'], [/^GLID|^(AS|DG|LS|DISC|VENT)\d/, 'glider'], [/^BALL/, 'balloon']];
// the first three letters of a flight number say who flies; only codes that were checked
const LINE = { RYR: 'Ryanair', RUK: 'Ryanair', WZZ: 'Wizz Air', WMT: 'Wizz Air', WUK: 'Wizz Air', ROT: 'TAROM', HYS: 'HiSky', DLH: 'Lufthansa', BEL: 'Brussels Airlines', THY: 'Turkish Airlines', PGT: 'Pegasus', SXS: 'SunExpress', BAW: 'British Airways', AFR: 'Air France', KLM: 'KLM', EZY: 'easyJet', EJU: 'easyJet', EZS: 'easyJet', SWR: 'Swiss', AUA: 'Austrian', IBE: 'Iberia', VLG: 'Vueling', TAP: 'TAP', AEE: 'Aegean', LOT: 'LOT', SAS: 'SAS', FIN: 'Finnair', NOZ: 'Norwegian', NAX: 'Norwegian', NSZ: 'Norwegian', UAE: 'Emirates', QTR: 'Qatar Airways', ETD: 'Etihad', ETH: 'Ethiopian', UAL: 'United', DAL: 'Delta', AAL: 'American', ACA: 'Air Canada', SWA: 'Southwest', JBU: 'JetBlue', EWG: 'Eurowings', TVF: 'Transavia', TRA: 'Transavia', EIN: 'Aer Lingus', ICE: 'Icelandair', SIA: 'Singapore Airlines', CPA: 'Cathay Pacific', JAL: 'Japan Airlines', ANA: 'ANA', KAL: 'Korean Air', CCA: 'Air China', CES: 'China Eastern', CSN: 'China Southern', AIC: 'Air India', IGO: 'IndiGo', SVA: 'Saudia', ELY: 'El Al', AHY: 'Azerbaijan Airlines', KZR: 'Air Astana', MSR: 'EgyptAir', RAM: 'Royal Air Maroc', DAH: 'Air Algérie', FDX: 'FedEx', UPS: 'UPS', BCS: 'DHL', DHK: 'DHL', CLX: 'Cargolux', TFL: 'TUI', JAF: 'TUI', TOM: 'TUI', TUI: 'TUI', CFG: 'Condor', ITY: 'ITA Airways', AEA: 'Air Europa', QFA: 'Qantas', ANZ: 'Air New Zealand', CTN: 'Croatia Airlines', ASL: 'Air Serbia', LZB: 'Bulgaria Air', BTI: 'airBaltic', EXS: 'Jet2', GTI: 'Atlas Air', UZB: 'Uzbekistan Airways', AFL: 'Aeroflot', SBI: 'S7 Airlines', SDM: 'Rossiya', PBD: 'Pobeda', AUI: 'Ukraine International', BRU: 'Belavia', GEC: 'Lufthansa Cargo', BOX: 'AeroLogic', TAY: 'ASL Airlines Belgium', ABR: 'ASL Airlines Ireland', BCY: 'CityJet', LGL: 'Luxair', EDW: 'Edelweiss', OAW: 'Helvetic', NOS: 'Neos', DLA: 'Air Dolomiti', CLH: 'Lufthansa CityLine', LHX: 'Lufthansa City Airlines', OCN: 'Discover Airlines', EWE: 'Eurowings', BLX: 'TUI', ENT: 'Enter Air', VOE: 'Volotea', IBS: 'Iberia Express', ANE: 'Air Nostrum', SWT: 'Swiftair', WIF: 'Widerøe', DTR: 'DAT', LOG: 'Loganair', EFW: 'British Airways', CFE: 'British Airways', SHT: 'British Airways', VIR: 'Virgin Atlantic', MAY: 'Malta Air', KMM: 'KM Malta Airlines', CYP: 'Cyprus Airways', CAI: 'Corendon', CXI: 'Corendon', CND: 'Corendon', FHY: 'Freebird Airlines', TKJ: 'AJet', MNB: 'MNG Airlines', TWI: 'Tailwind Airlines', MEA: 'Middle East Airlines', RJA: 'Royal Jordanian', SYR: 'Syrian Air', IAW: 'Iraqi Airways', FDB: 'flydubai', ABY: 'Air Arabia', MAC: 'Air Arabia', AXB: 'Air India Express', GFA: 'Gulf Air', KAC: 'Kuwait Airways', JZR: 'Jazeera Airways', OMA: 'Oman Air', OMS: 'SalamAir', KNE: 'flynas', FAD: 'flyadeal', RXI: 'Riyadh Air', AIZ: 'Arkia', ISR: 'Israir', IRA: 'Iran Air', IRM: 'Mahan Air', PIA: 'Pakistan International', ALK: 'SriLankan', BBC: 'Biman Bangladesh', THA: 'Thai Airways', BKP: 'Bangkok Airways', HVN: 'Vietnam Airlines', VJC: 'VietJet', MAS: 'Malaysia Airlines', AXM: 'AirAsia', XAX: 'AirAsia X', MXD: 'Batik Air', GIA: 'Garuda Indonesia', LNI: 'Lion Air', PAL: 'Philippine Airlines', CEB: 'Cebu Pacific', TGW: 'Scoot', EVA: 'EVA Air', CAL: 'China Airlines', SJX: 'Starlux', CHH: 'Hainan Airlines', CSC: 'Sichuan Airlines', CXA: 'Xiamen Airlines', CQH: 'Spring Airlines', CSZ: 'Shenzhen Airlines', CDG: 'Shandong Airlines', DKH: 'Juneyao', CKK: 'China Cargo Airlines', CAO: 'Air China Cargo', CSS: 'SF Airlines', CRK: 'Hong Kong Airlines', HKE: 'HK Express', AAR: 'Asiana', JJA: 'Jeju Air', JNA: 'Jin Air', TWB: "T'way Air", ABL: 'Air Busan', APJ: 'Peach', SKY: 'Skymark', SFJ: 'StarFlyer', ADO: 'Air Do', MGL: 'MIAT Mongolian', VOZ: 'Virgin Australia', JST: 'Jetstar', RXA: 'Rex', FJI: 'Fiji Airways', ANG: 'Air Niugini', THT: 'Air Tahiti Nui', ACI: 'Aircalin', HAL: 'Hawaiian Airlines', ASA: 'Alaska Airlines', NKS: 'Spirit', FFT: 'Frontier', AAY: 'Allegiant', SCX: 'Sun Country', SKW: 'SkyWest', ENY: 'Envoy Air', RPA: 'Republic Airways', EDV: 'Endeavor Air', JIA: 'PSA Airlines', PDT: 'Piedmont', ASH: 'Mesa Airlines', GJS: 'GoJet', AWI: 'Air Wisconsin', MXY: 'Breeze', VXP: 'Avelo', WJA: 'WestJet', TSC: 'Air Transat', POE: 'Porter', FLE: 'Flair', JZA: 'Jazz', ROU: 'Air Canada Rouge', CJT: 'Cargojet', CKS: 'Kalitta Air', PAC: 'Polar Air Cargo', ABX: 'ABX Air', ATN: 'Air Transport International', NCR: 'National Airlines', WGN: 'Western Global', AMX: 'Aeroméxico', VOI: 'Volaris', VIV: 'Viva', CMP: 'Copa', AVA: 'Avianca', LAN: 'LATAM', TAM: 'LATAM', LPE: 'LATAM', GLO: 'GOL', AZU: 'Azul', ARG: 'Aerolíneas Argentinas', SKU: 'Sky Airline', JAT: 'JetSMART', BOV: 'Boliviana', CUB: 'Cubana', BWA: 'Caribbean Airlines', BHS: 'Bahamasair', KQA: 'Kenya Airways', SAA: 'South African', SFR: 'FlySafair', LNK: 'Airlink', RWD: 'RwandAir', UGD: 'Uganda Airlines', TAR: 'Tunisair', LBT: 'Nouvelair', DTA: 'TAAG', MAU: 'Air Mauritius', SEY: 'Air Seychelles', REU: 'Air Austral', FBU: 'French bee', CRL: 'Corsair', HOP: 'Air France', FWI: 'Air Caraïbes', SQC: 'Singapore Airlines Cargo', MPH: 'Martinair', SQP: 'SkyUp', SMR: 'Somon Air', AZG: 'Silk Way', AZQ: 'Silk Way', TGZ: 'Georgian Airways', NPT: 'West Atlantic', SWN: 'West Air Sweden', RZO: 'Azores Airlines', SAT: 'SATA Air Açores', NJE: 'NetJets', EJA: 'NetJets', VJT: 'VistaJet', LXJ: 'Flexjet', RCH: 'US Air Force', CNV: 'US Navy', RRR: 'Royal Air Force', GAF: 'German Air Force', BAF: 'Belgian Air Force', IAM: 'Italian Air Force', NAF: 'Dutch Air Force', PLF: 'Polish Air Force', ROF: 'Romanian Air Force', CFC: 'Canadian Air Force', QAZ: 'Qazaq Air', VSV: 'SCAT', FIE: 'FlyOne', FIA: 'FlyOne', TVS: 'Smartwings', TVP: 'Smartwings', TVQ: 'Smartwings', MSC: 'Air Cairo', NIA: 'Nile Air', FEG: 'FlyEgypt', GRL: 'Air Greenland', MMZ: 'euroAtlantic', HFY: 'Hi Fly', WFL: 'World2Fly', EVE: 'Iberojet', PVG: 'Privilege Style', LAV: 'AlbaStar', QXE: 'Horizon Air', CTV: 'Citilink', AWQ: 'Indonesia AirAsia', AIQ: 'Thai AirAsia', TLM: 'Thai Lion Air', NOK: 'Nok Air', LAO: 'Lao Airlines', RBA: 'Royal Brunei', DRK: 'Druk Air', RNA: 'Nepal Airlines', BHA: 'Buddha Air', SEJ: 'SpiceJet', AKJ: 'Akasa Air', ABQ: 'Airblue', LKE: 'Lucky Air', CBJ: 'Capital Airlines', GCR: 'Tianjin Airlines', OKA: 'Okay Airways', CUA: 'China United', CYZ: 'China Postal', HXA: 'China Express', DER: 'Deer Jet', HYM: 'HiSky' };
export function planeWords(p) {
  const t = TYPE.find((q) => q[0].test(p.type || '')), l = LINE[(p.flight || '').slice(0, 3)];
  const kind = { A7: 'helicopter', B1: 'glider', B2: 'balloon', A1: 'small plane' }[p.cat] || 'plane';
  const what = t ? t[1] : kind;
  return { title: l ? `${l} ${/^[a-z]/.test(what) ? what : what}` : cap(what), line: l || '', what, flight: (p.flight || p.reg || p.hex).trim() };
}
export function planeShape(p) {
  const t = p.type || '';
  if (p.cat === 'A7' || /^(EC|H1[2-7]|R44|R22|B06|A139|S76|S92)/.test(t)) return 'heli'; if (p.cat === 'B1') return 'glider'; if (p.cat === 'B2') return 'balloon';
  if (/^(A34|A38|B74|A124|C17|B52)/.test(t)) return 'jumbo'; if (/^(AT[47]|DH8|C130|C30J|SF34|JS|E120|SB20|A400|AN)/.test(t)) return 'prop'; if (p.cat === 'A1' || /^(C1[2-9]\d|P28|PA|SR2|DA4|DR4)/.test(t)) return 'light'; return 'jet';
}
