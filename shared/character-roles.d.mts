export const defaultSecondaryThreshold: number;
export function characterRoles<T extends { picks: number }>(characters: T[], picks: number, threshold?: number): {
  main?: T; secondary?: T;
};
