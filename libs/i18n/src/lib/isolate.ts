/**
 * Returns the text between U+2068 and U+2069, so it lays out on its own inside
 * a message in either direction. Without them, a right-to-left message
 * reorders a name that starts or ends with a symbol or number, such as
 * `#2 Pantry` or `Rice (brown)`.
 *
 * Use it for a value interpolated into a string the browser draws as plain
 * text, such as the tab title, a `window.confirm()` message, a native `title`
 * or an `<option>` label. In markup, put the value in `<bdi>`, or an element
 * with `dir="auto"`, instead.
 *
 * @param text - The value, such as a user's name for a recipe.
 * @returns The value between the isolates.
 */
export function isolate(text: string): string {
  return `\u2068${text}\u2069`;
}
