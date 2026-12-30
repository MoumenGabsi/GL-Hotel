/** For `ILIKE`: any text that contains this one. `%` and `_` typed by the user are plain characters. */
export const containing = (text: string): string =>
  `%${text.trim().replace(/[%_\\]/g, '\\$&')}%`;
