export const defaultSecondaryThreshold = 10;

export function characterRoles(characters, picks, threshold = defaultSecondaryThreshold, minimumPicks = 1) {
  if (picks < minimumPicks) return { main: undefined, secondary: undefined };
  const [main, candidate] = characters;
  return {
    main,
    secondary: picks > 0 && candidate && candidate.picks * 100 >= picks * threshold ? candidate : undefined,
  };
}
