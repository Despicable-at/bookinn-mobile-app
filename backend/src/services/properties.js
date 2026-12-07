const { query } = require('../db/pool');

async function hydrateProperty(row) {
  const [images, amenities, rooms] = await Promise.all([
    query('SELECT id, image_url AS url, alt_text, sort_order, is_cover FROM property_images WHERE property_id = $1 ORDER BY sort_order, created_at', [row.id]),
    query('SELECT amenity FROM property_amenities WHERE property_id = $1 ORDER BY amenity', [row.id]),
    query(
      `SELECT rt.id, rt.name, rt.description, rt.capacity, rt.price::float8 AS price, rt.currency,
              rt.price_period, rt.available_units, rt.unit_label, rt.is_active
         FROM room_types rt WHERE rt.property_id = $1 ORDER BY rt.created_at`,
      [row.id],
    ),
  ]);
  const roomTypes = await Promise.all(rooms.rows.map(async (room) => {
    const [roomImages, roomAmenities] = await Promise.all([
      query('SELECT id, image_url AS url, alt_text, sort_order FROM room_type_images WHERE room_type_id = $1 ORDER BY sort_order, created_at', [room.id]),
      query('SELECT amenity FROM room_type_amenities WHERE room_type_id = $1 ORDER BY amenity', [room.id]),
    ]);
    return {
      id: room.id, name: room.name, description: room.description, capacity: room.capacity, price: Number(room.price),
      currency: room.currency, pricePeriod: room.price_period, availableUnits: room.available_units, unitLabel: room.unit_label,
      isActive: room.is_active, photos: roomImages.rows.map((image) => image.url), amenities: roomAmenities.rows.map((item) => item.amenity),
    };
  }));
  const roomPrices = roomTypes.filter((room) => room.is_active).map((room) => ({ price: room.price, period: room.price_period }));
  const lowest = roomPrices.sort((a, b) => a.price - b.price)[0];
  return {
    id: row.id,
    hostId: row.host_id,
    name: row.name,
    kind: ({ apartment: 'Apartment', hotel: 'Hotel', hostel: 'Hostel', guest_house: 'Guest house' })[row.property_type] || row.property_type,
    description: row.description,
    address: row.address,
    area: row.area || row.city,
    location: [row.city, row.region].filter(Boolean).join(', '),
    city: row.city,
    region: row.region,
    countryCode: row.country_code,
    latitude: row.latitude === null ? null : Number(row.latitude),
    longitude: row.longitude === null ? null : Number(row.longitude),
    googlePlaceId: row.google_place_id,
    baths: row.general_bathrooms,
    sqft: row.floor_area_sqm ? Number(row.floor_area_sqm) : null,
    rating: Number(row.rating_average),
    reviews: row.rating_count,
    featured: row.featured,
    status: row.status,
    images: images.rows,
    photos: images.rows.map((image) => image.url),
    amenities: amenities.rows.map((item) => item.amenity),
    roomTypes,
    price: lowest?.price ?? null,
    pricePeriod: lowest?.period ?? null,
  };
}

async function hydrateMany(rows) {
  return Promise.all(rows.map(hydrateProperty));
}

module.exports = { hydrateProperty, hydrateMany };
