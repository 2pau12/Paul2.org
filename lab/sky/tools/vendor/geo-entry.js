import g from 'geomagnetism';
export function declination(lat, lon, date) { return g.model(date, { allowOutOfBoundsModel: true }).point([lat, lon]).decl; }
