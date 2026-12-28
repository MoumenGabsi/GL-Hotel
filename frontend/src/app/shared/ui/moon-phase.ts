const NEW_MOON = Date.UTC(2000, 0, 6, 18, 14);
const LUNAR_MONTH = 29.530588853 * 24 * 60 * 60 * 1000;

/** Where the moon is in its cycle: 0 is new, 0.5 is full, just under 1 is almost new again. */
export function moonPhase(date: Date): number {
  const cycles = (date.getTime() - NEW_MOON) / LUNAR_MONTH;
  return cycles - Math.floor(cycles);
}

/** The usual name of a phase. */
export function moonPhaseName(phase: number): string {
  // The four main phases last about two days each.
  const near = (target: number) => Math.abs(phase - target) < 0.034;
  if (near(0) || near(1)) return 'new moon';
  if (near(0.25)) return 'first quarter';
  if (near(0.5)) return 'full moon';
  if (near(0.75)) return 'last quarter';
  if (phase < 0.25) return 'waxing crescent';
  if (phase < 0.5) return 'waxing gibbous';
  return phase < 0.75 ? 'waning gibbous' : 'waning crescent';
}

/** The lit part of a moon of radius 50 centred on 0,0, as an SVG path. */
export function litPath(phase: number): string {
  // Drawn for a waxing moon, lit on the right, and mirrored for a waning one.
  const waxing = phase <= 0.5;
  const age = waxing ? phase : 1 - phase;
  const width = (50 * Math.abs(Math.cos(2 * Math.PI * age))).toFixed(2);
  const outer = waxing ? 1 : 0;
  const inner = age < 0.25 ? 1 - outer : outer;
  return `M0 -50A50 50 0 0 ${outer} 0 50A${width} 50 0 0 ${inner} 0 -50Z`;
}
