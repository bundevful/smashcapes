export const defaultSecondaryThreshold: number;
export const defaultPocketThreshold: number;
export function characterRoles<T extends { picks: number }>(characters: T[], picks: number, threshold?: number, minimumPicks?: number, pocketThreshold?: number): {
  main?: T; secondary?: T; pocket?: T;
};
