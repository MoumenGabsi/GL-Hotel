import { litPath, moonPhase, moonPhaseName } from './moon-phase';

describe('moon phase', () => {
  it.each([
    ['2024-01-11T11:57Z', 'new moon'],
    ['2024-01-18T03:53Z', 'first quarter'],
    ['2024-01-25T17:54Z', 'full moon'],
    ['2024-02-02T23:18Z', 'last quarter'],
    ['2024-01-14T12:00Z', 'waxing crescent'],
    ['2024-01-30T12:00Z', 'waning gibbous'],
  ])('names the moon of %s', (date, name) => {
    expect(moonPhaseName(moonPhase(new Date(date)))).toBe(name);
  });

  it('lights the right side while waxing and the left side while waning', () => {
    // The first arc is the outer edge: 1 goes down the right side, 0 down the left.
    expect(litPath(0.1)).toMatch(/^M0 -50A50 50 0 0 1 0 50/);
    expect(litPath(0.9)).toMatch(/^M0 -50A50 50 0 0 0 0 50/);
  });
});
