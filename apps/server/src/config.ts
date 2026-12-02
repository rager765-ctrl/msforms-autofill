import path from 'node:path';
import fs from 'node:fs';

const root = path.resolve(import.meta.dirname, '../../..');

export const config = {
  port: Number(process.env.PORT ?? 5174),
  /** Everything the app writes (browser profile, jobs, screenshots) lives here. */
  dataDir: path.resolve(process.env.DATA_DIR ?? path.join(root, 'data')),
  /** Use an installed browser instead of Playwright's Chromium, e.g. "msedge" or "chrome". */
  browserChannel: process.env.BROWSER_CHANNEL || undefined,
  /** Lets tests point the app at a local mock form. Never needed for real use. */
  allowLocalForms: process.env.ALLOW_LOCAL_FORMS === '1',
};

export const paths = {
  profile: path.join(config.dataDir, 'browser-profile'),
  jobs: path.join(config.dataDir, 'jobs'),
  screenshots: path.join(config.dataDir, 'screenshots'),
  debug: path.join(config.dataDir, 'debug'),
};

for (const p of Object.values(paths)) fs.mkdirSync(p, { recursive: true });

const FORM_HOSTS = ['forms.office.com', 'forms.microsoft.com', 'forms.cloud.microsoft'];

/** Only Microsoft Forms URLs are opened; anything else is refused. */
export function assertFormUrl(raw: string): URL {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new HttpError(400, 'That is not a valid URL');
  }
  const local = config.allowLocalForms && ['localhost', '127.0.0.1'].includes(url.hostname);
  if (!local && (url.protocol !== 'https:' || !FORM_HOSTS.some((h) => url.hostname === h || url.hostname.endsWith('.' + h)))) {
    throw new HttpError(400, 'Only Microsoft Forms links (forms.office.com) are supported');
  }
  return url;
}

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}
