/** Browsers, most specific first: Edge and Opera also say "Chrome", and Chrome says "Safari". */
const BROWSERS: readonly (readonly [RegExp, string])[] = [
  [/Edg(e|A|iOS)?\//, 'Edge'],
  [/OPR\/|Opera/, 'Opera'],
  [/SamsungBrowser\//, 'Samsung Internet'],
  [/Firefox\/|FxiOS\//, 'Firefox'],
  [/Chrome\/|CriOS\//, 'Chrome'],
  [/Safari\//, 'Safari'],
];

/** Systems, most specific first: Android also says "Linux", and iPhones say "like Mac OS X". */
const SYSTEMS: readonly (readonly [RegExp, string])[] = [
  [/Android/, 'Android'],
  [/iPhone|iPad|iPod/, 'iOS'],
  [/CrOS/, 'ChromeOS'],
  [/Windows/, 'Windows'],
  [/Mac OS X|Macintosh/, 'macOS'],
  [/Linux/, 'Linux'],
];

const UNKNOWN_BROWSER = 'A browser';
const UNKNOWN_SYSTEM = 'an unknown system';

/**
 * Names a Device the way its user would recognise it, such as "Firefox on Windows", from its
 * browser's user agent. Only this description is shown and written to the Security log.
 */
export function describeDevice(userAgent: string | null | undefined): string {
  const agent = userAgent ?? '';
  const browser = BROWSERS.find(([pattern]) => pattern.test(agent))?.[1] ?? UNKNOWN_BROWSER;
  const system = SYSTEMS.find(([pattern]) => pattern.test(agent))?.[1] ?? UNKNOWN_SYSTEM;
  return `${browser} on ${system}`;
}
