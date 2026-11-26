import type { Property, RoomType, SearchFilters } from './types';

export function filterProperties(
  propertyList: Property[],
  query: string,
  filters: SearchFilters,
): Property[] {
  const normalizedQuery = query.trim().toLowerCase();
  const minimum = filters.minPrice.trim() ? Number(filters.minPrice) : null;
  const maximum = filters.maxPrice.trim() ? Number(filters.maxPrice) : null;
  const minimumRating = filters.rating === 'Any' ? null : Number(filters.rating.replace('+', ''));

  return propertyList.filter((property) => {
    const searchText = `${property.name} ${property.area} ${property.location}`.toLowerCase();
    const matchesQuery = !normalizedQuery || searchText.includes(normalizedQuery);
    const matchesKind = filters.kind === 'All' || property.kind.toLowerCase() === filters.kind.toLowerCase();
    const matchesMinimum = minimum === null || !Number.isFinite(minimum) || property.price >= minimum;
    const matchesMaximum = maximum === null || !Number.isFinite(maximum) || property.price <= maximum;
    const matchesRating = minimumRating === null || !Number.isFinite(minimumRating) || property.rating >= minimumRating;
    const matchesAmenities = filters.amenities.every((amenity) => property.amenities.includes(amenity));
    return matchesQuery && matchesKind && matchesMinimum && matchesMaximum && matchesRating && matchesAmenities;
  });
}

export function calculateNights(checkIn: string, checkOut: string): number {
  const start = new Date(checkIn).getTime();
  const end = new Date(checkOut).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return 1;
  return Math.max(1, Math.ceil((end - start) / 86400000));
}

export function calculateBookingTotal(pricePerNight: number, nights: number, fees = 25): number {
  const safePrice = Number.isFinite(pricePerNight) && pricePerNight > 0 ? pricePerNight : 0;
  const safeNights = Number.isFinite(nights) && nights > 0 ? Math.ceil(nights) : 1;
  const safeFees = Number.isFinite(fees) && fees >= 0 ? fees : 0;
  return safePrice * safeNights + safeFees;
}

/** Calculates the accommodation charge. Yearly room rates are billed in whole 365-day periods. */
export function calculateRoomCharge(roomType: RoomType | undefined, fallbackDailyPrice: number, nights: number): number {
  const safeNights = Number.isFinite(nights) && nights > 0 ? Math.ceil(nights) : 0;
  if (!safeNights) return 0;
  if (!roomType) return Math.max(0, fallbackDailyPrice) * safeNights;
  const units = roomType.pricePeriod === 'year' ? Math.max(1, Math.ceil(safeNights / 365)) : safeNights;
  return Math.max(0, roomType.price) * units;
}

export function getRoomRateLabel(roomType?: RoomType): string {
  if (!roomType) return 'per night';
  return roomType.pricePeriod === 'year' ? 'per year' : 'per night';
}
