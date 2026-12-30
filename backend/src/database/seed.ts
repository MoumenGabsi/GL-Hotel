import type { DataSource } from 'typeorm';
import { hashPassword } from '../common/password.js';
import { newQrToken } from '../common/qr-token.js';
import { splitTax, toBasisPoints } from '../common/tax.js';
import {
  Amenity,
  DiscountType,
  Invoice,
  Payment,
  PaymentMethod,
  Promotion,
  Reservation,
  ReservationNight,
  ReservationSource,
  ReservationStatus,
  Room,
  RoomStatus,
  RoomType,
  User,
  UserRole,
} from './entities/index.js';

/** Calendar date at the hotel, `offset` days from today. */
function day(offset: number): string {
  const today = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Tunis',
  }).format(new Date());
  const date = new Date(`${today}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}

/** Fills an empty database with test data. Returns false if it has users. */
export async function seed(
  dataSource: DataSource,
  password: string,
): Promise<boolean> {
  const passwordHash = await hashPassword(password);

  return dataSource.transaction(async (db) => {
    if (await db.exists(User)) return false;

    const [client, receptionist] = await db.save(User, [
      {
        name: 'Client Test',
        email: 'client@g-hotel.test',
        phone: '+216 20 000 001',
        role: UserRole.Client,
        passwordHash,
      },
      {
        name: 'Réception Test',
        email: 'reception@g-hotel.test',
        phone: '+216 20 000 002',
        role: UserRole.Receptionist,
        passwordHash,
      },
      {
        name: 'Admin Test',
        email: 'admin@g-hotel.test',
        phone: '+216 20 000 003',
        role: UserRole.Admin,
        passwordHash,
      },
    ]);

    const [single, double, suite] = await db.save(RoomType, [
      { name: 'Simple' },
      { name: 'Double' },
      { name: 'Suite' },
    ]);
    const [wifi, seaView, airCon, tv] = await db.save(Amenity, [
      { name: 'Wi-Fi' },
      { name: 'Vue mer' },
      { name: 'Climatisation' },
      { name: 'Télévision' },
    ]);

    const room = (
      number: string,
      type: RoomType,
      capacity: number,
      pricePerNightMillimes: number,
      amenities: Amenity[],
      status = RoomStatus.Free,
    ) => ({
      number,
      type,
      capacity,
      pricePerNightMillimes,
      amenities,
      status,
      // Older than the past stays, for the occupancy of the dashboard.
      createdAt: new Date(`${day(-90)}T12:00:00Z`),
    });
    const [r101, r102, r201, r202] = await db.save(Room, [
      room('101', single, 1, 90_000, [wifi]),
      room('102', single, 1, 95_000, [wifi, tv], RoomStatus.ToClean),
      room('201', double, 2, 150_000, [wifi, airCon], RoomStatus.Occupied),
      room('202', double, 2, 165_000, [wifi, airCon, seaView]),
      room('301', suite, 4, 320_000, [wifi, airCon, seaView, tv]),
    ]);

    const promotion = await db.save(Promotion, {
      name: 'Offre Double -10 %',
      discountType: DiscountType.Percentage,
      discountValue: 10,
      startsOn: day(0),
      endsOn: day(30),
      roomTypes: [double],
      rooms: [],
    });

    const book = async (
      number: string,
      booked: Room,
      from: number,
      to: number,
      details: Partial<Reservation>,
      discountPercent = 0,
    ) => {
      const base = booked.pricePerNightMillimes;
      const price = Math.round((base * (100 - discountPercent)) / 100);
      const reservation = await db.save(Reservation, {
        number,
        roomId: booked.id,
        checkIn: day(from),
        checkOut: day(to),
        guests: 1,
        source: ReservationSource.Online,
        totalMillimes: price * (to - from),
        qrToken: newQrToken(),
        ...details,
      });
      await db.insert(
        ReservationNight,
        Array.from({ length: to - from }, (_, i) => ({
          reservationId: reservation.id,
          night: day(from + i),
          basePriceMillimes: base,
          priceMillimes: price,
          promotionId: discountPercent ? promotion.id : null,
        })),
      );
      return reservation;
    };

    const now = new Date();
    const past = await book('TEST-0001', r102, -5, -2, {
      userId: client.id,
      status: ReservationStatus.CheckedOut,
      checkedInAt: new Date(`${day(-5)}T14:00:00Z`),
      checkedOutAt: new Date(`${day(-2)}T10:00:00Z`),
    });
    await book('TEST-0002', r201, -1, 2, {
      guestName: 'Passant Test',
      guestPhone: '+216 20 000 004',
      createdById: receptionist.id,
      source: ReservationSource.OnSite,
      guests: 2,
      status: ReservationStatus.CheckedIn,
      checkedInAt: now,
    });
    await book(
      'TEST-0003',
      r202,
      7,
      10,
      { userId: client.id, guests: 2 },
      promotion.discountValue,
    );
    await book('TEST-0004', r101, 3, 5, {
      userId: client.id,
      status: ReservationStatus.Cancelled,
      cancelledAt: now,
    });

    const taxBasisPoints = toBasisPoints(7);
    const invoice = await db.save(Invoice, {
      number: 'TEST-F-0001',
      reservationId: past.id,
      ...splitTax(past.totalMillimes, taxBasisPoints),
      taxBasisPoints,
      totalMillimes: past.totalMillimes,
    });
    await db.insert(Payment, {
      invoiceId: invoice.id,
      method: PaymentMethod.Cash,
      amountMillimes: invoice.totalMillimes,
      receivedById: receptionist.id,
    });
    return true;
  });
}
