import { expect, it } from 'vitest';
import { summarizePackages } from './summarizePackages';

it('counts only bookable credits on active courses and keeps booked lessons separate', () => {
  const car = { status: 'ACTIVE', lessonsTotal: 20, lessonsUsed: 0, lessonsBooked: 5, lessonsLeftToBook: 15 };
  expect(summarizePackages([car]).totals.left).toBe(15);
  const scooter = { status: 'ACTIVE', lessonsTotal: 10, lessonsUsed: 3, lessonsBooked: 1, lessonsLeftToBook: 6 };
  expect(summarizePackages([car, scooter, { ...car, status: 'CANCELLED' }]).totals)
    .toEqual({ left: 21, booked: 6, used: 3, total: 30 });
  expect(summarizePackages().totals.left).toBe(0);
});
