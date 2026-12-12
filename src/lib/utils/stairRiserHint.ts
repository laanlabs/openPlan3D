// A riser is comfortable between 14 and 21 cm; around 18 cm is the usual choice. The stair panel says when a
// stair's risers are outside that range and offers the riser count that brings them nearest to 18 cm.

export const MIN_USUAL_RISER = 14, MAX_USUAL_RISER = 21, TARGET_RISER = 18;
/** The riser counts the panel's Risers field accepts. */
export const MIN_RISERS = 3, MAX_RISERS = 30;

export interface RiserHint {
  /** Lower than usual, or steeper. */
  kind: 'low' | 'high';
  /** The riser count nearest to 18 cm a riser, within what the Risers field accepts; undefined when the stair
   *  already has it (a very short or very tall stair cannot be brought into the range). */
  suggested?: number;
}

/** Null while the stair's riser height (its rise over its riser count) is within 14 to 21 cm. */
export function riserHint(rise: number, riserCount: number): RiserHint | null {
  if (!Number.isFinite(rise) || rise <= 0 || !Number.isFinite(riserCount) || riserCount < 1) return null;
  const riser = rise / riserCount;
  // Hundredths of a millimetre of rounding do not make a 14 cm riser low.
  if (riser >= MIN_USUAL_RISER - 1e-6 && riser <= MAX_USUAL_RISER + 1e-6) return null;
  const suggested = Math.min(MAX_RISERS, Math.max(MIN_RISERS, Math.round(rise / TARGET_RISER)));
  return { kind: riser < MIN_USUAL_RISER ? 'low' : 'high', ...(suggested !== riserCount ? { suggested } : {}) };
}
