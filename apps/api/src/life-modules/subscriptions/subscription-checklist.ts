import type { Checklist } from '@omniva/schemas';

/**
 * The common categories and named services Omniva offers for adding many subscriptions at
 * once (GLOSSARY.md, Checklist, spec H3 102). Names only: a price changes by country, plan and
 * month, so Omniva never presumes one.
 */
export const SUBSCRIPTION_CHECKLIST: Checklist = {
  categories: [
    {
      key: 'streaming',
      services: [
        'Netflix',
        'Disney+',
        'Amazon Prime Video',
        'Apple TV+',
        'Max',
        'YouTube Premium',
        'Paramount+',
      ],
    },
    { key: 'music', services: ['Spotify', 'Apple Music', 'YouTube Music', 'Tidal', 'Deezer'] },
    { key: 'cloud_storage', services: ['iCloud+', 'Google One', 'Dropbox', 'OneDrive'] },
    {
      key: 'software',
      services: ['Microsoft 365', 'Adobe Creative Cloud', '1Password', 'Canva', 'Notion'],
    },
    {
      key: 'gaming',
      services: ['Xbox Game Pass', 'PlayStation Plus', 'Nintendo Switch Online', 'EA Play'],
    },
    {
      key: 'news_and_reading',
      services: ['The New York Times', 'The Guardian', 'Kindle Unlimited', 'Audible'],
    },
    { key: 'fitness_and_wellbeing', services: ['Strava', 'Peloton', 'Headspace', 'Calm'] },
    {
      key: 'shopping_and_delivery',
      services: ['Amazon Prime', 'Uber One', 'Deliveroo Plus', 'HelloFresh'],
    },
  ],
};
