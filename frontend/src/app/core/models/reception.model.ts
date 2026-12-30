import { Quote, ReservationStatus } from './reservation.model';
import { RoomType } from './room.model';

export interface Customer {
  name: string;
  phone: string | null;
  /** Null for a guest without an account. */
  email: string | null;
}

/** A reservation in a list for the staff. */
export interface ReceptionSummary {
  id: number;
  number: string;
  status: ReservationStatus;
  source: 'online' | 'on_site' | 'phone';
  customer: Customer;
  room: { id: number; number: string; type: RoomType };
  checkIn: string;
  checkOut: string;
  guests: number;
  totalMillimes: number;
}

export interface ReceptionReservation
  extends ReceptionSummary, Pick<Quote, 'nights' | 'usualTotalMillimes'> {
  checkedInAt: string | null;
  checkedOutAt: string | null;
}

/** An arrival or a departure of the day. */
export interface DayStay extends ReceptionSummary {
  /** Null while there is no invoice. */
  payment: PaymentStatus | null;
}

export type PaymentMethod = 'cash' | 'card';
export type PaymentStatus = 'unpaid' | 'partial' | 'paid';

export interface Payment {
  id: number;
  method: PaymentMethod;
  amountMillimes: number;
  paidAt: string;
  receivedBy: string | null;
}

export interface Invoice {
  number: string;
  issuedAt: string;
  reservationNumber: string;
  customer: Customer;
  room: { number: string; type: RoomType };
  checkIn: string;
  checkOut: string;
  guests: number;
  nights: {
    night: string;
    basePriceMillimes: number;
    priceMillimes: number;
    promotion: string | null;
  }[];
  /** Without promotions, tax included. */
  usualTotalMillimes: number;
  discountMillimes: number;
  /** Without the tax. */
  subtotalMillimes: number;
  taxPercent: number;
  taxMillimes: number;
  /** What the client pays, tax included. */
  totalMillimes: number;
  paidMillimes: number;
  remainingMillimes: number;
  status: PaymentStatus;
  payments: Payment[];
}

export const SOURCE_LABELS: Record<ReceptionSummary['source'], string> = {
  online: 'Online',
  on_site: 'On site',
  phone: 'By phone',
};

export const METHOD_LABELS: Record<PaymentMethod, string> = { cash: 'Cash', card: 'Card' };

export const PAYMENT_STATUSES = {
  unpaid: { label: 'Unpaid', tone: 'attention' },
  partial: { label: 'Partly paid', tone: 'attention' },
  paid: { label: 'Paid', tone: 'success' },
} as const;
