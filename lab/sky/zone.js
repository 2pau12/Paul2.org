// The large city of this device's time zone: a first guess where somebody is. Nobody is asked for it.
// the names some browsers still have for time zones that were renamed
const OLD = { Calcutta: 'Asia/Kolkata', Kiev: 'Europe/Kyiv', Katmandu: 'Asia/Kathmandu', Rangoon: 'Asia/Yangon', Saigon: 'Asia/Ho_Chi_Minh', Asmera: 'Africa/Asmara', Coral_Harbour: 'America/Atikokan', Godthab: 'America/Nuuk', Faeroe: 'Atlantic/Faroe', Enderbury: 'Pacific/Kanton', Ponape: 'Pacific/Pohnpei', Truk: 'Pacific/Chuuk' };
export async function zoneCity() { // { lat, lon, town }, or null
  let z = ''; try { z = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch { return null; }
  const zones = await fetch('data/zones.json').then((r) => r.json()).catch(() => ({})), last = z.split('/').pop();
  z = OLD[last] || [z, 'America/Argentina/' + last, 'America/Indiana/' + last, 'America/Kentucky/' + last].find((k) => zones[k]); const p = zones[z];
  return p ? { lat: p[0], lon: p[1], town: z.split('/').pop().replace(/_/g, ' ') } : null;
}
