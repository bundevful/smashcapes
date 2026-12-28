export const defaultSecondaryThreshold = 10;
export const defaultPocketThreshold = 5;

export function characterRoles(characters, picks, threshold = defaultSecondaryThreshold, minimumPicks = 1, pocketThreshold = defaultPocketThreshold) {
  if (!picks || picks < minimumPicks) return { main: undefined, secondary: undefined, pocket: undefined };
  const [main, candidate] = characters;
  const secondary = candidate && candidate.picks * 100 >= picks * threshold ? candidate : undefined;
  const pocket = characters[secondary ? 2 : 1];
  return {
    main, secondary,
    pocket: pocket && pocket.picks * 100 >= picks * pocketThreshold ? pocket : undefined,
  };
}
