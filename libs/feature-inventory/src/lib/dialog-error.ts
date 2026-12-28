/**
 * Scrolls a dialog's save error into view as it appears, directly above the
 * dialog's sticky actions bar, so a sighted reader sees why the save failed
 * (WCAG 3.3.1).
 *
 * Pass it as the `ref` of an error that comes just before the actions bar at
 * the end of a dialog's form. The form may already scroll, and the bar would
 * then cover the new error at its end, so this scrolls the form to its end.
 * In a short window, where the bar follows the fields and the whole dialog
 * scrolls, it scrolls the error into the dialog's view instead.
 *
 * @param element - The error, or `null` when it is removed.
 */
export function revealDialogError(element: HTMLElement | null): void {
  if (!element) {
    return;
  }
  // jsdom, which the unit tests run in, has no scrollIntoView.
  element.scrollIntoView?.({ block: 'nearest' });
  const form = element.closest('form');
  if (form) {
    form.scrollTop = form.scrollHeight;
  }
}
