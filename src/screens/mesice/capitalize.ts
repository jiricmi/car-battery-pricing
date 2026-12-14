/** "listopad 2026" → "Listopad 2026", for headings and list rows. */
export function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
