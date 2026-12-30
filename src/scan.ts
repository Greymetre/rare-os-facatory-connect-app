// What a scanned code means, and when the lens should be open.
//
// AV-13.2: the QR printed on a lot slip carries the lot id and nothing else, so a scanned string
// is a lot id once it is trimmed. It is still checked against the server -- `machine-board/scan`
// decides, this file only decides what to send and when to stop reading.

export class CameraRefused extends Error {
  constructor() {
    super('The camera could not be opened. Type the id printed on the slip instead.');
  }
}

// A code the reader hands back. Android's scanner fires repeatedly while the code is in frame,
// so the same slip arrives many times a second; the screen acts on the first and closes the
// lens, which is also what stops a second lot being started by accident.
export function lotInCode(raw: string | null | undefined): string | null {
  const value = String(raw ?? '').trim();
  if (!value) return null;
  // A slip's code is a short id. Anything long is somebody's wifi QR, a URL on a carton, or a
  // label from another system -- sending it would only produce a refusal with a confusing
  // sentence, so it is refused here with one that says what to do.
  if (value.length > 64) return null;
  return value;
}

// The reader is open only while there is a lot to confirm and nothing running on the lane. It
// closes on a match, on leaving the lane, and on a start -- a camera left running on a floor
// tablet is a battery gone by the middle of a shift.
export function lensShouldBeOpen(input: {
  wanted: boolean;
  hasPermission: boolean;
  running: boolean;
  stopped: boolean;
}): boolean {
  return input.wanted && input.hasPermission && !input.running && !input.stopped;
}
