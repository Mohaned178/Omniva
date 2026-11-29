const BYTES_PER_MEBIBYTE = 1024 * 1024;

/**
 * The biggest file each plan may upload. Omniva has one plan so far, so every workspace gets
 * the free plan's; other plans add a line here. Kept under ClamAV's own limit on a streamed file
 * (100 MB in the shipped configuration), so every allowed file can be scanned.
 */
const FILE_SIZE_LIMIT_BYTES_BY_PLAN = { free: 25 * BYTES_PER_MEBIBYTE } as const;

export type Plan = keyof typeof FILE_SIZE_LIMIT_BYTES_BY_PLAN;

export function fileSizeLimitBytes(plan: Plan = 'free'): number {
  return FILE_SIZE_LIMIT_BYTES_BY_PLAN[plan];
}
