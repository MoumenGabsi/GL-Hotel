import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Exclusion,
  Index,
  ManyToOne,
  OneToMany,
  OneToOne,
  PrimaryColumn,
  PrimaryGeneratedColumn,
  type Relation,
  UpdateDateColumn,
} from 'typeorm';
import { Invoice } from './billing.entity.js';
import { ReservationSource, ReservationStatus } from './enums.js';
import { Promotion } from './promotion.entity.js';
import { Room } from './room.entity.js';
import { User } from './user.entity.js';

export const NO_OVERLAP_CONSTRAINT = 'reservations_no_overlap';

@Entity('reservations')
@Check('reservations_dates_ordered', 'check_out > check_in')
@Check('reservations_guests_positive', 'guests > 0')
@Check('reservations_total_positive', 'total_millimes > 0')
@Check(
  'reservations_has_customer',
  'user_id IS NOT NULL OR (guest_name IS NOT NULL AND guest_phone IS NOT NULL)',
)
// PostgreSQL itself refuses a double booking (error 23P01), even when two
// requests arrive together. '[)' leaves the departure day free for an arrival.
@Exclusion(
  NO_OVERLAP_CONSTRAINT,
  `USING gist (room_id WITH =, daterange(check_in, check_out, '[)') WITH &&) WHERE (status <> 'cancelled')`,
)
export class Reservation {
  @PrimaryGeneratedColumn('identity')
  id: number;

  @Column({ type: 'varchar', length: 30, unique: true })
  number: string;

  @Column({ type: 'integer' })
  roomId: number;

  @ManyToOne(() => Room, { onDelete: 'RESTRICT' })
  room: Relation<Room>;

  /** Client account; null for a guest booked at the desk or by phone. */
  @Index()
  @Column({ type: 'integer', nullable: true })
  userId: number | null;

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  user: Relation<User> | null;

  @Column({ type: 'varchar', length: 120, nullable: true })
  guestName: string | null;

  @Column({ type: 'varchar', length: 30, nullable: true })
  guestPhone: string | null;

  /** Staff member who made the booking, if any. */
  @Column({ type: 'integer', nullable: true })
  createdById: number | null;

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  createdBy: Relation<User> | null;

  /** Calendar dates, YYYY-MM-DD. */
  @Index()
  @Column({ type: 'date' })
  checkIn: string;

  @Index()
  @Column({ type: 'date' })
  checkOut: string;

  @Column({ type: 'integer' })
  guests: number;

  @Column({
    type: 'enum',
    enum: ReservationStatus,
    enumName: 'reservation_status',
    default: ReservationStatus.Confirmed,
  })
  status: ReservationStatus;

  @Column({
    type: 'enum',
    enum: ReservationSource,
    enumName: 'reservation_source',
  })
  source: ReservationSource;

  /** Sum of the frozen night prices. */
  @Column({ type: 'integer' })
  totalMillimes: number;

  /** Random value carried by the check-in QR code (GH-18). */
  @Column({
    type: 'varchar',
    length: 64,
    nullable: true,
    unique: true,
    select: false,
  })
  qrToken: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  checkedInAt: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  checkedOutAt: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  cancelledAt: Date | null;

  @OneToMany(() => ReservationNight, (night) => night.reservation)
  nights: Relation<ReservationNight[]>;

  /** Null until it is issued. The column is in `invoices`. */
  @OneToOne(() => Invoice, (invoice) => invoice.reservation)
  invoice: Relation<Invoice> | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}

/** Price of one night, frozen when the reservation is confirmed. */
@Entity('reservation_nights')
@Check(
  'reservation_nights_price_valid',
  'price_millimes > 0 AND price_millimes <= base_price_millimes',
)
export class ReservationNight {
  @PrimaryColumn({ type: 'integer' })
  reservationId: number;

  @PrimaryColumn({ type: 'date' })
  night: string;

  @ManyToOne(() => Reservation, (reservation) => reservation.nights, {
    onDelete: 'CASCADE',
  })
  reservation: Relation<Reservation>;

  /** Before promotion. */
  @Column({ type: 'integer' })
  basePriceMillimes: number;

  /** After promotion: what the client pays. */
  @Column({ type: 'integer' })
  priceMillimes: number;

  @Column({ type: 'integer', nullable: true })
  promotionId: number | null;

  @ManyToOne(() => Promotion, { onDelete: 'SET NULL' })
  promotion: Relation<Promotion> | null;
}
