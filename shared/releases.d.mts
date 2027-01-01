export type Release = {
  version: string; required: boolean; notes: string; url: string; size: number; digest: string; page: string;
};
export const latestReleaseUrl: string;
export function readRelease(raw: unknown, installed: string): Release | null;
