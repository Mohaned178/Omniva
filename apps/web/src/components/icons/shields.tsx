import { createRisoIcon } from './riso-icon';

const SHIELD = 'M12 3l7.5 3v6c0 4.5-3 7.5-7.5 9-4.5-1.5-7.5-4.5-7.5-9V6z';
const FACE = <path d={SHIELD} />;

/** Shields and the warning triangle: the trust marks. */

export const ShieldCheck = createRisoIcon('ShieldCheck', {
  outline: (
    <>
      {FACE}
      <path d="M8.5 12l2.5 2.5 4.5-5" />
    </>
  ),
  fill: FACE,
});
export const ShieldAlert = createRisoIcon('ShieldAlert', {
  outline: (
    <>
      {FACE}
      <path d="M12 8v4M12 15.5h.01" />
    </>
  ),
  fill: FACE,
});
export const ShieldQuestion = createRisoIcon('ShieldQuestion', {
  outline: (
    <>
      {FACE}
      <path d="M9.7 9.5a2.4 2.4 0 1 1 3.4 2.2c-.6.3-1.1.8-1.1 1.5M12 16h.01" />
    </>
  ),
  fill: FACE,
});
export const ShieldX = createRisoIcon('ShieldX', {
  outline: (
    <>
      {FACE}
      <path d="M9.5 9.5l5 5M14.5 9.5l-5 5" />
    </>
  ),
  fill: FACE,
});

const TRIANGLE = 'M12 3.5L21.5 20h-19z';
export const TriangleAlert = createRisoIcon('TriangleAlert', {
  outline: (
    <>
      <path d={TRIANGLE} />
      <path d="M12 10v4M12 17h.01" />
    </>
  ),
  fill: <path d={TRIANGLE} />,
});
