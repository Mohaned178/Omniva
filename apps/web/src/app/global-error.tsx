'use client';

import messages from '../../messages/en.json';
import { buttonClassName } from '@/components/ui/button-styles';
import { LostPageArt } from '@/components/art/lost-page-art';
import { APP_HOME_PATH } from '@/lib/routes';
import './globals.css';

const t = messages.errorPage;

/**
 * The last resort, when the root layout itself fails. It replaces the whole document, so it
 * brings its own <html> and <body> and cannot use the translation providers; it reads the
 * English copy straight from the messages file. Plain links, no app code that could fail again.
 */
export default function GlobalError({
  reset,
}: {
  readonly error: Error;
  readonly reset: () => void;
}) {
  return (
    <html lang="en" dir="ltr">
      <body>
        <main className="mx-auto grid min-h-screen max-w-xl content-center justify-items-center gap-5 px-4 py-16 text-center">
          <LostPageArt />
          <h1 className="text-3xl font-extrabold tracking-tight">{t.heading}</h1>
          <p className="text-muted-foreground">{t.body}</p>
          <div className="flex flex-wrap justify-center gap-3">
            <button type="button" onClick={reset} className={buttonClassName('primary')}>
              {t.retry}
            </button>
            <a href={APP_HOME_PATH} className={buttonClassName('outline')}>
              {t.overview}
            </a>
          </div>
        </main>
      </body>
    </html>
  );
}
