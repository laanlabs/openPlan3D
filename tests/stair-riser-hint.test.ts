import { describe, expect, it } from 'vitest';
import { riserHint } from '$lib/utils/stairRiserHint';

// Issue #183: the stair panel says when a riser is below 14 cm or above 21 cm and offers a count near 18 cm.
describe('riser height hint', () => {
  it('says nothing from 14 to 21 cm, the limits included', () => {
    for (const [rise, count] of [[280, 16], [280, 20], [294, 14], [260, 14], [300, 15], [0.1 + 0.2 + 279.7, 20]]) expect(riserHint(rise, count), `${rise} / ${count}`).toBeNull();
  });

  it('calls risers above 21 cm steep and offers the count nearest to 18 cm', () => {
    expect(riserHint(300, 12)).toEqual({ kind: 'high', suggested: 17 });
    expect(riserHint(280, 13)).toEqual({ kind: 'high', suggested: 16 });
    expect(riserHint(260, 10)).toEqual({ kind: 'high', suggested: 14 });
  });

  it('calls risers below 14 cm low', () => {
    expect(riserHint(300, 30)).toEqual({ kind: 'low', suggested: 17 });
    expect(riserHint(280, 21)).toEqual({ kind: 'low', suggested: 16 });
  });

  it('keeps the offer within the counts the Risers field takes, and makes none it could not improve on', () => {
    expect(riserHint(1000, 20)).toEqual({ kind: 'high', suggested: 30 });
    expect(riserHint(1000, 30)).toEqual({ kind: 'high' });
    expect(riserHint(20, 5)).toEqual({ kind: 'low', suggested: 3 });
    expect(riserHint(20, 3)).toEqual({ kind: 'low' });
  });

  it('the offered count brings an ordinary storey into the range', () => {
    for (let rise = 220; rise <= 400; rise += 5) for (const count of [8, 10, 26, 30]) {
      const hint = riserHint(rise, count);
      if (!hint) continue;
      expect(riserHint(rise, hint.suggested!), `${rise} / ${hint.suggested}`).toBeNull();
    }
  });

  it('ignores values that are not a stair', () => {
    for (const [rise, count] of [[0, 14], [-5, 14], [NaN, 14], [280, 0], [280, NaN]]) expect(riserHint(rise, count)).toBeNull();
  });
});
