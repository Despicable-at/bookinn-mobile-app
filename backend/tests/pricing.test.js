const test = require('node:test');
const assert = require('node:assert/strict');
const { bookingUnits, calculateBookingAmount, parseDateOnly } = require('../src/utils/pricing');

function datePlus(days) {
  const date = new Date();
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

test('parseDateOnly rejects invalid dates', () => {
  assert.throws(() => parseDateOnly('2026-02-30', 'date'));
  assert.throws(() => parseDateOnly('01-02-2026', 'date'));
});

test('nightly booking price uses number of nights and units', () => {
  const result = calculateBookingAmount({ price: 250, period: 'night', checkIn: datePlus(5), checkOut: datePlus(8), units: 2, feePercent: 0.05 });
  assert.equal(result.billingUnits, 3);
  assert.equal(result.accommodationSubtotal, 1500);
  assert.equal(result.fees, 75);
  assert.equal(result.total, 1575);
});

test('annual booking requires at least 365 days and bills complete years', () => {
  assert.throws(() => bookingUnits(datePlus(10), datePlus(374), 'year'), /minimum stay of one year/);
  const result = calculateBookingAmount({ price: 9600, period: 'year', checkIn: datePlus(10), checkOut: datePlus(740), units: 2 });
  assert.equal(result.billingUnits, 2);
  assert.equal(result.accommodationSubtotal, 38400);
});

test('past check-in dates are rejected', () => {
  const past = new Date();
  past.setUTCDate(past.getUTCDate() - 2);
  const start = past.toISOString().slice(0, 10);
  const end = datePlus(2);
  assert.throws(() => bookingUnits(start, end, 'night'), /Past check-in dates/);
});
