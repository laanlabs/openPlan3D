/**
 * Lengths are typed with a decimal comma in German, French, Spanish and Portuguese ("2,5 m").
 * Returns the text with each decimal comma written as a point, ready for the length parser,
 * or null when a comma cannot be read one way only:
 * - "1,200" is 1.2 to a German and 1200 to an American, so a non-zero whole part of one to
 *   three digits followed by exactly three digits is refused rather than guessed;
 * - a number with both marks ("1,200.5", "1.200,5") or two commas is refused, as before.
 * Text without a comma is returned unchanged.
 */
export function decimalPoint(text: string): string | null {
  let ambiguous = false;
  const result = text.replace(/[\d.,]*,[\d.,]*/g, number => {
    const [whole, fraction, ...more] = number.split(',');
    // A comma between words ("5 ft, 3 in") is not a number; the parser decides what it is.
    if (!/\d/.test(number)) return number;
    if (more.length || number.includes('.') || (fraction.length === 3 && /^[1-9]\d{0,2}$/.test(whole))) ambiguous = true;
    return `${whole}.${fraction}`;
  });
  return ambiguous ? null : result;
}
