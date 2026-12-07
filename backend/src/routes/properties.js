const express = require('express');
const { z } = require('zod');
const { query, withTransaction } = require('../db/pool');
const { authRequired, requireHost } = require('../middleware/auth');
const { ApiError, asyncHandler } = require('../utils/errors');
const { hydrateProperty, hydrateMany } = require('../services/properties');

const router = express.Router();
const typeMap = { Apartment: 'apartment', Hotel: 'hotel', Hostel: 'hostel', 'Guest house': 'guest_house', apartment: 'apartment', hotel: 'hotel', hostel: 'hostel', guest_house: 'guest_house' };
const roomSchema = z.object({
  name: z.string().trim().min(2).max(140),
  description: z.string().max(3000).optional().default(''),
  capacity: z.number().int().positive().nullable().optional(),
  price: z.number().positive().max(100000000),
  pricePeriod: z.enum(['night', 'year']).default('night'),
  availableUnits: z.number().int().min(0).max(10000).default(1),
  unitLabel: z.string().trim().max(40).optional().default('room'),
  amenities: z.array(z.string().trim().min(1).max(90)).max(40).optional().default([]),
  photos: z.array(z.object({ url: z.string().url().max(1000), publicId: z.string().max(255).optional(), altText: z.string().max(200).optional() })).max(12).optional().default([]),
});
const propertySchema = z.object({
  name: z.string().trim().min(2).max(180),
  kind: z.string().refine((value) => Boolean(typeMap[value]), 'Choose a valid property category.'),
  description: z.string().max(10000).optional().default(''),
  address: z.string().trim().min(3).max(500),
  area: z.string().trim().max(140).optional(),
  city: z.string().trim().min(2).max(120),
  region: z.string().trim().min(2).max(120),
  countryCode: z.string().length(2).optional().default('GH'),
  latitude: z.number().min(-90).max(90).nullable().optional(),
  longitude: z.number().min(-180).max(180).nullable().optional(),
  googlePlaceId: z.string().max(255).nullable().optional(),
  baths: z.number().int().min(0).nullable().optional(),
  sqft: z.number().positive().nullable().optional(),
  amenities: z.array(z.string().trim().min(1).max(90)).max(50).optional().default([]),
  photos: z.array(z.object({ url: z.string().url().max(1000), publicId: z.string().max(255).optional(), altText: z.string().max(200).optional(), isCover: z.boolean().optional() })).max(15).optional().default([]),
  roomTypes: z.array(roomSchema).min(1).max(50),
});

async function insertRoomType(client, propertyId, room) {
  const result = await client.query(
    `INSERT INTO room_types (property_id, name, description, capacity, price, price_period, available_units, unit_label)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
    [propertyId, room.name, room.description || '', room.capacity ?? null, room.price, room.pricePeriod, room.availableUnits, room.unitLabel || 'room'],
  );
  const roomId = result.rows[0].id;
  for (const amenity of room.amenities || []) await client.query('INSERT INTO room_type_amenities (room_type_id, amenity) VALUES ($1,$2) ON CONFLICT DO NOTHING', [roomId, amenity]);
  for (let index = 0; index < (room.photos || []).length; index += 1) {
    const photo = room.photos[index];
    await client.query('INSERT INTO room_type_images (room_type_id, image_url, storage_public_id, alt_text, sort_order) VALUES ($1,$2,$3,$4,$5)', [roomId, photo.url, photo.publicId || null, photo.altText || null, index]);
  }
  return roomId;
}

async function insertPropertyImages(client, propertyId, photos) {
  const selectedCover = photos.findIndex((photo) => photo.isCover);
  const coverIndex = selectedCover >= 0 ? selectedCover : 0;
  for (let index = 0; index < photos.length; index += 1) {
    const photo = photos[index];
    await client.query(
      `INSERT INTO property_images (property_id, image_url, storage_public_id, alt_text, sort_order, is_cover)
       VALUES ($1,$2,$3,$4,$5,$6)`,
      [propertyId, photo.url, photo.publicId || null, photo.altText || null, index, index === coverIndex],
    );
  }
}

router.get('/', asyncHandler(async (req, res) => {
  const queryText = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 120) : '';
  const rawType = typeof req.query.type === 'string' ? req.query.type : '';
  const kind = typeMap[rawType] || null;
  const minPrice = req.query.minPrice !== undefined ? Number(req.query.minPrice) : null;
  const maxPrice = req.query.maxPrice !== undefined ? Number(req.query.maxPrice) : null;
  const minRating = req.query.minRating !== undefined ? Number(req.query.minRating) : null;
  const guests = req.query.guests !== undefined ? Number(req.query.guests) : null;
  const amenities = typeof req.query.amenities === 'string' ? req.query.amenities.split(',').map((v) => v.trim()).filter(Boolean).slice(0, 20) : [];
  const values = [];
  const where = ["p.status = 'published'"];
  const add = (clause, value) => { values.push(value); where.push(clause.replaceAll('?', `$${values.length}`)); };
  if (queryText) add("(p.name ILIKE '%' || ? || '%' OR p.area ILIKE '%' || ? || '%' OR p.city ILIKE '%' || ? || '%' OR p.region ILIKE '%' || ? || '%')", queryText);
  if (kind) add('p.property_type = ?', kind);
  if (Number.isFinite(minRating)) add('p.rating_average >= ?', minRating);
  if (Number.isFinite(minPrice) || Number.isFinite(maxPrice) || Number.isFinite(guests)) {
    const roomFilters = [];
    if (Number.isFinite(minPrice)) roomFilters.push(`rt.price >= ${values.length + 1}`), values.push(minPrice);
    if (Number.isFinite(maxPrice)) roomFilters.push(`rt.price <= ${values.length + 1}`), values.push(maxPrice);
    if (Number.isFinite(guests)) roomFilters.push(`(rt.capacity IS NULL OR rt.capacity >= ${values.length + 1})`), values.push(guests);
    where.push(`EXISTS (SELECT 1 FROM room_types rt WHERE rt.property_id = p.id AND rt.is_active = true AND rt.available_units > 0 AND ${roomFilters.join(' AND ')})`);
  }
  if (amenities.length) {
    add("NOT EXISTS (SELECT 1 FROM unnest(?::text[]) a WHERE NOT EXISTS (SELECT 1 FROM property_amenities pa WHERE pa.property_id = p.id AND lower(pa.amenity) = lower(a)))", amenities);
  }
  const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
  const offset = Math.max(0, Number(req.query.offset) || 0);
  values.push(limit, offset);
  const rows = await query(
    `SELECT p.* FROM properties p WHERE ${where.join(' AND ')}
     ORDER BY p.featured DESC, p.rating_average DESC, p.created_at DESC LIMIT $${values.length - 1} OFFSET $${values.length}`,
    values,
  );
  res.json({ success: true, properties: await hydrateMany(rows.rows), pagination: { limit, offset, returned: rows.rowCount } });
}));

router.get('/mine', ...requireHost, asyncHandler(async (req, res) => {
  const rows = await query('SELECT * FROM properties WHERE host_id = $1 AND status <> \'archived\' ORDER BY created_at DESC', [req.user.id]);
  res.json({ success: true, properties: await hydrateMany(rows.rows) });
}));

router.get('/:id', asyncHandler(async (req, res) => {
  const result = await query('SELECT * FROM properties WHERE id = $1', [req.params.id]);
  const property = result.rows[0];
  if (!property) throw new ApiError(404, 'Property not found.', 'PROPERTY_NOT_FOUND');
  if (property.status !== 'published') {
    const authHeader = req.get('authorization') || '';
    if (!authHeader.startsWith('Bearer ')) throw new ApiError(404, 'Property not found.', 'PROPERTY_NOT_FOUND');
    // Draft visibility is intentionally not exposed through the public details endpoint.
    throw new ApiError(404, 'Property not found.', 'PROPERTY_NOT_FOUND');
  }
  res.json({ success: true, property: await hydrateProperty(property) });
}));

router.post('/', ...requireHost, asyncHandler(async (req, res) => {
  const input = propertySchema.parse(req.body);
  const propertyId = await withTransaction(async (client) => {
    const result = await client.query(
      `INSERT INTO properties (host_id, name, property_type, description, address, area, city, region, country_code, latitude, longitude, google_place_id, general_bathrooms, floor_area_sqm, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,'draft') RETURNING id`,
      [req.user.id, input.name, typeMap[input.kind], input.description, input.address, input.area || null, input.city, input.region, input.countryCode, input.latitude ?? null, input.longitude ?? null, input.googlePlaceId || null, input.baths ?? null, input.sqft ?? null],
    );
    const id = result.rows[0].id;
    for (const amenity of input.amenities) await client.query('INSERT INTO property_amenities (property_id, amenity) VALUES ($1,$2) ON CONFLICT DO NOTHING', [id, amenity]);
    await insertPropertyImages(client, id, input.photos);
    for (const room of input.roomTypes) await insertRoomType(client, id, room);
    await client.query("INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, details) VALUES ($1,'property_created','property',$2,$3::jsonb)", [req.user.id, id, JSON.stringify({ roomTypeCount: input.roomTypes.length })]);
    return id;
  });
  const row = await query('SELECT * FROM properties WHERE id = $1', [propertyId]);
  res.status(201).json({ success: true, property: await hydrateProperty(row.rows[0]) });
}));

router.patch('/:id', ...requireHost, asyncHandler(async (req, res) => {
  const input = z.object({ name: z.string().trim().min(2).max(180).optional(), description: z.string().max(10000).optional(), address: z.string().trim().min(3).max(500).optional(), area: z.string().trim().max(140).nullable().optional(), city: z.string().trim().min(2).max(120).optional(), region: z.string().trim().min(2).max(120).optional(), latitude: z.number().min(-90).max(90).nullable().optional(), longitude: z.number().min(-180).max(180).nullable().optional(), amenities: z.array(z.string().trim().min(1).max(90)).max(50).optional() }).strict().parse(req.body);
  await withTransaction(async (client) => {
    const owned = await client.query('SELECT id FROM properties WHERE id = $1 AND host_id = $2 FOR UPDATE', [req.params.id, req.user.id]);
    if (!owned.rowCount) throw new ApiError(404, 'Listing not found.', 'PROPERTY_NOT_FOUND');
    await client.query(
      `UPDATE properties SET name = COALESCE($3,name), description = COALESCE($4,description), address = COALESCE($5,address),
       area = CASE WHEN $6::boolean THEN $7 ELSE area END, city = COALESCE($8,city), region = COALESCE($9,region),
       latitude = CASE WHEN $10::boolean THEN $11 ELSE latitude END, longitude = CASE WHEN $12::boolean THEN $13 ELSE longitude END
       WHERE id = $1 AND host_id = $2`,
      [req.params.id, req.user.id, input.name || null, input.description ?? null, input.address || null, Object.hasOwn(input, 'area'), input.area ?? null, input.city || null, input.region || null, Object.hasOwn(input, 'latitude'), input.latitude ?? null, Object.hasOwn(input, 'longitude'), input.longitude ?? null],
    );
    if (input.amenities) {
      await client.query('DELETE FROM property_amenities WHERE property_id = $1', [req.params.id]);
      for (const amenity of input.amenities) await client.query('INSERT INTO property_amenities (property_id, amenity) VALUES ($1,$2) ON CONFLICT DO NOTHING', [req.params.id, amenity]);
    }
  });
  const row = await query('SELECT * FROM properties WHERE id = $1', [req.params.id]);
  res.json({ success: true, property: await hydrateProperty(row.rows[0]) });
}));

router.post('/:id/publish', ...requireHost, asyncHandler(async (req, res) => {
  const updated = await query(
    `UPDATE properties p SET status = 'published'
      WHERE p.id = $1 AND p.host_id = $2 AND p.status IN ('draft','rejected')
        AND EXISTS (SELECT 1 FROM room_types rt WHERE rt.property_id = p.id AND rt.is_active AND rt.available_units > 0)
        AND EXISTS (SELECT 1 FROM property_images pi WHERE pi.property_id = p.id)
      RETURNING p.*`,
    [req.params.id, req.user.id],
  );
  if (!updated.rowCount) throw new ApiError(400, 'Add a general property image and at least one available room type before publishing.', 'PROPERTY_NOT_READY');
  res.json({ success: true, property: await hydrateProperty(updated.rows[0]) });
}));

router.delete('/:id', ...requireHost, asyncHandler(async (req, res) => {
  const result = await query("UPDATE properties SET status = 'archived' WHERE id = $1 AND host_id = $2 RETURNING id", [req.params.id, req.user.id]);
  if (!result.rowCount) throw new ApiError(404, 'Listing not found.', 'PROPERTY_NOT_FOUND');
  res.json({ success: true });
}));

router.post('/:id/room-types', ...requireHost, asyncHandler(async (req, res) => {
  const room = roomSchema.parse(req.body);
  const id = await withTransaction(async (client) => {
    const owned = await client.query('SELECT id FROM properties WHERE id = $1 AND host_id = $2 AND status <> \'archived\' FOR UPDATE', [req.params.id, req.user.id]);
    if (!owned.rowCount) throw new ApiError(404, 'Listing not found.', 'PROPERTY_NOT_FOUND');
    return insertRoomType(client, req.params.id, room);
  });
  const updated = await query('SELECT * FROM properties WHERE id = $1', [req.params.id]);
  const property = await hydrateProperty(updated.rows[0]);
  res.status(201).json({ success: true, roomType: property.roomTypes.find((item) => item.id === id) });
}));

router.patch('/:id/room-types/:roomTypeId', ...requireHost, asyncHandler(async (req, res) => {
  const input = roomSchema.partial().strict().parse(req.body);
  await withTransaction(async (client) => {
    const found = await client.query(
      `SELECT rt.id FROM room_types rt JOIN properties p ON p.id = rt.property_id
        WHERE rt.id = $1 AND p.id = $2 AND p.host_id = $3 FOR UPDATE OF rt`,
      [req.params.roomTypeId, req.params.id, req.user.id],
    );
    if (!found.rowCount) throw new ApiError(404, 'Room type not found.', 'ROOM_TYPE_NOT_FOUND');
    if (input.availableUnits !== undefined) {
      const reserved = await client.query(
        `SELECT COALESCE(MAX(day_reserved),0)::int AS peak_reserved FROM (
           SELECT b.check_in + series.day_offset AS stay_day, SUM(b.units)::int AS day_reserved
             FROM bookings b CROSS JOIN LATERAL generate_series(0, GREATEST(0, b.check_out - b.check_in - 1)) AS series(day_offset)
            WHERE b.room_type_id = $1 AND (b.status IN ('confirmed','checked_in') OR (b.status = 'pending_payment' AND b.hold_expires_at > now()))
            GROUP BY b.check_in + series.day_offset
         ) occupied`, [req.params.roomTypeId],
      );
      if (input.availableUnits < Number(reserved.rows[0].peak_reserved)) throw new ApiError(409, 'Available units cannot be lower than the number already reserved for an existing stay date.', 'ROOM_STOCK_BELOW_RESERVED');
    }
    await client.query(
      `UPDATE room_types SET name = COALESCE($3,name), description = COALESCE($4,description), capacity = CASE WHEN $5::boolean THEN $6 ELSE capacity END,
       price = COALESCE($7,price), price_period = COALESCE($8,price_period), available_units = COALESCE($9,available_units), unit_label = COALESCE($10,unit_label)
       WHERE id = $1 AND property_id = $2`,
      [req.params.roomTypeId, req.params.id, input.name || null, input.description ?? null, Object.hasOwn(input, 'capacity'), input.capacity ?? null, input.price ?? null, input.pricePeriod ?? null, input.availableUnits ?? null, input.unitLabel ?? null],
    );
    if (input.photos) {
      await client.query('DELETE FROM room_type_images WHERE room_type_id = $1', [req.params.roomTypeId]);
      for (let index = 0; index < input.photos.length; index += 1) {
        const photo = input.photos[index];
        await client.query('INSERT INTO room_type_images (room_type_id, image_url, storage_public_id, alt_text, sort_order) VALUES ($1,$2,$3,$4,$5)', [req.params.roomTypeId, photo.url, photo.publicId || null, photo.altText || null, index]);
      }
    }
    if (input.amenities) {
      await client.query('DELETE FROM room_type_amenities WHERE room_type_id = $1', [req.params.roomTypeId]);
      for (const amenity of input.amenities) await client.query('INSERT INTO room_type_amenities (room_type_id, amenity) VALUES ($1,$2) ON CONFLICT DO NOTHING', [req.params.roomTypeId, amenity]);
    }
  });
  const result = await query('SELECT * FROM properties WHERE id = $1', [req.params.id]);
  const property = await hydrateProperty(result.rows[0]);
  res.json({ success: true, roomType: property.roomTypes.find((room) => room.id === req.params.roomTypeId) });
}));

router.delete('/:id/room-types/:roomTypeId', ...requireHost, asyncHandler(async (req, res) => {
  const result = await query(
    `UPDATE room_types rt SET is_active = false FROM properties p
      WHERE rt.id = $1 AND rt.property_id = $2 AND p.id = rt.property_id AND p.host_id = $3
      AND NOT EXISTS (SELECT 1 FROM bookings b WHERE b.room_type_id = rt.id AND b.status IN ('pending_payment','confirmed','checked_in'))
      RETURNING rt.id`,
    [req.params.roomTypeId, req.params.id, req.user.id],
  );
  if (!result.rowCount) throw new ApiError(409, 'Room type cannot be removed because it is missing or has active bookings.', 'ROOM_TYPE_IN_USE');
  res.json({ success: true });
}));



module.exports = router;
