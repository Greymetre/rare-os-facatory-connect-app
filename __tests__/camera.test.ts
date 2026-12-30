// Reading the lot slip with the camera.
//
// The decoding itself is Android's, and it is only testable on hardware -- the v16.14 release
// notes say the rear-camera path was never tried there. What *is* testable, and what would
// otherwise fail silently on a floor tablet, is the two rules around it: what a scanned string
// is allowed to mean, and when the lens may be open at all.

import { lensShouldBeOpen, lotInCode } from '../src/scan';

describe('what a scanned code means', () => {
  // AV-13.2: the QR printed on a slip carries the lot id and nothing else.
  it('reads a lot id out of the code', () => {
    expect(lotInCode('15627620')).toBe('15627620');
  });

  it('trims what the reader hands back', () => {
    expect(lotInCode('  15627620\n')).toBe('15627620');
  });

  it('is nothing when the reader hands back nothing', () => {
    expect(lotInCode('')).toBeNull();
    expect(lotInCode('   ')).toBeNull();
    expect(lotInCode(null)).toBeNull();
    expect(lotInCode(undefined)).toBeNull();
  });

  // A shop floor is full of other codes: a carton label, a wifi QR taped to a wall, a sticker
  // from another system. Sending one would only come back refused with a sentence about lots,
  // which tells the operator nothing about the thing they actually pointed at.
  it('refuses something that is plainly not a lot id', () => {
    expect(lotInCode('WIFI:S:NilkamalGuest;T:WPA;P:' + 'x'.repeat(60) + ';;')).toBeNull();
    expect(lotInCode('https://example.test/' + 'a'.repeat(60))).toBeNull();
  });

  it('still accepts a long-but-plausible id', () => {
    const id = 'A'.repeat(64);
    expect(lotInCode(id)).toBe(id);
  });
});

describe('when the lens may be open', () => {
  const open = {
    wanted: true,
    hasPermission: true,
    running: false,
    stopped: false,
  };

  it('is open when the operator asked for it and the camera is allowed', () => {
    expect(lensShouldBeOpen(open)).toBe(true);
  });

  // Never on its own. A camera that starts itself whenever a lot is picked is a camera pointing
  // at a shop floor all shift, and a battery gone by the middle of it.
  it('is shut until the operator asks', () => {
    expect(lensShouldBeOpen({ ...open, wanted: false })).toBe(false);
  });

  it('is shut when the camera is not allowed', () => {
    expect(lensShouldBeOpen({ ...open, hasPermission: false })).toBe(false);
  });

  // Once a run is going there is nothing to confirm; the screen is an END form.
  it('is shut while a lot is running on the lane', () => {
    expect(lensShouldBeOpen({ ...open, running: true })).toBe(false);
  });

  it('is shut on a machine that is reported down', () => {
    expect(lensShouldBeOpen({ ...open, stopped: true })).toBe(false);
  });
});
