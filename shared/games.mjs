export const defaultGame = 'ssbu';
export const games = Object.freeze({
  ssbu: Object.freeze({ id: 1386, label: 'Ultimate', minimumPickSample: 1, name: 'Super Smash Bros. Ultimate', vodSearchName: '' }),
  melee: Object.freeze({ id: 1, label: 'Melee', minimumPickSample: 5, name: 'Super Smash Bros. Melee', vodSearchName: 'Melee' }),
  pplus: Object.freeze({ id: 33602, label: 'Project+', minimumPickSample: 5, name: 'Project+', vodSearchName: 'Project+' }),
  roa2: Object.freeze({ id: 53945, label: 'Rivals II', minimumPickSample: 5, name: 'Rivals of Aether II', vodSearchName: 'Rivals of Aether II' }),
});

export function isGame(value) {
  return typeof value === 'string' && Object.hasOwn(games, value);
}

export function gameForVideogame(id) {
  return Object.keys(games).find(game => String(games[game].id) === String(id));
}
