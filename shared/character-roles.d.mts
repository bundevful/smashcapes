export const defaultSecondaryThreshold: number;
export function characterRoles<T extends { picks: number }>(characters: T[], picks: number, threshold?: number, minimumPicks?: number): {
  main?: T; secondary?: T;
};
