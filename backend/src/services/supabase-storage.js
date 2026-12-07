const crypto = require('node:crypto');
const { env } = require('../config/env');
const { ApiError } = require('../utils/errors');

const allowedFolders = new Set(['property', 'room', 'avatar', 'host-document']);
const extensions = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

async function uploadImage({ file, folder, userId }) {
  if (!env.supabaseUrl || !env.supabaseServiceRoleKey) {
    throw new ApiError(503, 'Supabase Storage is not configured. Add the server-only Supabase URL and service_role key.', 'STORAGE_NOT_CONFIGURED');
  }
  if (!file || !extensions[file.mimetype]) throw new ApiError(400, 'Upload a JPG, PNG or WEBP image.', 'INVALID_IMAGE_TYPE');
  if (!allowedFolders.has(folder)) throw new ApiError(400, 'The image folder is not allowed.', 'INVALID_UPLOAD_FOLDER');

  const extension = extensions[file.mimetype];
  const safeUserId = String(userId).replace(/[^a-zA-Z0-9-]/g, '');
  const objectPath = `${folder}/${safeUserId}/${crypto.randomUUID()}.${extension}`;
  const bucket = env.supabaseStorageBucket;
  const encodedPath = objectPath.split('/').map(encodeURIComponent).join('/');
  const endpoint = `${env.supabaseUrl.replace(/\/$/, '')}/storage/v1/object/${encodeURIComponent(bucket)}/${encodedPath}`;
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      apikey: env.supabaseServiceRoleKey,
      Authorization: `Bearer ${env.supabaseServiceRoleKey}`,
      'Content-Type': file.mimetype,
      'x-upsert': 'false',
      'Cache-Control': 'public, max-age=31536000, immutable',
    },
    body: file.buffer,
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    console.error('[storage] upload failed:', response.status, detail.slice(0, 300));
    throw new ApiError(502, 'The image could not be saved to Supabase Storage.', 'STORAGE_UPLOAD_FAILED');
  }
  const url = `${env.supabaseUrl.replace(/\/$/, '')}/storage/v1/object/public/${encodeURIComponent(bucket)}/${encodedPath}`;
  return { url, publicId: objectPath, mimeType: file.mimetype, size: file.size };
}

module.exports = { uploadImage };
