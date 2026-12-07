const { env } = require('../config/env');
const { ApiError } = require('../utils/errors');

const NOMINATIM_BASE = 'https://nominatim.openstreetmap.org';
const CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const MIN_REQUEST_INTERVAL_MS = 1100; // Keep below Nominatim's 1 request/second ceiling.
const cache = new Map();
let requestQueue = Promise.resolve();
let lastRequestAt = 0;

function withNominatimLimit(work) {
  const task = requestQueue.then(async () => {
    const waitMs = Math.max(0, MIN_REQUEST_INTERVAL_MS - (Date.now() - lastRequestAt));
    if (waitMs) await new Promise((resolve) => setTimeout(resolve, waitMs));
    lastRequestAt = Date.now();
    return work();
  });
  requestQueue = task.catch(() => undefined);
  return task;
}

async function nominatimRequest(path, cacheKey) {
  const existing = cache.get(cacheKey);
  if (existing && existing.expiresAt > Date.now()) return existing.value;

  const url = `${NOMINATIM_BASE}${path}`;
  const headers = {
    Accept: 'application/json',
    'Accept-Language': 'en',
    'User-Agent': env.nominatimContactEmail
      ? `${env.nominatimUserAgent} (contact: ${env.nominatimContactEmail})`
      : env.nominatimUserAgent,
  };
  const result = await withNominatimLimit(async () => {
    const response = await fetch(url, { headers, signal: AbortSignal.timeout(12_000) });
    if (response.status === 429) throw new ApiError(503, 'OpenStreetMap search is temporarily busy. Please wait a moment and try again.', 'MAPS_RATE_LIMITED');
    if (!response.ok) throw new ApiError(502, `OpenStreetMap search returned HTTP ${response.status}.`, 'MAPS_PROVIDER_ERROR');
    return response.json();
  });
  cache.set(cacheKey, { value: result, expiresAt: Date.now() + CACHE_TTL_MS });
  // Prevent unbounded memory growth in a long-running development server.
  if (cache.size > 500) {
    const now = Date.now();
    for (const [key, item] of cache) if (item.expiresAt <= now) cache.delete(key);
    while (cache.size > 500) cache.delete(cache.keys().next().value);
  }
  return result;
}

async function searchPlaces(query) {
  const clean = String(query || '').trim().replace(/\s+/g, ' ').slice(0, 180);
  if (clean.length < 3) throw new ApiError(400, 'Enter at least three characters to search for a location.', 'MAP_QUERY_TOO_SHORT');
  const params = new URLSearchParams({
    format: 'jsonv2',
    q: clean,
    countrycodes: 'gh',
    addressdetails: '1',
    limit: '6',
  });
  const rows = await nominatimRequest(`/search?${params.toString()}`, `search:${clean.toLowerCase()}`);
  return (Array.isArray(rows) ? rows : []).map((row) => ({
    placeId: `osm:${row.place_id}`,
    displayName: row.name || String(row.display_name || '').split(',')[0],
    displayAddress: row.display_name || '',
    latitude: Number(row.lat),
    longitude: Number(row.lon),
    type: row.type || row.class || null,
  })).filter((row) => Number.isFinite(row.latitude) && Number.isFinite(row.longitude));
}

async function reverseGeocode(latitude, longitude) {
  const lat = Number(latitude);
  const lon = Number(longitude);
  if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lon) || lon < -180 || lon > 180) {
    throw new ApiError(400, 'Valid latitude and longitude are required.', 'INVALID_COORDINATES');
  }
  const params = new URLSearchParams({ format: 'jsonv2', lat: String(lat), lon: String(lon), zoom: '18', addressdetails: '1' });
  const result = await nominatimRequest(`/reverse?${params.toString()}`, `reverse:${lat.toFixed(5)},${lon.toFixed(5)}`);
  return { displayAddress: result.display_name || '', latitude: lat, longitude: lon, address: result.address || {} };
}

module.exports = { searchPlaces, reverseGeocode };
