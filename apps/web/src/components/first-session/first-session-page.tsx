'use client';

import { useState } from 'react';
import { DocumentStep } from './document-step';
import {
  DEFAULT_STARTING_POINT,
  PROMPTS_BY_STARTING_POINT,
  type StartingPoint,
} from './first-session-prompts';
import { PromiseStep } from './promise-step';
import { PromptStep } from './prompt-step';
import { StartingPointStep } from './starting-point-step';

type Step =
  | { readonly kind: 'promise' }
  | { readonly kind: 'startingPoint' }
  | { readonly kind: 'prompt'; readonly startingPoint: StartingPoint; readonly index: number }
  | { readonly kind: 'document' };

/**
 * A new user's first session (spec B19–B27): the privacy promise, an optional Starting point,
 * a few Prompts, an optional document, then the Overview. It keeps nothing but where the user
 * is: every Prompt answered is already a record, so leaving at any step loses nothing.
 */
export function FirstSessionPage() {
  const [step, setStep] = useState<Step>({ kind: 'promise' });

  switch (step.kind) {
    case 'promise':
      return (
        <PromiseStep
          onContinue={() => {
            setStep({ kind: 'startingPoint' });
          }}
        />
      );
    case 'startingPoint':
      return (
        <StartingPointStep
          onChoose={(startingPoint) => {
            setStep({ kind: 'prompt', startingPoint, index: 0 });
          }}
          onSkip={() => {
            setStep({ kind: 'prompt', startingPoint: DEFAULT_STARTING_POINT, index: 0 });
          }}
        />
      );
    case 'prompt': {
      const prompts = PROMPTS_BY_STARTING_POINT[step.startingPoint];
      const prompt = prompts[step.index];
      if (prompt === undefined) return <DocumentStep />;
      const next = step.index + 1;
      return (
        <PromptStep
          prompt={prompt}
          number={next}
          count={prompts.length}
          onDone={() => {
            setStep(
              next < prompts.length
                ? { kind: 'prompt', startingPoint: step.startingPoint, index: next }
                : { kind: 'document' },
            );
          }}
        />
      );
    }
    case 'document':
      return <DocumentStep />;
    default: {
      const unknownStep: never = step;
      return unknownStep;
    }
  }
}
