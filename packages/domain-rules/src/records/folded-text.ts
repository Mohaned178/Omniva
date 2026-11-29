/** Text compared without regard to case or spacing: trimmed, runs of spaces made one, lower case. */
export function foldedText(text: string): string {
  return text.trim().replace(/\s+/gu, ' ').toLowerCase();
}
