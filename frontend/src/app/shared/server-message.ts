import { HttpErrorResponse } from '@angular/common/http';

/** The reason given by the server for refusing a request, or a general message. */
export function serverMessage(error: HttpErrorResponse): string {
  const message: unknown = error.error?.message;
  if (error.status >= 400 && error.status < 500 && message) {
    return Array.isArray(message) ? message.join('. ') : String(message);
  }
  return 'Something went wrong. Please try again.';
}
