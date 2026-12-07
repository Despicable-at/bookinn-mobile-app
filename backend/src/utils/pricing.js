const DAY_MS = 86_400_000;

function parseDateOnly(value, fieldName) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error(`${fieldName} must use YYYY-MM-DD.`);
  const date = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) throw new Error(`${fieldName} is not a valid calendar date.`);
  return date;
}

function bookingUnits(checkInValue, checkOutValue, period) {
  const checkIn = parseDateOnly(checkInValue, 'checkIn');
  const checkOut = parseDateOnly(checkOutValue, 'checkOut');
  const days = Math.round((checkOut - checkIn) / DAY_MS);
  if (days < 1) throw new Error('Check-out must be after check-in.');
  if (checkIn < new Date(`${new Date().toISOString().slice(0, 10)}T00:00:00.000Z`)) throw new Error('Past check-in dates cannot be booked.');
  if (period === 'year') {
    if (days < 365) throw new Error('This room type requires a minimum stay of one year.');
    return { durationDays: days, billingUnits: Math.ceil(days / 365) };
  }
  return { durationDays: days, billingUnits: days };
}

function calculateBookingAmount({ price, period, checkIn, checkOut, units = 1, feePercent = 0 }) {
  const amount = Number(price);
  const quantity = Number(units);
  if (!Number.isFinite(amount) || amount <= 0) throw new Error('Room price must be greater than zero.');
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 20) throw new Error('Units must be a whole number from 1 to 20.');
  const { durationDays, billingUnits } = bookingUnits(checkIn, checkOut, period);
  const accommodationSubtotal = Math.round(amount * billingUnits * quantity * 100) / 100;
  const fees = Math.round(accommodationSubtotal * Math.max(0, feePercent) * 100) / 100;
  const total = Math.round((accommodationSubtotal + fees) * 100) / 100;
  return { durationDays, billingUnits, units: quantity, accommodationSubtotal, fees, total, currency: 'GHS' };
}

module.exports = { DAY_MS, parseDateOnly, bookingUnits, calculateBookingAmount };
