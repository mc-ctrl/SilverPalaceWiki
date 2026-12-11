import { readFileSync } from 'node:fs';

export interface VersionInfo {
  version: string;
}

export const versionInfo = JSON.parse(
  readFileSync(new URL('../../public/version.json', import.meta.url), 'utf-8'),
) as VersionInfo;

export const SITE_VERSION = versionInfo.version;
