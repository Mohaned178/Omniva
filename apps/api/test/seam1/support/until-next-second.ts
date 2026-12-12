import { setTimeout as sleep } from 'node:timers/promises';

const MILLISECONDS_PER_SECOND = 1000;

/**
 * A verification link is signed with the second it was made in, so a second request in the same
 * second makes the same link, which is already queued: one email, not two. A test that expects
 * a fresh link waits for the next second first.
 */
export async function untilNextSecond(): Promise<void> {
  await sleep(MILLISECONDS_PER_SECOND - (Date.now() % MILLISECONDS_PER_SECOND) + 1);
}
