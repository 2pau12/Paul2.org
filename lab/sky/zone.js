// The large city of this device's time zone: a first guess where somebody is. Nobody is asked for it.
// the names some browsers still have for time zones that were renamed
const OLD = { Calcutta: 'Asia/Kolkata', Kiev: 'Europe/Kyiv', Katmandu: 'Asia/Kathmandu', Rangoon: 'Asia/Yangon', Saigon: 'Asia/Ho_Chi_Minh', Asmera: 'Africa/Asmara', Coral_Harbour: 'America/Atikokan', Godthab: 'America/Nuuk', Faeroe: 'Atlantic/Faroe', Enderbury: 'Pacific/Kanton', Ponape: 'Pacific/Pohnpei', Truk: 'Pacific/Chuuk' };
let found = null; // theme.js asks first, app.js a moment later
export const zoneCity = () => found || (found = look().then((z) => { if (!z) found = null; return z; })); // { lat, lon, town }, or null
async function look() {
  let z = ''; try { z = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch { return null; }
  const ask = () => fetch('data/zones.json').then((r) => r.json()), zones = await (window.zones || ask()).catch(ask).catch(() => ({})), last = z.split('/').pop();
  z = OLD[last] || [z, 'America/Argentina/' + last, 'America/Indiana/' + last, 'America/Kentucky/' + last].find((k) => zones[k]); const p = zones[z];
  return p ? { lat: p[0], lon: p[1], town: z.split('/').pop().replace(/_/g, ' ') } : null;
}
