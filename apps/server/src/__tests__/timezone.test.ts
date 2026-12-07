import { describe, it, expect } from 'vitest';
import { zonedLocalToUtc } from '../modules/appointments/availability.service';

describe('IANA Timezone Conversion', () => {
  it('converts Asia/Kolkata 10:00 to 04:30 UTC', () => {
    const utc = zonedLocalToUtc('2026-12-10', '10:00', 'Asia/Kolkata');
    expect(utc.toISOString()).toBe('2026-12-10T04:30:00.000Z');
  });

  it('handles America/New_York DST vs Standard Time', () => {
    // Winter (EST, UTC-5)
    const winter = zonedLocalToUtc('2026-01-15', '10:00', 'America/New_York');
    expect(winter.toISOString()).toBe('2026-01-15T15:00:00.000Z');

    // Summer (EDT, UTC-4)
    const summer = zonedLocalToUtc('2026-07-15', '10:00', 'America/New_York');
    expect(summer.toISOString()).toBe('2026-07-15T14:00:00.000Z');
  });
});
