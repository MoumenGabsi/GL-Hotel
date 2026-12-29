import { ReservationStatus } from '../../database/entities/index.js';
import { historyGroup } from './history.js';

describe('historyGroup', () => {
  const { Confirmed, CheckedIn, CheckedOut, Cancelled } = ReservationStatus;

  it.each([
    [Confirmed, '2030-05-11', 'upcoming'],
    [Confirmed, '2030-05-10', 'upcoming'], // leaves today
    [Confirmed, '2030-05-09', 'past'], // never came
    [CheckedIn, '2030-05-12', 'upcoming'],
    [CheckedIn, '2030-05-09', 'upcoming'], // still in the room
    [CheckedOut, '2030-05-09', 'past'],
    [CheckedOut, '2030-05-12', 'past'], // left early
    [Cancelled, '2030-05-12', 'cancelled'],
    [Cancelled, '2030-05-09', 'cancelled'],
  ])('puts a %s stay that ends on %s in %s', (status, checkOut, group) => {
    expect(historyGroup({ status, checkOut }, '2030-05-10')).toBe(group);
  });
});
