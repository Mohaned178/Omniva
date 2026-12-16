import { connection, NextResponse } from 'next/server';

/**
 * How this deployment's browsers report errors: the Sentry DSN, the deployment's name and the
 * commit it runs, from the settings of the running server (never fixed at build, so one image
 * serves staging and production). Site configuration, not anyone's data (ADR 0019); `{}` where
 * no DSN is set, which keeps the reporter from loading at all.
 */
export async function GET(): Promise<NextResponse> {
  await connection();
  const dsn = setting('WEB_SENTRY_DSN');
  if (dsn === undefined) return NextResponse.json({}, { headers: { 'Cache-Control': 'no-store' } });
  const environment = setting('OMNIVA_ENVIRONMENT');
  const release = setting('OMNIVA_RELEASE');
  return NextResponse.json(
    {
      dsn,
      ...(environment !== undefined && { environment }),
      ...(release !== undefined && { release }),
    },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}

function setting(name: string): string | undefined {
  const value = process.env[name]?.trim();
  return value === undefined || value === '' ? undefined : value;
}
