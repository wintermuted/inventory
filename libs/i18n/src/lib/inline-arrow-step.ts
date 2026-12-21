/**
 * Returns how far an inline arrow key moves through a row of controls in
 * reading order, so tab lists and toolbars follow right-to-left layout.
 * In right-to-left text, ArrowLeft moves to the next control.
 *
 * @param key - The `KeyboardEvent.key` value.
 * @param element - The focused element; its nearest `dir` attribute sets the
 *   direction.
 * @returns `1` for the next control, `-1` for the previous one and `0` for
 *   any other key.
 */
export function inlineArrowStep(key: string, element: Element): -1 | 0 | 1 {
  const step = key === 'ArrowRight' ? 1 : key === 'ArrowLeft' ? -1 : 0;
  if (step === 0) {
    return 0;
  }
  const rightToLeft = element.closest('[dir]')?.getAttribute('dir') === 'rtl';
  return rightToLeft ? (-step as -1 | 1) : step;
}
