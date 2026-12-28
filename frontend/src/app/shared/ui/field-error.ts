import { AbstractControl } from '@angular/forms';

/**
 * The message to show under a field, or '' while it is valid or not visited yet.
 * `messages` is one text for any error, or one per validator, the first that fails being shown.
 */
export function fieldError(
  control: AbstractControl,
  messages: string | Record<string, string>,
): string {
  if (!control.touched || !control.invalid) return '';
  if (typeof messages === 'string') return messages;
  const failed = Object.keys(messages).find((validator) => control.hasError(validator));
  return failed ? messages[failed] : '';
}
