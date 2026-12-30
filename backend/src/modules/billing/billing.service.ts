import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, type EntityManager, Like } from 'typeorm';
import { hotelToday } from '../../common/hotel-date.js';
import { splitTax, toBasisPoints } from '../../common/tax.js';
import {
  Invoice,
  Payment,
  Reservation,
  ReservationStatus,
} from '../../database/entities/index.js';
import type { PaymentDto } from './dto/payment.dto.js';
import { balance, toInvoiceView } from './invoice-view.js';

const DEFAULT_TAX_PERCENT = 7;
/** Any number, as long as only this service uses it. */
const NUMBERING_LOCK = 19_001;

/** Invoices and the payments received at the desk. No online payment, and no card data. */
@Injectable()
export class BillingService {
  /** Included in every price. An invoice keeps the rate it was issued with. */
  private readonly taxBasisPoints: number;

  constructor(
    config: ConfigService,
    @InjectDataSource() private readonly dataSource: DataSource,
  ) {
    const percent = config.get<string>('TAX_RATE_PERCENT');
    this.taxBasisPoints = toBasisPoints(
      percent ? Number(percent) : DEFAULT_TAX_PERCENT,
    );
    if (!(this.taxBasisPoints >= 0 && this.taxBasisPoints <= 10_000)) {
      throw new Error('TAX_RATE_PERCENT must be from 0 to 100.');
    }
  }

  /** Null until the invoice is issued. */
  async find(reservationId: number) {
    const db = this.dataSource.manager;
    if (!(await db.existsBy(Reservation, { id: reservationId }))) {
      throw reservationNotFound();
    }
    return findView(db, reservationId);
  }

  /** From then on, the client can no longer change or cancel the stay online: its price is billed. */
  issue(reservationId: number) {
    return this.dataSource.transaction(async (db) => {
      const reservation = await db.findOne(Reservation, {
        where: { id: reservationId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!reservation) throw reservationNotFound();
      if (reservation.status === ReservationStatus.Cancelled) {
        throw new ConflictException('This reservation is cancelled.');
      }
      if (await db.existsBy(Invoice, { reservationId })) {
        throw new ConflictException('This reservation already has an invoice.');
      }
      const { totalMillimes } = reservation;
      await db.insert(Invoice, {
        number: await nextNumber(db),
        reservationId,
        ...splitTax(totalMillimes, this.taxBasisPoints),
        taxBasisPoints: this.taxBasisPoints,
        totalMillimes,
      });
      return (await findView(db, reservationId))!;
    });
  }

  pay(
    reservationId: number,
    { method, amountMillimes, expectedRemainingMillimes }: PaymentDto,
    receivedById: number,
  ) {
    return this.dataSource.transaction(async (db) => {
      const invoice = await db.findOne(Invoice, {
        where: { reservationId },
        // Simultaneous payments wait here, so they cannot exceed the total together.
        lock: { mode: 'pessimistic_write' },
      });
      if (!invoice) {
        throw new NotFoundException('This reservation has no invoice yet.');
      }
      invoice.payments = await db.findBy(Payment, { invoiceId: invoice.id });
      const { remainingMillimes } = balance(invoice);
      if (remainingMillimes !== expectedRemainingMillimes) {
        throw new ConflictException(
          'Another payment was recorded in the meantime. Check what is left to pay.',
        );
      }
      if (amountMillimes > remainingMillimes) {
        throw new ConflictException(
          'This is more than what is left to pay on the invoice.',
        );
      }
      await db.insert(Payment, {
        invoiceId: invoice.id,
        method,
        amountMillimes,
        receivedById,
      });
      return (await findView(db, reservationId))!;
    });
  }
}

const reservationNotFound = () =>
  new NotFoundException('Reservation not found.');

async function findView(db: EntityManager, reservationId: number) {
  const invoice = await db.findOne(Invoice, {
    where: { reservationId },
    relations: {
      payments: { receivedBy: true },
      reservation: {
        nights: { promotion: true },
        room: { type: true },
        user: true,
      },
    },
    // The room may have been deleted since.
    withDeleted: true,
  });
  return invoice && toInvoiceView(invoice);
}

/** INV-2027-00001, then 00002: no gap and no repeat within a year, even with simultaneous invoices. */
async function nextNumber(db: EntityManager): Promise<string> {
  await db.query('SELECT pg_advisory_xact_lock($1)', [NUMBERING_LOCK]);
  const prefix = `INV-${hotelToday().slice(0, 4)}-`;
  const last = await db.findOne(Invoice, {
    where: { number: Like(`${prefix}%`) },
    order: { id: 'DESC' },
  });
  const next = last ? Number(last.number.slice(prefix.length)) + 1 : 1;
  return prefix + String(next).padStart(5, '0');
}
