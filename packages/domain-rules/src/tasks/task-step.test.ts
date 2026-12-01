import { describe, expect, it } from 'vitest';
import { lifecycleAfterDone, lifecycleAfterReopening } from './task-step.js';

describe('marking a Task done or open', () => {
  it('makes an open Task done, and a done Task open again', () => {
    expect(lifecycleAfterDone('open')).toBe('done');
    expect(lifecycleAfterReopening('done')).toBe('open');
  });

  it('leaves a Task where it is when asked for the state it is in', () => {
    expect(lifecycleAfterDone('done')).toBe('done');
    expect(lifecycleAfterReopening('open')).toBe('open');
  });

  it('is refused for records that are not Tasks', () => {
    expect(lifecycleAfterDone('owned')).toBeUndefined();
    expect(lifecycleAfterDone(null)).toBeUndefined();
    expect(lifecycleAfterReopening('active')).toBeUndefined();
    expect(lifecycleAfterReopening(null)).toBeUndefined();
  });
});
