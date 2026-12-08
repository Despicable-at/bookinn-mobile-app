const express = require('express');
const multer = require('multer');
const { z } = require('zod');
const { authRequired } = require('../middleware/auth');
const { ApiError, asyncHandler } = require('../utils/errors');
const { searchPlaces, reverseGeocode } = require('../services/maps');
const { uploadImage } = require('../services/supabase-storage');

const router = express.Router();
// Vercel Functions normally cap request bodies at 4.5 MB. Keep enough room
// for multipart boundaries/metadata; local development retains the 5 MB limit.
const maxImageBytes = process.env.VERCEL === '1'
  ? 4 * 1024 * 1024
  : 5 * 1024 * 1024;
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: maxImageBytes, files: 1 },
  fileFilter(_req, file, callback) {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype)) return callback(new ApiError(400, 'Only JPG, PNG and WEBP images are supported.', 'INVALID_IMAGE_TYPE'));
    callback(null, true);
  },
});

// Nominatim's public service must not be used for live autocomplete.
// Search only after an explicit user action; the service also throttles and caches requests.
router.get('/maps/search', authRequired, asyncHandler(async (req, res) => {
  const query = z.string().trim().min(3).max(180).parse(req.query.q);
  const results = await searchPlaces(query);
  res.json({ success: true, results, attribution: '© OpenStreetMap contributors' });
}));

router.get('/maps/reverse', authRequired, asyncHandler(async (req, res) => {
  const latitude = z.coerce.number().min(-90).max(90).parse(req.query.lat);
  const longitude = z.coerce.number().min(-180).max(180).parse(req.query.lon);
  const place = await reverseGeocode(latitude, longitude);
  res.json({ success: true, place, attribution: '© OpenStreetMap contributors' });
}));

router.post('/uploads', authRequired, upload.single('file'), asyncHandler(async (req, res) => {
  const folder = z.enum(['property', 'room', 'avatar', 'host-document']).parse(req.body?.folder);
  if (folder !== 'avatar' && (req.user.role !== 'host' || !req.user.host_approved_at)) {
    throw new ApiError(403, 'Only approved hosts can upload property, room or host documents.', 'HOST_ACCESS_REQUIRED');
  }
  if (!req.file) throw new ApiError(400, 'Choose an image before uploading.', 'IMAGE_REQUIRED');
  const image = await uploadImage({ file: req.file, folder, userId: req.user.id });
  res.status(201).json({ success: true, image });
}));

module.exports = router;
