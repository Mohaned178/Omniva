import type { Page } from '@playwright/test';
import { API_URL } from './api';

/**
 * Makes a record through the API, from the signed-in page, for the journeys that need data the
 * forms do not take yet (tags, custom fields). Returns the new record's id.
 */
export async function createRecordViaApi(
  page: Page,
  body: Readonly<Record<string, unknown>>,
): Promise<string> {
  return page.evaluate(
    async ([api, record]) => {
      const session = (await (
        await fetch(`${api}/v1/session`, { credentials: 'include' })
      ).json()) as {
        personalWorkspace: { id: string };
      };
      const response = await fetch(`${api}/v1/workspaces/${session.personalWorkspace.id}/records`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(record),
      });
      if (!response.ok) {
        throw new Error(
          `Creating the record failed: ${String(response.status)} ${await response.text()}`,
        );
      }
      return ((await response.json()) as { id: string }).id;
    },
    [API_URL, body] as const,
  );
}

/** Links one record to another through the API, from the signed-in page. */
export async function linkViaApi(
  page: Page,
  link: { readonly from: string; readonly to: string; readonly relationship: string },
): Promise<void> {
  await page.evaluate(
    async ([api, { from, to, relationship }]) => {
      const session = (await (
        await fetch(`${api}/v1/session`, { credentials: 'include' })
      ).json()) as {
        personalWorkspace: { id: string };
      };
      const response = await fetch(
        `${api}/v1/workspaces/${session.personalWorkspace.id}/records/${from}/links`,
        {
          method: 'POST',
          credentials: 'include',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ toRecordId: to, relationship }),
        },
      );
      if (!response.ok) throw new Error(`Linking failed: ${String(response.status)}`);
    },
    [API_URL, link] as const,
  );
}
