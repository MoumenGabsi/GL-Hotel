import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export interface Mail {
  to: string;
  subject: string;
  text: string;
}

/** The only place that sends e-mails. In development, they are printed in the logs instead. */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);

  constructor(private readonly config: ConfigService) {}

  send({ to, subject, text }: Mail): void {
    if (this.config.get('NODE_ENV') === 'production') {
      // To do: connect an e-mail service. Personal data must never reach production logs.
      this.logger.error('E-mail not sent: no e-mail service is set up.');
      return;
    }
    this.logger.warn(`[DEV] E-mail to ${to}\nSubject: ${subject}\n\n${text}`);
  }
}
