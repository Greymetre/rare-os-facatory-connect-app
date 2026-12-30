// The gate in front of START.
//
// `POST machine-board/scan` answers 200 whatever it decides: the 200 means "I heard you". The
// decision is `ok`. This was found on a tablet against LIVE, where a lot whose upstream batch was
// unfinished came back with `ok: false` and "Waiting for the whole batch from the previous
// operation." -- and START went green anyway, because the screen was reading the sentence and not
// the flag. The server refuses the start as well, so nothing wrong could have been recorded; but
// an operator who is offered a button, presses it, and is told no has been lied to by the screen.

import { canStart, scanOutcome } from '../src/floor';

describe('what a scan answers', () => {
  it('unlocks START when the lot matched', () => {
    const out = scanOutcome('15627620', {
      ok: true,
      message: 'Matched 15627620.',
      lotId: '15627620',
      sequence: 70,
      sequenceReasonId: null,
    });
    expect(out.scanned).toEqual({ lot: '15627620', message: 'Matched 15627620.' });
    expect(out.needsReason).toBe(false);
    expect(canStart(out.scanned, '15627620', { stopped: false, busy: false })).toBe(true);
  });

  // The refusals the engine can give, all of them 200s. The list is a sample of the wire, not a
  // copy of the rule: the sentences are the API's and this app must never compose one itself.
  // The long one arrived on 30 Dec 2026, when the refusal began naming the lane the lot is on.
  it.each([
    ['Waiting for the whole batch from the previous operation.'],
    ['This machine is reported down. Record its return first.'],
    ['Blocked: that lot is not released to this machine and section.'],
    [
      'Blocked: that lot is not released to this machine. Its next operation is 160 · IP02 on Inspection & Packing · 1, in the Inspection and packing section.',
    ],
    ['Blocked: every operation for that lot on this machine is already finished.'],
  ])('leaves START locked on a refusal: %s', (message) => {
    const out = scanOutcome('15627620', { ok: false, message });
    expect(out.scanned).toBeNull();
    // The sentence is still shown -- the operator has to know why.
    expect(out.note).toBe(message);
    expect(canStart(out.scanned, '15627620', { stopped: false, busy: false })).toBe(false);
  });

  // Out of sequence is a refusal with a way forward: choose a reason, scan again.
  it('asks for a reason instead of starting, when the lot is out of turn', () => {
    const out = scanOutcome('15627880', {
      ok: false,
      needsReason: true,
      message: 'Out of sequence. Choose a reason before starting this lot.',
    });
    expect(out.needsReason).toBe(true);
    expect(out.scanned).toBeNull();
    expect(canStart(out.scanned, '15627880', { stopped: false, busy: false })).toBe(false);
  });

  it('records the sequence exception when a reason was given with the scan', () => {
    const out = scanOutcome('15627880', {
      ok: true,
      message: 'Matched 15627880 · sequence exception recorded on Start.',
      sequenceReasonId: 'reason-1',
    });
    expect(canStart(out.scanned, '15627880', { stopped: false, busy: false })).toBe(true);
  });
});

describe('what START is offered for', () => {
  const matched = scanOutcome('15627620', { ok: true, message: 'Matched 15627620.' }).scanned;

  it('is never offered without a scan at all', () => {
    expect(canStart(null, '15627620', { stopped: false, busy: false })).toBe(false);
  });

  // Scanning one slip and then tapping a different lot must not carry the match across.
  it('is not offered for a different lot than the one scanned', () => {
    expect(canStart(matched, '15627880', { stopped: false, busy: false })).toBe(false);
  });

  it('is not offered on a machine that is reported down', () => {
    expect(canStart(matched, '15627620', { stopped: true, busy: false })).toBe(false);
  });

  it('is not offered twice while the first tap is still in flight', () => {
    expect(canStart(matched, '15627620', { stopped: false, busy: true })).toBe(false);
  });
});
