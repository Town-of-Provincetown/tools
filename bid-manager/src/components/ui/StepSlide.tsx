import type { ReactNode } from 'react';

export function StepSlide({
  step,
  step1,
  step2
}: {
  step: 1 | 2;
  step1: ReactNode;
  step2: ReactNode;
}) {
  return (
    <div className="t-step-slide" data-step={step}>
      <div className="t-step" data-step-id="1" aria-hidden={step !== 1}>
        {step1}
      </div>
      <div className="t-step" data-step-id="2" aria-hidden={step !== 2}>
        {step2}
      </div>
    </div>
  );
}
