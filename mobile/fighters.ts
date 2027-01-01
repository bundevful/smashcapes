import type { GameKey } from '../shared/games.mjs';
import { meleeArtwork } from './melee-art';
import { pplusArtwork } from './pplus-art';
import { roa2Artwork } from './roa2-art';
import type { ImageSourcePropType } from 'react-native';

type Artwork = { portrait: ImageSourcePropType; stock: ImageSourcePropType };

const roster: Record<string, Artwork> = {
  banjo_and_kazooie: { portrait: require('./assets/roster/banjo_and_kazooie-portrait.webp'), stock: require('./assets/roster/banjo_and_kazooie-stock.webp') },
  bayonetta: { portrait: require('./assets/roster/bayonetta-portrait.webp'), stock: require('./assets/roster/bayonetta-stock.webp') },
  bowser: { portrait: require('./assets/roster/bowser-portrait.webp'), stock: require('./assets/roster/bowser-stock.webp') },
  bowser_jr: { portrait: require('./assets/roster/bowser_jr-portrait.webp'), stock: require('./assets/roster/bowser_jr-stock.webp') },
  byleth: { portrait: require('./assets/roster/byleth-portrait.webp'), stock: require('./assets/roster/byleth-stock.webp') },
  captain_falcon: { portrait: require('./assets/roster/captain_falcon-portrait.webp'), stock: require('./assets/roster/captain_falcon-stock.webp') },
  charizard: { portrait: require('./assets/roster/charizard-portrait.webp'), stock: require('./assets/roster/charizard-stock.webp') },
  chrom: { portrait: require('./assets/roster/chrom-portrait.webp'), stock: require('./assets/roster/chrom-stock.webp') },
  cloud: { portrait: require('./assets/roster/cloud-portrait.webp'), stock: require('./assets/roster/cloud-stock.webp') },
  corrin: { portrait: require('./assets/roster/corrin-portrait.webp'), stock: require('./assets/roster/corrin-stock.webp') },
  daisy: { portrait: require('./assets/roster/daisy-portrait.webp'), stock: require('./assets/roster/daisy-stock.webp') },
  dark_pit: { portrait: require('./assets/roster/dark_pit-portrait.webp'), stock: require('./assets/roster/dark_pit-stock.webp') },
  dark_samus: { portrait: require('./assets/roster/dark_samus-portrait.webp'), stock: require('./assets/roster/dark_samus-stock.webp') },
  diddy_kong: { portrait: require('./assets/roster/diddy_kong-portrait.webp'), stock: require('./assets/roster/diddy_kong-stock.webp') },
  donkey_kong: { portrait: require('./assets/roster/donkey_kong-portrait.webp'), stock: require('./assets/roster/donkey_kong-stock.webp') },
  dr_mario: { portrait: require('./assets/roster/dr_mario-portrait.webp'), stock: require('./assets/roster/dr_mario-stock.webp') },
  duck_hunt: { portrait: require('./assets/roster/duck_hunt-portrait.webp'), stock: require('./assets/roster/duck_hunt-stock.webp') },
  falco: { portrait: require('./assets/roster/falco-portrait.webp'), stock: require('./assets/roster/falco-stock.webp') },
  fox: { portrait: require('./assets/roster/fox-portrait.webp'), stock: require('./assets/roster/fox-stock.webp') },
  ganondorf: { portrait: require('./assets/roster/ganondorf-portrait.webp'), stock: require('./assets/roster/ganondorf-stock.webp') },
  greninja: { portrait: require('./assets/roster/greninja-portrait.webp'), stock: require('./assets/roster/greninja-stock.webp') },
  hero: { portrait: require('./assets/roster/hero-portrait.webp'), stock: require('./assets/roster/hero-stock.webp') },
  ice_climbers: { portrait: require('./assets/roster/ice_climbers-portrait.webp'), stock: require('./assets/roster/ice_climbers-stock.webp') },
  ike: { portrait: require('./assets/roster/ike-portrait.webp'), stock: require('./assets/roster/ike-stock.webp') },
  incineroar: { portrait: require('./assets/roster/incineroar-portrait.webp'), stock: require('./assets/roster/incineroar-stock.webp') },
  inkling: { portrait: require('./assets/roster/inkling-portrait.webp'), stock: require('./assets/roster/inkling-stock.webp') },
  isabelle: { portrait: require('./assets/roster/isabelle-portrait.webp'), stock: require('./assets/roster/isabelle-stock.webp') },
  ivysaur: { portrait: require('./assets/roster/ivysaur-portrait.webp'), stock: require('./assets/roster/ivysaur-stock.webp') },
  jigglypuff: { portrait: require('./assets/roster/jigglypuff-portrait.webp'), stock: require('./assets/roster/jigglypuff-stock.webp') },
  joker: { portrait: require('./assets/roster/joker-portrait.webp'), stock: require('./assets/roster/joker-stock.webp') },
  kazuya_mishima: { portrait: require('./assets/roster/kazuya_mishima-portrait.webp'), stock: require('./assets/roster/kazuya_mishima-stock.webp') },
  ken: { portrait: require('./assets/roster/ken-portrait.webp'), stock: require('./assets/roster/ken-stock.webp') },
  king_dedede: { portrait: require('./assets/roster/king_dedede-portrait.webp'), stock: require('./assets/roster/king_dedede-stock.webp') },
  king_k_rool: { portrait: require('./assets/roster/king_k_rool-portrait.webp'), stock: require('./assets/roster/king_k_rool-stock.webp') },
  kirby: { portrait: require('./assets/roster/kirby-portrait.webp'), stock: require('./assets/roster/kirby-stock.webp') },
  link: { portrait: require('./assets/roster/link-portrait.webp'), stock: require('./assets/roster/link-stock.webp') },
  little_mac: { portrait: require('./assets/roster/little_mac-portrait.webp'), stock: require('./assets/roster/little_mac-stock.webp') },
  lucario: { portrait: require('./assets/roster/lucario-portrait.webp'), stock: require('./assets/roster/lucario-stock.webp') },
  lucas: { portrait: require('./assets/roster/lucas-portrait.webp'), stock: require('./assets/roster/lucas-stock.webp') },
  lucina: { portrait: require('./assets/roster/lucina-portrait.webp'), stock: require('./assets/roster/lucina-stock.webp') },
  luigi: { portrait: require('./assets/roster/luigi-portrait.webp'), stock: require('./assets/roster/luigi-stock.webp') },
  mario: { portrait: require('./assets/roster/mario-portrait.webp'), stock: require('./assets/roster/mario-stock.webp') },
  marth: { portrait: require('./assets/roster/marth-portrait.webp'), stock: require('./assets/roster/marth-stock.webp') },
  mega_man: { portrait: require('./assets/roster/mega_man-portrait.webp'), stock: require('./assets/roster/mega_man-stock.webp') },
  meta_knight: { portrait: require('./assets/roster/meta_knight-portrait.webp'), stock: require('./assets/roster/meta_knight-stock.webp') },
  mewtwo: { portrait: require('./assets/roster/mewtwo-portrait.webp'), stock: require('./assets/roster/mewtwo-stock.webp') },
  mii_brawler: { portrait: require('./assets/roster/mii_brawler-portrait.webp'), stock: require('./assets/roster/mii_brawler-stock.webp') },
  mii_gunner: { portrait: require('./assets/roster/mii_gunner-portrait.webp'), stock: require('./assets/roster/mii_gunner-stock.webp') },
  mii_swordfighter: { portrait: require('./assets/roster/mii_swordfighter-portrait.webp'), stock: require('./assets/roster/mii_swordfighter-stock.webp') },
  min_min: { portrait: require('./assets/roster/min_min-portrait.webp'), stock: require('./assets/roster/min_min-stock.webp') },
  mr_game_and_watch: { portrait: require('./assets/roster/mr_game_and_watch-portrait.webp'), stock: require('./assets/roster/mr_game_and_watch-stock.webp') },
  mythra: { portrait: require('./assets/roster/mythra-portrait.webp'), stock: require('./assets/roster/mythra-stock.webp') },
  ness: { portrait: require('./assets/roster/ness-portrait.webp'), stock: require('./assets/roster/ness-stock.webp') },
  olimar: { portrait: require('./assets/roster/olimar-portrait.webp'), stock: require('./assets/roster/olimar-stock.webp') },
  pac_man: { portrait: require('./assets/roster/pac_man-portrait.webp'), stock: require('./assets/roster/pac_man-stock.webp') },
  palutena: { portrait: require('./assets/roster/palutena-portrait.webp'), stock: require('./assets/roster/palutena-stock.webp') },
  peach: { portrait: require('./assets/roster/peach-portrait.webp'), stock: require('./assets/roster/peach-stock.webp') },
  pichu: { portrait: require('./assets/roster/pichu-portrait.webp'), stock: require('./assets/roster/pichu-stock.webp') },
  pikachu: { portrait: require('./assets/roster/pikachu-portrait.webp'), stock: require('./assets/roster/pikachu-stock.webp') },
  piranha_plant: { portrait: require('./assets/roster/piranha_plant-portrait.webp'), stock: require('./assets/roster/piranha_plant-stock.webp') },
  pit: { portrait: require('./assets/roster/pit-portrait.webp'), stock: require('./assets/roster/pit-stock.webp') },
  pokemon_trainer: { portrait: require('./assets/roster/pokemon_trainer-portrait.webp'), stock: require('./assets/roster/pokemon_trainer-stock.webp') },
  pyra: { portrait: require('./assets/roster/pyra-portrait.webp'), stock: require('./assets/roster/pyra-stock.webp') },
  pyra_and_mythra: { portrait: require('./assets/roster/pyra_and_mythra-portrait.webp'), stock: require('./assets/roster/pyra_and_mythra-stock.webp') },
  richter: { portrait: require('./assets/roster/richter-portrait.webp'), stock: require('./assets/roster/richter-stock.webp') },
  ridley: { portrait: require('./assets/roster/ridley-portrait.webp'), stock: require('./assets/roster/ridley-stock.webp') },
  rob: { portrait: require('./assets/roster/rob-portrait.webp'), stock: require('./assets/roster/rob-stock.webp') },
  robin: { portrait: require('./assets/roster/robin-portrait.webp'), stock: require('./assets/roster/robin-stock.webp') },
  rosalina_and_luma: { portrait: require('./assets/roster/rosalina_and_luma-portrait.webp'), stock: require('./assets/roster/rosalina_and_luma-stock.webp') },
  roy: { portrait: require('./assets/roster/roy-portrait.webp'), stock: require('./assets/roster/roy-stock.webp') },
  ryu: { portrait: require('./assets/roster/ryu-portrait.webp'), stock: require('./assets/roster/ryu-stock.webp') },
  samus: { portrait: require('./assets/roster/samus-portrait.webp'), stock: require('./assets/roster/samus-stock.webp') },
  sephiroth: { portrait: require('./assets/roster/sephiroth-portrait.webp'), stock: require('./assets/roster/sephiroth-stock.webp') },
  sheik: { portrait: require('./assets/roster/sheik-portrait.webp'), stock: require('./assets/roster/sheik-stock.webp') },
  shulk: { portrait: require('./assets/roster/shulk-portrait.webp'), stock: require('./assets/roster/shulk-stock.webp') },
  simon: { portrait: require('./assets/roster/simon-portrait.webp'), stock: require('./assets/roster/simon-stock.webp') },
  snake: { portrait: require('./assets/roster/snake-portrait.webp'), stock: require('./assets/roster/snake-stock.webp') },
  sonic: { portrait: require('./assets/roster/sonic-portrait.webp'), stock: require('./assets/roster/sonic-stock.webp') },
  sora: { portrait: require('./assets/roster/sora-portrait.webp'), stock: require('./assets/roster/sora-stock.webp') },
  squirtle: { portrait: require('./assets/roster/squirtle-portrait.webp'), stock: require('./assets/roster/squirtle-stock.webp') },
  steve: { portrait: require('./assets/roster/steve-portrait.webp'), stock: require('./assets/roster/steve-stock.webp') },
  terry_bogard: { portrait: require('./assets/roster/terry_bogard-portrait.webp'), stock: require('./assets/roster/terry_bogard-stock.webp') },
  toon_link: { portrait: require('./assets/roster/toon_link-portrait.webp'), stock: require('./assets/roster/toon_link-stock.webp') },
  villager: { portrait: require('./assets/roster/villager-portrait.webp'), stock: require('./assets/roster/villager-stock.webp') },
  wario: { portrait: require('./assets/roster/wario-portrait.webp'), stock: require('./assets/roster/wario-stock.webp') },
  wii_fit_trainer: { portrait: require('./assets/roster/wii_fit_trainer-portrait.webp'), stock: require('./assets/roster/wii_fit_trainer-stock.webp') },
  wolf: { portrait: require('./assets/roster/wolf-portrait.webp'), stock: require('./assets/roster/wolf-stock.webp') },
  yoshi: { portrait: require('./assets/roster/yoshi-portrait.webp'), stock: require('./assets/roster/yoshi-stock.webp') },
  young_link: { portrait: require('./assets/roster/young_link-portrait.webp'), stock: require('./assets/roster/young_link-stock.webp') },
  zelda: { portrait: require('./assets/roster/zelda-portrait.webp'), stock: require('./assets/roster/zelda-stock.webp') },
  zero_suit_samus: { portrait: require('./assets/roster/zero_suit_samus-portrait.webp'), stock: require('./assets/roster/zero_suit_samus-stock.webp') },
};

const aliases: Record<string, string> = {
  aegis: 'pyra_and_mythra',
  banjo_kazooie: 'banjo_and_kazooie',
  bowser_jr_koopalings: 'bowser_jr',
  byleth_female: 'byleth',
  dr_mario: 'dr_mario',
  duck_hunt_duo: 'duck_hunt',
  game_and_watch: 'mr_game_and_watch',
  kazuya: 'kazuya_mishima',
  koopa_jr: 'bowser_jr',
  megaman: 'mega_man',
  mii_fighter: 'mii_brawler',
  mii_sword_fighter: 'mii_swordfighter',
  mii_swordsman: 'mii_swordfighter',
  minmin: 'min_min',
  mr_game_watch: 'mr_game_and_watch',
  olimar_and_alph: 'olimar',
  pacman: 'pac_man',
  pokemon_trainer_charizard: 'charizard',
  pokemon_trainer_ivysaur: 'ivysaur',
  pokemon_trainer_squirtle: 'squirtle',
  pyra_mythra: 'pyra_and_mythra',
  rosalina: 'rosalina_and_luma',
  rosalina_luma: 'rosalina_and_luma',
  simon_belmont: 'simon',
  terry: 'terry_bogard',
  zss: 'zero_suit_samus',
};

const fighterGroups: Record<string, string[]> = {
  aegis: ['pyra', 'mythra'],
  pokemon_trainer: ['squirtle', 'ivysaur', 'charizard'],
  peach_daisy: ['peach', 'daisy'],
  samus_dark_samus: ['samus', 'dark_samus'],
  pit_dark_pit: ['pit', 'dark_pit'],
  simon_richter: ['simon', 'richter'],
};

const displayNames: Record<string, string> = {
  banjo_and_kazooie: 'Banjo & Kazooie',
  bowser_jr: 'Bowser Jr.',
  dr_mario: 'Dr. Mario',
  kazuya_mishima: 'Kazuya',
  king_k_rool: 'King K. Rool',
  mr_game_and_watch: 'Mr. Game & Watch',
  pac_man: 'Pac-Man',
  pokemon_trainer: 'Pokémon Trainer',
  rob: 'R.O.B.',
  rosalina_and_luma: 'Rosalina & Luma',
  terry_bogard: 'Terry',
  wii_fit_trainer: 'Wii Fit Trainer',
};

const frameDataSlugs: Record<string, string> = {
  charizard: 'pt_charizard',
  ivysaur: 'pt_ivysaur',
  kazuya_mishima: 'kazuya',
  min_min: 'minmin',
  sora: 'sora.php',
  squirtle: 'pt_squirtle',
  terry_bogard: 'terry',
};

export function normalizeFighterName(name: string) {
  return name.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/&/g, ' and ').replace(/[.’']/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
}

const otherRosters = { melee: meleeArtwork, pplus: pplusArtwork, roa2: roa2Artwork };
const meleeRoster = [
  'dr_mario', 'mario', 'luigi', 'bowser', 'peach', 'yoshi', 'donkey_kong', 'captain_falcon', 'ganondorf',
  'falco', 'fox', 'ness', 'ice_climbers', 'kirby', 'samus', 'zelda', 'sheik', 'link', 'young_link',
  'pichu', 'pikachu', 'jigglypuff', 'mewtwo', 'mr_game_and_watch', 'marth', 'roy',
];

export function fighterId(name: string, game: GameKey = 'ssbu'): string | undefined {
  const key = normalizeFighterName(name);
  const artId = aliases[key] ?? key;
  if (game === 'roa2') {
    const id = ({ lareina: 'la_reina', big_gouie: 'gouie' } as Record<string, string>)[key] ?? key;
    return Object.hasOwn(roa2Artwork, id) ? id : undefined;
  }
  if (game === 'pplus') {
    if (key === 'sheik_zelda' || key === 'zelda_sheik') return 'sheik_zelda';
    const id = key === 'dedede' ? 'king_dedede' : artId;
    return Object.hasOwn(pplusArtwork, id) ? id : undefined;
  }
  if (game === 'melee') {
    const id = key === 'icies' || key === 'ice_climber' ? 'ice_climbers' : artId;
    return Object.hasOwn(meleeArtwork, id) ? id : undefined;
  }
  if (artId === 'pyra_and_mythra') return 'aegis';
  if (Object.hasOwn(roster, artId) || Object.hasOwn(fighterGroups, artId)) return artId;
  return undefined;
}

export function fighterName(id: string): string {
  if (id === 'sheik_zelda') return 'Sheik / Zelda';
  if (Object.hasOwn(displayNames, id)) return displayNames[id];
  if (Object.hasOwn(fighterGroups, id)) return fighterGroups[id].map(fighterName).join(' / ');
  return id.split('_').map(part => part.charAt(0).toUpperCase() + part.slice(1)).join(' ');
}

export function fighterMembers(id: string, game: GameKey = 'ssbu'): string[] {
  if (game === 'pplus' && id === 'sheik_zelda') return ['sheik', 'zelda'];
  if (game !== 'ssbu') return [id];
  return Object.hasOwn(fighterGroups, id) ? fighterGroups[id] : [id];
}

export function frameDataUrl(id: string, game: GameKey = 'ssbu') {
  if (game === 'pplus') return undefined;
  if (game === 'roa2') return `https://dragdown.wiki/wiki/RoA2/${fighterName(id).replace(/ /g, '_')}`;
  if (game === 'melee') return 'https://meleeframedata.com/' + (({ dr_mario: 'dr._mario', mr_game_and_watch: 'mr._game_%26_watch' } as Record<string, string>)[id] ?? id);
  return `https://ultimateframedata.com/${frameDataSlugs[id] ?? id}`;
}

// Nintendo's numbered roster, with combined pages alongside their individual fighters.
const fighterNumbers: Record<string, string> = {
  mario: '01', donkey_kong: '02', link: '03', samus: '04', dark_samus: '04ᵋ',
  yoshi: '05', kirby: '06', fox: '07', pikachu: '08', luigi: '09', ness: '10',
  captain_falcon: '11', jigglypuff: '12', peach: '13', daisy: '13ᵋ', bowser: '14',
  ice_climbers: '15', sheik: '16', zelda: '17', dr_mario: '18', pichu: '19', falco: '20',
  marth: '21', lucina: '21ᵋ', young_link: '22', ganondorf: '23', mewtwo: '24',
  roy: '25', chrom: '25ᵋ', mr_game_and_watch: '26', meta_knight: '27', pit: '28', dark_pit: '28ᵋ',
  zero_suit_samus: '29', wario: '30', snake: '31', ike: '32',
  pokemon_trainer: '33–35', squirtle: '33', ivysaur: '34', charizard: '35',
  diddy_kong: '36', lucas: '37', sonic: '38', king_dedede: '39', olimar: '40',
  lucario: '41', rob: '42', toon_link: '43', wolf: '44', villager: '45', mega_man: '46',
  wii_fit_trainer: '47', rosalina_and_luma: '48', little_mac: '49', greninja: '50',
  mii_brawler: '51', mii_swordfighter: '52', mii_gunner: '53',
  palutena: '54', pac_man: '55', robin: '56', shulk: '57', bowser_jr: '58', duck_hunt: '59',
  ryu: '60', ken: '60ᵋ', cloud: '61', corrin: '62', bayonetta: '63', inkling: '64', ridley: '65',
  simon: '66', richter: '66ᵋ', king_k_rool: '67', isabelle: '68', incineroar: '69',
  piranha_plant: '70', joker: '71', hero: '72', banjo_and_kazooie: '73', terry_bogard: '74',
  byleth: '75', min_min: '76', steve: '77', sephiroth: '78',
  aegis: '79–80', pyra: '79', mythra: '80', kazuya_mishima: '81', sora: '82',
};

export const fighterRoster = Object.keys(fighterNumbers);

export function fightersForGame(game: GameKey) {
  if (game === 'ssbu') return fighterRoster;
  if (game === 'melee') return meleeRoster;
  if (game === 'pplus') return Object.keys(pplusArtwork);
  return Object.keys(roa2Artwork).sort((a, b) => fighterName(a).localeCompare(fighterName(b)));
}

export function fighterNumber(id: string, game: GameKey = 'ssbu'): string {
  if (game !== 'ssbu') return '';
  return fighterNumbers[id] ?? fighterMembers(id).map(member => fighterNumbers[member]).filter(Boolean).join(' / ');
}

export function fighterArtwork(name: string, variant: 'portrait' | 'stock', game: GameKey = 'ssbu'): ImageSourcePropType | undefined {
  if (/^random(?: character)?$/i.test(name.trim())) {
    if (game !== 'ssbu' && game !== 'pplus') return undefined;
    return require('./assets/roster/random-stock.png') as ImageSourcePropType;
  }
  const key = normalizeFighterName(name);
  if (game === 'pplus' && (key === 'sheik_zelda' || key === 'zelda_sheik')) return pplusArtwork.sheik[variant];
  if (game === 'roa2' && key === 'big_gouie' && variant === 'stock') {
    return require('./assets/roa2/big_gouie-stock.webp') as ImageSourcePropType;
  }
  if (game !== 'ssbu') return otherRosters[game][fighterId(name, game) ?? '']?.[variant];
  return roster[aliases[key] ?? key]?.[variant];
}
