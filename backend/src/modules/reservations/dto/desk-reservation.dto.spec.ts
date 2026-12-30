import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { ReservationSource } from '../../../database/entities/index.js';
import { DeskReservationDto } from './desk-reservation.dto.js';

const validGuest = () => ({
  roomId: 1,
  checkIn: '2026-06-10',
  checkOut: '2026-06-12',
  guests: 2,
  expectedTotalMillimes: 120000,
  source: ReservationSource.OnSite,
  guestName: 'Alice Martin',
  guestPhone: '+216 12 345 678',
});

async function errors(payload: Record<string, unknown>) {
  const item = plainToInstance(DeskReservationDto, payload);
  const violations = await validate(item);
  return violations.flatMap((e) => Object.keys(e.constraints ?? {}));
}

describe('DeskReservationDto', () => {
  it('accepts an on-site booking for a guest', async () => {
    expect(await errors(validGuest())).toEqual([]);
  });

  it('accepts a phone booking for an existing client', async () => {
    expect(
      await errors({
        roomId: 1,
        checkIn: '2026-06-10',
        checkOut: '2026-06-12',
        guests: 1,
        expectedTotalMillimes: 50000,
        source: ReservationSource.Phone,
        userId: 42,
      }),
    ).toEqual([]);
  });

  it('refuses an online source at the desk', async () => {
    expect(
      await errors({ ...validGuest(), source: ReservationSource.Online }),
    ).toContain('isIn');
  });

  it('refuses a guest booking without contact details', async () => {
    const e = await errors({
      roomId: 1,
      checkIn: '2026-06-10',
      checkOut: '2026-06-12',
      guests: 1,
      expectedTotalMillimes: 50000,
      source: ReservationSource.OnSite,
    });
    expect(e).toContain('isString');
    expect(e).toContain('isLength');
  });

  it('refuses an invalid guest phone', async () => {
    expect(await errors({ ...validGuest(), guestPhone: 'ab' })).toEqual(
      expect.arrayContaining(['matches', 'isLength']),
    );
  });

  it('refuses negative or missing stay fields', async () => {
    const e = await errors({
      ...validGuest(),
      guests: 0,
      expectedTotalMillimes: -1,
      roomId: 0,
    });
    expect(e).toContain('min');
  });
});
