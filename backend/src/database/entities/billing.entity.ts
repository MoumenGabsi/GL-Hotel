import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  OneToOne,
  PrimaryGeneratedColumn,
  type Relation,
} from 'typeorm';
import { PaymentMethod } from './enums.js';
import { Reservation } from './reservation.entity.js';
import { User } from './user.entity.js';

/** Unpaid, partial or paid is worked out from the payments, never stored. */
@Entity('invoices')
@Check('invoices_tax_rate_valid', 'tax_basis_points BETWEEN 0 AND 10000')
@Check(
  'invoices_total_consistent',
  'subtotal_millimes > 0 AND tax_millimes >= 0 AND total_millimes = subtotal_millimes + tax_millimes',
)
export class Invoice {
  @PrimaryGeneratedColumn('identity')
  id: number;

  @Column({ type: 'varchar', length: 30, unique: true })
  number: string;

  /** One invoice per reservation: @OneToOne adds the unique constraint. */
  @Column({ type: 'integer' })
  reservationId: number;

  @OneToOne(() => Reservation, (reservation) => reservation.invoice, {
    onDelete: 'RESTRICT',
  })
  @JoinColumn()
  reservation: Relation<Reservation>;

  /** After promotions, before tax. */
  @Column({ type: 'integer' })
  subtotalMillimes: number;

  /** The rate when it was issued: 7 % is 700. */
  @Column({ type: 'integer', default: 0 })
  taxBasisPoints: number;

  @Column({ type: 'integer' })
  taxMillimes: number;

  @Column({ type: 'integer' })
  totalMillimes: number;

  @OneToMany(() => Payment, (payment) => payment.invoice)
  payments: Relation<Payment[]>;

  @CreateDateColumn({ type: 'timestamptz' })
  issuedAt: Date;
}

/** No card data here, ever: only how the client paid. */
@Entity('payments')
@Check('payments_amount_positive', 'amount_millimes > 0')
export class Payment {
  @PrimaryGeneratedColumn('identity')
  id: number;

  @Index()
  @Column({ type: 'integer' })
  invoiceId: number;

  @ManyToOne(() => Invoice, (invoice) => invoice.payments, {
    onDelete: 'RESTRICT',
  })
  invoice: Relation<Invoice>;

  @Column({ type: 'enum', enum: PaymentMethod, enumName: 'payment_method' })
  method: PaymentMethod;

  @Column({ type: 'integer' })
  amountMillimes: number;

  @Column({ type: 'integer', nullable: true })
  receivedById: number | null;

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  receivedBy: Relation<User> | null;

  @Index()
  @CreateDateColumn({ type: 'timestamptz' })
  paidAt: Date;
}
