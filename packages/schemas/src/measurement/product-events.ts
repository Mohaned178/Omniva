import { z } from 'zod';

/** The answers to "What brought you here?" (GLOSSARY.md, Starting point). */
export const STARTING_POINTS = ['payingFor', 'carAndThings', 'gettingOrganized', 'trip'] as const;
export const StartingPointSchema = z.enum(STARTING_POINTS);
export type StartingPoint = z.infer<typeof StartingPointSchema>;

/**
 * A Product event only the web app sees happen, as it reports it (GLOSSARY.md, Product event):
 * the First session starting and ending, and the Starting point chosen, or `none` when the user
 * skipped the question. Fixed names only.
 */
export const ClientProductEventSchema = z
  .discriminatedUnion('name', [
    z.strictObject({ name: z.literal('first-session-started') }),
    z.strictObject({ name: z.literal('first-session-ended') }),
    z.strictObject({
      name: z.literal('starting-point-chosen'),
      startingPoint: z.enum([...STARTING_POINTS, 'none']),
    }),
  ])
  .meta({ id: 'ClientProductEvent' });
export type ClientProductEvent = z.infer<typeof ClientProductEventSchema>;
