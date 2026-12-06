'use client';

import { useEffect, useState } from 'react';
import { DocumentScreen } from './document-screen';
import { reportFirstSessionEvent } from './first-session-events';
import {
  DEFAULT_STARTING_POINT,
  PROMPTS_BY_STARTING_POINT,
  type PromptDefinition,
  type StartingPoint,
} from './first-session-prompts';
import { PromiseScreen } from './promise-screen';
import { PromptQuestion } from './prompt-question';
import { StartingPointScreen } from './starting-point-screen';

type Screen =
  | { readonly kind: 'promise' }
  | { readonly kind: 'startingPoint' }
  | {
      readonly kind: 'prompt';
      readonly startingPoint: StartingPoint;
      readonly index: number;
      readonly prompt: PromptDefinition;
    }
  | { readonly kind: 'document' };

/** The screen for a Starting point's Prompt, or the document screen once there are no more. */
function screenForPrompt(startingPoint: StartingPoint, index: number): Screen {
  const prompt = PROMPTS_BY_STARTING_POINT[startingPoint][index];
  return prompt === undefined
    ? { kind: 'document' }
    : { kind: 'prompt', startingPoint, index, prompt };
}

/**
 * A new user's first session (spec B19–B27): the privacy promise, an optional Starting point,
 * a few Prompts, an optional document, then the Overview. It keeps nothing but where the user
 * is: every Prompt answered is already a record, so leaving at any screen loses nothing.
 */
export function FirstSessionPage() {
  const [screen, setScreen] = useState<Screen>({ kind: 'promise' });

  useEffect(() => {
    // Noted once per user, however often the page is opened.
    reportFirstSessionEvent({ name: 'first-session-started' });
  }, []);
  /** The user leaves the first session for the Overview or an import, from any screen. */
  const onLeave = () => {
    reportFirstSessionEvent({ name: 'first-session-ended' });
  };

  switch (screen.kind) {
    case 'promise':
      return (
        <PromiseScreen
          onContinue={() => {
            setScreen({ kind: 'startingPoint' });
          }}
          onLeave={onLeave}
        />
      );
    case 'startingPoint':
      return (
        <StartingPointScreen
          onChoose={(startingPoint) => {
            reportFirstSessionEvent({ name: 'starting-point-chosen', startingPoint });
            setScreen(screenForPrompt(startingPoint, 0));
          }}
          onSkip={() => {
            reportFirstSessionEvent({ name: 'starting-point-chosen', startingPoint: 'none' });
            setScreen(screenForPrompt(DEFAULT_STARTING_POINT, 0));
          }}
          onLeave={onLeave}
        />
      );
    case 'prompt':
      return (
        <PromptQuestion
          prompt={screen.prompt}
          number={screen.index + 1}
          count={PROMPTS_BY_STARTING_POINT[screen.startingPoint].length}
          onDone={() => {
            setScreen(screenForPrompt(screen.startingPoint, screen.index + 1));
          }}
        />
      );
    case 'document':
      return <DocumentScreen onLeave={onLeave} />;
    default: {
      const unknownScreen: never = screen;
      return unknownScreen;
    }
  }
}
