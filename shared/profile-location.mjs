import { countryNames } from './country-names.mjs';

const key = value => value.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().trim();
const countryCodes = new Map(Object.entries(countryNames).flatMap(([code, names]) =>
  [code, ...names].map(name => [key(name), code])));
countryCodes.set('uk', 'GB');
countryCodes.set('usa', 'US');
countryCodes.set('kosovo', 'XK');

export function describeLocation(location) {
  if (!location) return { flag: '', label: '' };
  const code = countryCodes.get(key(location.country));
  const country = code && location.country.length === 2 ? countryNames[code]?.[0] ?? location.country : location.country;
  const label = [...new Set([location.city, location.region, country].map(part => part.trim()).filter(Boolean))].join(', ');
  const flag = code ? String.fromCodePoint(...Array.from(code, letter => 0x1f1e6 + letter.charCodeAt(0) - 65)) : '';
  return { flag, label };
}
