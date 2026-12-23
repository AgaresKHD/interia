// Погода Open-Meteo: без ключа и регистрации. Город вводит сам пользователь, положение компьютера не определяется.
let get = (...a) => fetch(...a);
const setGet = (f) => { get = f; };
const json = async (u) => { const r = await get(u, { signal: AbortSignal.timeout(9000) }); if (!r.ok) throw new Error('код ' + r.status); return r.json(); };
const KIND = [[0, 'sun', 'Ясно'], [1, 'cloud-sun', 'Почти ясно'], [2, 'cloud-sun', 'Облачно с прояснениями'], [3, 'cloud', 'Пасмурно'], [48, 'fog', 'Туман'], [57, 'rain', 'Морось'], [67, 'rain', 'Дождь'], [77, 'snow', 'Снег'], [82, 'rain', 'Ливень'], [86, 'snow', 'Снегопад'], [99, 'storm', 'Гроза']];
function kind(code, day = true) {
  const [, icon, text] = KIND.find(([max]) => code <= max) || KIND.at(-1);
  return { icon: day ? icon : { sun: 'moon', 'cloud-sun': 'cloud-moon' }[icon] || icon, text };
}
async function findCity(name) {
  const j = await json('https://geocoding-api.open-meteo.com/v1/search?' + new URLSearchParams({ name, count: 1, language: 'ru' })), c = j.results?.[0];
  return c ? { name: c.name, lat: c.latitude, lon: c.longitude } : null;
}
let kept = {};
async function weather(place) {
  const key = place.lat + ',' + place.lon;
  if (kept.key === key && Date.now() - kept.at < 18e5) return kept.v;
  const j = await json('https://api.open-meteo.com/v1/forecast?' + new URLSearchParams({ latitude: place.lat, longitude: place.lon, current: 'temperature_2m,apparent_temperature,weather_code,is_day,wind_speed_10m', daily: 'weather_code,temperature_2m_max,temperature_2m_min', wind_speed_unit: 'ms', timezone: 'auto', forecast_days: 4 }));
  const c = j.current, v = {
    t: Math.round(c.temperature_2m), feels: Math.round(c.apparent_temperature), wind: Math.round(c.wind_speed_10m), ...kind(c.weather_code, !!c.is_day),
    days: j.daily.time.slice(1).map((d, i) => ({ day: new Date(d + 'T12:00').toLocaleDateString('ru', { weekday: 'short' }), max: Math.round(j.daily.temperature_2m_max[i + 1]), min: Math.round(j.daily.temperature_2m_min[i + 1]), ...kind(j.daily.weather_code[i + 1]) })),
  };
  kept = { key, at: Date.now(), v }; return v;
}
module.exports = { weather, findCity, kind, setGet };
