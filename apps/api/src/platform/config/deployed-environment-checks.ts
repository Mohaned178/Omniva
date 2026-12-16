import { isWeakAuthSecret, isWeakMasterKey } from './secret-strength.js';

/** Caddy stands in front of the API in every deployed environment: one hop. */
const MIN_DEPLOYED_PROXY_HOPS = 1;

/** The settings a deployed environment must get right, as the schema has parsed them. */
export interface DeployableSettings {
  readonly OMNIVA_ENVIRONMENT: string;
  readonly AUTH_SECRET: string;
  readonly LOCAL_MASTER_KEY?: string | undefined;
  readonly KMS_KEY_ID?: string | undefined;
  readonly WEB_ORIGIN: string;
  readonly API_PUBLIC_URL: string;
  readonly TRUSTED_PROXY_HOPS: number;
}

/** Reports one wrong setting: the setting's name, and a message that says how to fix it. */
export type ReportIssue = (setting: string, message: string) => void;

/**
 * A deployed environment refuses to start on a weak secret, a missing key, an address that
 * is not https or a proxy count that would let a client pick its own address. Every message
 * names the setting and the fix, and none repeats the value it refused.
 */
export function checkDeployedEnvironment(settings: DeployableSettings, report: ReportIssue): void {
  const where = `in ${settings.OMNIVA_ENVIRONMENT}`;
  if (isWeakAuthSecret(settings.AUTH_SECRET)) {
    report(
      'AUTH_SECRET',
      `must be a strong random secret ${where}: at least 32 bytes, and not the example or a placeholder. Make one with: openssl rand -base64 48`,
    );
  }
  checkMasterKey(settings, where, report);
  for (const setting of ['WEB_ORIGIN', 'API_PUBLIC_URL'] as const) {
    if (new URL(settings[setting]).protocol !== 'https:') {
      report(setting, `must be an https address ${where}, such as https://omniva.example.org`);
    }
  }
  if (settings.TRUSTED_PROXY_HOPS < MIN_DEPLOYED_PROXY_HOPS) {
    report(
      'TRUSTED_PROXY_HOPS',
      `must be at least 1 ${where}: Caddy is one hop. At 0 every client would look like the proxy, and rate limits would count them all as one`,
    );
  }
}

function checkMasterKey(settings: DeployableSettings, where: string, report: ReportIssue): void {
  // AWS KMS holds the master key where it is named; the local key is then not used.
  if (settings.KMS_KEY_ID !== undefined) return;
  if (settings.LOCAL_MASTER_KEY === undefined) {
    report(
      'LOCAL_MASTER_KEY',
      `must be set ${where}, unless KMS_KEY_ID is. Make one with: openssl rand -base64 32`,
    );
    return;
  }
  if (isWeakMasterKey(Buffer.from(settings.LOCAL_MASTER_KEY, 'base64'))) {
    report(
      'LOCAL_MASTER_KEY',
      `must be 32 random bytes ${where}, not the example key or one that was typed. Make one with: openssl rand -base64 32`,
    );
  }
}
