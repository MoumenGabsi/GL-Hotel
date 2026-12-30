import { BadRequestException, NotFoundException } from '@nestjs/common';
import { ReservationSource, UserRole } from '../../database/entities/index.js';
import { ReceptionReservationsController } from './reception-reservations.controller.js';

describe('ReceptionReservationsController', () => {
  const reservations = { quote: vi.fn(), book: vi.fn() };
  const users = {
    searchClients: vi.fn(),
    findActiveClientById: vi.fn(),
    toClientSummary: vi.fn((u: any) => ({
      id: u.id,
      nom: u.name,
      email: u.email,
      telephone: u.phone,
    })),
  };
  const qr = { sendConfirmation: vi.fn() };
  const controller = new ReceptionReservationsController(
    reservations as any,
    users as any,
    {} as any,
    qr as any,
  );

  const req = { user: { id: 99, role: UserRole.Receptionist } } as any;
  const quote = { totalMillimes: 120000, nights: [] };
  const view = { id: 7, number: 'RES-1' };

  beforeEach(() => {
    vi.resetAllMocks();
  });

  it('quotes a stay through the shared reservations service', async () => {
    reservations.quote.mockResolvedValue(quote);
    const dto = {
      roomId: 1,
      checkIn: '2026-06-10',
      checkOut: '2026-06-12',
      guests: 2,
    } as any;
    await expect(controller.quote(dto)).resolves.toEqual({ quote });
    expect(reservations.quote).toHaveBeenCalledWith(dto);
  });

  it('books for an existing client, recording source and staff id', async () => {
    users.findActiveClientById.mockResolvedValue({
      id: 42,
      name: 'Alice',
      email: 'a@b.c',
      phone: '1',
    });
    reservations.book.mockResolvedValue(view);

    const body = {
      roomId: 1,
      checkIn: '2026-06-10',
      checkOut: '2026-06-12',
      guests: 2,
      expectedTotalMillimes: 120000,
      source: ReservationSource.OnSite,
      userId: 42,
    } as any;

    await expect(controller.book(req, body)).resolves.toEqual({
      reservation: view,
    });
    expect(reservations.book).toHaveBeenCalledWith({
      roomId: 1,
      checkIn: '2026-06-10',
      checkOut: '2026-06-12',
      guests: 2,
      expectedTotalMillimes: 120000,
      source: ReservationSource.OnSite,
      createdById: 99,
      customer: { userId: 42 },
    });
  });

  it('books for a guest with name and phone', async () => {
    reservations.book.mockResolvedValue(view);
    const body = {
      roomId: 2,
      checkIn: '2026-07-01',
      checkOut: '2026-07-03',
      guests: 1,
      expectedTotalMillimes: 80000,
      source: ReservationSource.Phone,
      guestName: ' Bob ',
      guestPhone: ' 555 000 ',
    } as any;

    await controller.book(req, body);
    expect(reservations.book).toHaveBeenCalledWith(
      expect.objectContaining({
        source: ReservationSource.Phone,
        createdById: 99,
        customer: { guestName: 'Bob', guestPhone: '555 000' },
      }),
    );
  });

  it('refuses booking when the client account does not exist', async () => {
    users.findActiveClientById.mockResolvedValue(null);
    await expect(
      controller.book(req, {
        roomId: 1,
        checkIn: '2026-06-10',
        checkOut: '2026-06-12',
        guests: 1,
        expectedTotalMillimes: 1,
        source: ReservationSource.OnSite,
        userId: 999,
      } as any),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(reservations.book).not.toHaveBeenCalled();
  });

  it('refuses mixing an account and guest details', async () => {
    users.findActiveClientById.mockResolvedValue({ id: 1 });
    await expect(
      controller.book(req, {
        roomId: 1,
        checkIn: '2026-06-10',
        checkOut: '2026-06-12',
        guests: 1,
        expectedTotalMillimes: 1,
        source: ReservationSource.OnSite,
        userId: 1,
        guestName: 'X',
        guestPhone: '1',
      } as any),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('searches clients and returns safe summaries', async () => {
    users.searchClients.mockResolvedValue([
      { id: 1, name: 'Alice', email: 'a@b.c', phone: '1' },
    ]);
    await expect(
      controller.searchClients({ query: 'ali', limit: 5 } as any),
    ).resolves.toEqual({
      clients: [{ id: 1, nom: 'Alice', email: 'a@b.c', telephone: '1' }],
    });
    expect(users.searchClients).toHaveBeenCalledWith('ali', 5);
  });
});
