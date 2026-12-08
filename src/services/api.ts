import * as SecureStore from 'expo-secure-store';

const API_URL = process.env.EXPO_PUBLIC_API_URL?.replace(/\/$/, '');
const ACCESS_TOKEN_KEY = 'bookinn.access-token';
const REFRESH_TOKEN_KEY = 'bookinn.refresh-token';

export type ApiErrorBody = { code?: string; message?: string; details?: Array<{ path: string; message: string }> };
export class ApiClientError extends Error {
  code: string;
  status: number;
  details?: ApiErrorBody['details'];
  constructor(status: number, body?: ApiErrorBody) {
    super(body?.message || `BookInn API request failed (${status}).`);
    this.name = 'ApiClientError';
    this.code = body?.code || 'API_REQUEST_FAILED';
    this.status = status;
    this.details = body?.details;
  }
}

// Keep both tokens in one in-memory session snapshot. This avoids a request
// reading an access token from one session and a refresh token from another.
let accessTokenCache: string | null = null;
let refreshTokenCache: string | null = null;
let authTokensLoaded = false;
let authStateVersion = 0;
let tokenReadPromise: Promise<void> | null = null;
let tokenStoreQueue: Promise<void> = Promise.resolve();
let refreshPromise: Promise<string | null> | null = null;

export function isApiConfigured(): boolean {
  return Boolean(API_URL);
}

export function isBackendMode(): boolean {
  return process.env.EXPO_PUBLIC_BACKEND_MODE === 'api' && isApiConfigured();
}

function enqueueTokenStoreMutation(operation: () => Promise<void>): Promise<void> {
  const next = tokenStoreQueue.then(operation, operation);
  tokenStoreQueue = next.then(() => undefined, () => undefined);
  return next;
}

async function ensureAuthTokensLoaded(): Promise<void> {
  if (authTokensLoaded) return;
  if (!tokenReadPromise) {
    const readVersion = authStateVersion;
    tokenReadPromise = (async () => {
      // Wait for any login/logout/refresh write already in progress before
      // reading SecureStore, otherwise an old read could overwrite newer state.
      await tokenStoreQueue;
      const [storedAccess, storedRefresh] = await Promise.all([
        SecureStore.getItemAsync(ACCESS_TOKEN_KEY),
        SecureStore.getItemAsync(REFRESH_TOKEN_KEY),
      ]);
      if (readVersion === authStateVersion && !authTokensLoaded) {
        accessTokenCache = storedAccess;
        refreshTokenCache = storedRefresh;
        authTokensLoaded = true;
      }
    })().finally(() => {
      tokenReadPromise = null;
    });
  }
  await tokenReadPromise;
}

export async function saveAuthTokens(accessToken: string, refreshToken: string): Promise<void> {
  if (!accessToken || !refreshToken) throw new Error('The authentication response did not contain both session tokens.');
  const writeVersion = ++authStateVersion;
  accessTokenCache = accessToken;
  refreshTokenCache = refreshToken;
  authTokensLoaded = true;

  await enqueueTokenStoreMutation(async () => {
    // Ignore an older queued write if a newer login, refresh or logout won.
    if (writeVersion !== authStateVersion) return;
    await SecureStore.setItemAsync(ACCESS_TOKEN_KEY, accessToken);
    if (writeVersion !== authStateVersion) return;
    await SecureStore.setItemAsync(REFRESH_TOKEN_KEY, refreshToken);
  });
}

export async function clearAuthTokens(): Promise<void> {
  const clearVersion = ++authStateVersion;
  accessTokenCache = null;
  refreshTokenCache = null;
  authTokensLoaded = true;

  await enqueueTokenStoreMutation(async () => {
    if (clearVersion !== authStateVersion) return;
    await Promise.all([
      SecureStore.deleteItemAsync(ACCESS_TOKEN_KEY),
      SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY),
    ]);
  });
}

async function getTokenSnapshot(): Promise<{ accessToken: string | null; refreshToken: string | null }> {
  await ensureAuthTokensLoaded();
  return { accessToken: accessTokenCache, refreshToken: refreshTokenCache };
}

async function getAccessToken(): Promise<string | null> {
  return (await getTokenSnapshot()).accessToken;
}

async function decodeResponse<T>(response: Response): Promise<T> {
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || payload?.success === false) {
    throw new ApiClientError(response.status, payload?.error);
  }
  return payload as T;
}

/**
 * Refresh the session once for all concurrent 401 responses.
 *
 * If another request has already rotated the token since this request was
 * sent, reuse that newer access token instead of rotating the refresh token
 * a second time. This is important because refresh tokens are single-use.
 */
async function refreshAccessToken(rejectedAccessToken: string | null): Promise<string | null> {
  if (!API_URL) return null;
  await ensureAuthTokensLoaded();

  const latestAccessToken = accessTokenCache;
  if (latestAccessToken && latestAccessToken !== rejectedAccessToken) {
    return latestAccessToken;
  }

  if (refreshPromise) return refreshPromise;

  const refreshToken = refreshTokenCache;
  if (!refreshToken) return null;

  const startVersion = authStateVersion;
  let thisRefresh: Promise<string | null>;
  thisRefresh = (async () => {
    try {
      const response = await fetch(`${API_URL}/auth/refresh`, {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      });

      if (!response.ok) {
        // Only clear the session for an explicitly rejected refresh token.
        // Transient server/network failures must not sign the user out.
        if ([400, 401, 403].includes(response.status) && authStateVersion === startVersion) {
          await clearAuthTokens();
        }
        return null;
      }

      const payload = await response.json().catch(() => null);
      if (!payload?.accessToken || !payload?.refreshToken) return null;

      // A login/logout may have happened while the refresh request was in
      // flight. Never allow an old refresh response to overwrite that session.
      if (authStateVersion !== startVersion) return accessTokenCache;

      await saveAuthTokens(payload.accessToken, payload.refreshToken);
      return payload.accessToken as string;
    } catch {
      return null;
    }
  })().finally(() => {
    if (refreshPromise === thisRefresh) refreshPromise = null;
  });
  refreshPromise = thisRefresh;
  return thisRefresh;
}

function normalizeHeaders(input: RequestInit['headers']): Record<string, string> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (!input) return headers;

  if (Array.isArray(input)) {
    for (const [key, value] of input) headers[key] = value;
  } else if (typeof Headers !== 'undefined' && input instanceof Headers) {
    input.forEach((value, key) => { headers[key] = value; });
  } else {
    Object.assign(headers, input as Record<string, string>);
  }
  return headers;
}

async function sendApiRequest(path: string, options: RequestInit, accessToken: string | null): Promise<Response> {
  const isForm = typeof FormData !== 'undefined' && options.body instanceof FormData;
  const headers = normalizeHeaders(options.headers);

  // Remove any caller-supplied casing variant so there is exactly one bearer
  // header, always populated from the current session snapshot.
  for (const key of Object.keys(headers)) {
    if (key.toLowerCase() === 'authorization') delete headers[key];
  }
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;

  const hasContentType = Object.keys(headers).some((key) => key.toLowerCase() === 'content-type');
  if (options.body !== undefined && options.body !== null && !isForm && !hasContentType) {
    headers['Content-Type'] = 'application/json';
  }

  return fetch(`${API_URL}${path.startsWith('/') ? path : `/${path}`}`, { ...options, headers });
}

export async function apiRequest<T>(path: string, options: RequestInit = {}, retry = true): Promise<T> {
  if (!API_URL) throw new Error('The BookInn API is not configured. Set EXPO_PUBLIC_API_URL in the mobile .env file.');

  const tokenUsed = await getAccessToken();
  let response = await sendApiRequest(path, options, tokenUsed);

  const mayRefresh = !path.startsWith('/auth/') || path === '/auth/me';
  if (response.status === 401 && retry && mayRefresh) {
    const refreshedAccessToken = await refreshAccessToken(tokenUsed);
    if (refreshedAccessToken) {
      // Retry explicitly with the token returned by the shared refresh flow.
      // Do not depend on a second cache read that could race with other calls.
      response = await sendApiRequest(path, options, refreshedAccessToken);
    }
  }

  return decodeResponse<T>(response);
}

function jsonBody(value: unknown): string {
  return JSON.stringify(value);
}

export const bookinnApi = {
  auth: {
    login: (email: string, password: string) => apiRequest<{ success: true; accessToken: string; refreshToken: string; user: ApiUser }>('/auth/login', { method: 'POST', body: jsonBody({ email, password }) }),
    register: (data: { name: string; email: string; phone?: string; password: string }) => apiRequest<{ success: true; emailVerificationRequired: boolean; developmentCode?: string; user: ApiUser }>('/auth/register', { method: 'POST', body: jsonBody(data) }),
    verifyEmail: (email: string, code: string) => apiRequest<{ success: true; accessToken: string; refreshToken: string; user: ApiUser }>('/auth/verify-email', { method: 'POST', body: jsonBody({ email, code }) }),
    me: () => apiRequest<{ success: true; user: ApiUser }>('/auth/me'),
    logout: (refreshToken?: string) => apiRequest<{ success: true }>('/auth/logout', { method: 'POST', body: jsonBody({ refreshToken }) }),
    requestPasswordReset: (email: string) => apiRequest<{ success: true; developmentCode?: string; message: string }>('/auth/password/reset/request', { method: 'POST', body: jsonBody({ email }) }),
    confirmPasswordReset: (email: string, code: string, newPassword: string) => apiRequest<{ success: true; message: string }>('/auth/password/reset/confirm', { method: 'POST', body: jsonBody({ email, code, newPassword }) }),
    requestPasswordChange: () => apiRequest<{ success: true; developmentCode?: string; message: string }>('/auth/password/change/request', { method: 'POST', body: jsonBody({}) }),
    confirmPasswordChange: (code: string, newPassword: string) => apiRequest<{ success: true; message: string }>('/auth/password/change/confirm', { method: 'POST', body: jsonBody({ code, newPassword }) }),
    updateProfile: (data: { name?: string; phone?: string | null; avatarUrl?: string | null; dateOfBirth?: string | null }) => apiRequest<{ success: true; user: ApiUser }>('/auth/me', { method: 'PATCH', body: jsonBody(data) }),
    activateHost: (email: string, code: string, newPassword: string) => apiRequest<{ success: true; accessToken: string; refreshToken: string; user: ApiUser }>('/auth/host/activate', { method: 'POST', body: jsonBody({ email, code, newPassword }) }),
  },
  applications: {
    submit: (data: HostApplicationInput) => apiRequest('/host-applications', { method: 'POST', body: jsonBody(data) }),
    mine: () => apiRequest('/host-applications/mine'),
    adminQueue: (status = 'pending') => apiRequest(`/host-applications/admin?status=${encodeURIComponent(status)}`),
    decide: (id: string, status: 'approved' | 'rejected', decisionNote?: string) => apiRequest<{ success: true; application: Record<string, unknown> }>(`/host-applications/admin/${id}/decision`, { method: 'PATCH', body: jsonBody({ status, decisionNote }) }),
  },
  properties: {
    search: (params: Record<string, string | number | undefined>) => apiRequest<{ success: true; properties: ApiProperty[]; pagination: unknown }>(`/properties${toQuery(params)}`),
    get: (id: string) => apiRequest<{ success: true; property: ApiProperty }>(`/properties/${id}`),
    mine: () => apiRequest<{ success: true; properties: ApiProperty[] }>('/properties/mine'),
    create: (data: PropertyInput) => apiRequest<{ success: true; property: ApiProperty }>('/properties', { method: 'POST', body: jsonBody(data) }),
    update: (id: string, data: Partial<PropertyInput>) => apiRequest<{ success: true; property: ApiProperty }>(`/properties/${id}`, { method: 'PATCH', body: jsonBody(data) }),
    publish: (id: string) => apiRequest<{ success: true; property: ApiProperty }>(`/properties/${id}/publish`, { method: 'POST', body: jsonBody({}) }),
    archive: (id: string) => apiRequest(`/properties/${id}`, { method: 'DELETE' }),
    addRoomType: (propertyId: string, data: RoomTypeInput) => apiRequest(`/properties/${propertyId}/room-types`, { method: 'POST', body: jsonBody(data) }),
    updateRoomType: (propertyId: string, roomTypeId: string, data: Partial<RoomTypeInput>) => apiRequest(`/properties/${propertyId}/room-types/${roomTypeId}`, { method: 'PATCH', body: jsonBody(data) }),
    removeRoomType: (propertyId: string, roomTypeId: string) => apiRequest(`/properties/${propertyId}/room-types/${roomTypeId}`, { method: 'DELETE' }),
  },
  bookings: {
    availability: (roomTypeId: string, checkIn: string, checkOut: string, units = 1) => apiRequest(`/bookings/availability${toQuery({ roomTypeId, checkIn, checkOut, units })}`),
    create: (data: { roomTypeId: string; checkIn: string; checkOut: string; guests: number; units?: number; paymentMethod?: 'mobile_money' | 'card' | 'bank_transfer' }) => apiRequest<{ success: true; booking: { id: string; bookingReference: string; status: string; totalAmount: number; currency: 'GHS' } }>('/bookings', { method: 'POST', body: jsonBody(data) }),
    mine: () => apiRequest('/bookings/mine'),
    host: (status?: string) => apiRequest(`/bookings/host${toQuery({ status })}`),
    get: (id: string) => apiRequest(`/bookings/${id}`),
    cancel: (id: string, reason?: string) => apiRequest(`/bookings/${id}/cancel`, { method: 'POST', body: jsonBody({ reason }) }),
    checkIn: (id: string) => apiRequest(`/bookings/${id}/check-in`, { method: 'POST', body: jsonBody({}) }),
    ticket: (id: string) => apiRequest<{ success: true; ticket: { booking: Record<string, unknown>; qrCodeDataUrl: string; qrPayload: string } }>(`/bookings/${id}/ticket`),
    scanTicket: (reference: string, token: string) => apiRequest('/bookings/tickets/scan', { method: 'POST', body: jsonBody({ reference, token }) }),
  },
  payments: {
    initialize: (data: { bookingId: string; method: 'mobile_money' | 'card' | 'bank_transfer'; phone?: string; provider?: 'mtn' | 'atl' | 'vod' }) => apiRequest<{ success: true; alreadyPaid?: boolean; payment: { reference: string; status: string; authorizationUrl?: string | null; displayText?: string | null } }>('/payments/initialize', { method: 'POST', body: jsonBody(data) }),
    verify: (reference: string) => apiRequest(`/payments/verify/${encodeURIComponent(reference)}`),
  },
  account: {
    bookmarks: () => apiRequest('/account/bookmarks'),
    addBookmark: (propertyId: string) => apiRequest(`/account/bookmarks/${propertyId}`, { method: 'POST', body: jsonBody({}) }),
    removeBookmark: (propertyId: string) => apiRequest(`/account/bookmarks/${propertyId}`, { method: 'DELETE' }),
    notifications: () => apiRequest('/account/notifications'),
    markNotificationRead: (id: string) => apiRequest(`/account/notifications/${id}/read`, { method: 'PATCH', body: jsonBody({}) }),
    markAllNotificationsRead: () => apiRequest('/account/notifications/read-all', { method: 'PATCH', body: jsonBody({}) }),
    registerPushDevice: (data: { expoPushToken: string; platform?: 'ios' | 'android' | 'web'; deviceName?: string }) => apiRequest('/account/push-devices', { method: 'POST', body: jsonBody(data) }),
    unregisterPushDevice: (expoPushToken: string) => apiRequest('/account/push-devices', { method: 'DELETE', body: jsonBody({ expoPushToken }) }),
    travelHistory: () => apiRequest('/account/travel-history'),
  },
  reviews: {
    property: (propertyId: string) => apiRequest(`/reviews/property/${propertyId}`),
    create: (data: { bookingId: string; rating: number; title?: string; body: string }) => apiRequest('/reviews', { method: 'POST', body: jsonBody(data) }),
    reply: (reviewId: string, body: string) => apiRequest(`/reviews/${reviewId}/reply`, { method: 'POST', body: jsonBody({ body }) }),
  },
  messages: {
    conversations: () => apiRequest('/messages'),
    start: (data: { propertyId?: string; bookingId?: string; message: string; subject?: string }) => apiRequest('/messages', { method: 'POST', body: jsonBody(data) }),
    list: (id: string, before?: string) => apiRequest(`/messages/${id}/messages${toQuery({ before })}`),
    send: (id: string, body: string, attachmentUrl?: string) => apiRequest(`/messages/${id}/messages`, { method: 'POST', body: jsonBody({ body, attachmentUrl }) }),
    markRead: (id: string) => apiRequest(`/messages/${id}/read`, { method: 'PATCH', body: jsonBody({}) }),
  },
  host: {
    overview: (period: 'week' | 'month' = 'month') => apiRequest(`/host/overview${toQuery({ period })}`),
    analytics: (params: { from?: string; to?: string; propertyId?: string; period?: 'week' | 'month' } = {}) => apiRequest(`/host/analytics${toQuery(params)}`),
    payoutBalance: () => apiRequest('/host/payout/balance'),
    payoutAccounts: () => apiRequest<{ success: true; accounts: Array<{ id: string; account_name: string; account_number_last4: string; network: string; is_primary: boolean }> }>('/host/payout-accounts'),
    addMomoAccount: (data: { accountName: string; phone: string; network: 'mtn' | 'atl' | 'vod'; isPrimary?: boolean }) => apiRequest<{ success: true; account: { id: string; account_number_last4: string; network: string; account_name: string } }>('/host/payout-accounts', { method: 'POST', body: jsonBody(data) }),
    setPrimaryPayoutAccount: (id: string) => apiRequest(`/host/payout-accounts/${id}/primary`, { method: 'PATCH', body: jsonBody({}) }),
    removePayoutAccount: (id: string) => apiRequest(`/host/payout-accounts/${id}`, { method: 'DELETE' }),
    payouts: () => apiRequest('/host/payouts'),
    requestPayout: (amount: number, payoutAccountId?: string) => apiRequest('/host/payouts', { method: 'POST', body: jsonBody({ amount, payoutAccountId }) }),
  },
  admin: {
    overview: () => apiRequest('/admin/overview'),
    users: (params: { q?: string; role?: string; status?: string } = {}) => apiRequest(`/admin/users${toQuery(params)}`),
    setUserState: (id: string, state: 'active' | 'suspended' | 'closed') => apiRequest(`/admin/users/${id}/state`, { method: 'PATCH', body: jsonBody({ state }) }),
    bookings: (params: Record<string, string | number | undefined> = {}) => apiRequest(`/admin/bookings${toQuery(params)}`),
    payouts: (status?: string) => apiRequest(`/admin/payouts${toQuery({ status })}`),
    refunds: (status?: string) => apiRequest(`/admin/refunds${toQuery({ status })}`),
    revenue: (params: Record<string, string | number | undefined> = {}) => apiRequest(`/admin/reports/revenue${toQuery(params)}`),
    audit: () => apiRequest('/admin/audit'),
  },
  integrations: {
    mapSearch: (query: string) => apiRequest<{ success: true; results: Array<{ placeId: string; displayName: string; displayAddress: string; latitude: number; longitude: number }> }>(`/integrations/maps/search${toQuery({ q: query })}`),
    reverseGeocode: (latitude: number, longitude: number) => apiRequest(`/integrations/maps/reverse${toQuery({ lat: latitude, lon: longitude })}`),
    upload: (form: FormData) => apiRequest<{ success: true; image: { url: string; publicId: string; mimeType: string; size: number } }>('/integrations/uploads', { method: 'POST', body: form }),
  },
};

export async function uploadLocalImage(uri: string, folder: 'property' | 'room' | 'avatar' | 'host-document'): Promise<{ url: string; publicId: string }> {
  const fileName = uri.split('/').pop() || `bookinn-${Date.now()}.jpg`;
  const extension = fileName.split('.').pop()?.toLowerCase();
  const mimeType = extension === 'png' ? 'image/png' : extension === 'webp' ? 'image/webp' : 'image/jpeg';
  const form = new FormData();
  form.append('folder', folder);
  form.append('file', { uri, name: fileName, type: mimeType } as unknown as Blob);
  const result = await bookinnApi.integrations.upload(form);
  return { url: result.image.url, publicId: result.image.publicId };
}

function toQuery(values: Record<string, string | number | undefined>): string {
  const params = new URLSearchParams();
  Object.entries(values).forEach(([key, value]) => {
    if (value !== undefined && value !== '') params.set(key, String(value));
  });
  const encoded = params.toString();
  return encoded ? `?${encoded}` : '';
}

export type ApiUser = { id: string; name: string; email: string; phone?: string | null; role: 'guest' | 'host' | 'admin'; emailVerified: boolean; hostApproved: boolean; avatarUrl?: string | null; mustChangePassword: boolean };
export type HostApplicationInput = { applicantName: string; email: string; phone: string; businessName: string; propertyTypes: Array<'apartment' | 'hotel' | 'hostel' | 'guest_house'>; businessAddress?: string; websiteUrl?: string; notes?: string; documents?: Array<{ name: string; url: string }> };
export type RoomTypeInput = { name: string; description?: string; capacity?: number | null; price: number; pricePeriod: 'night' | 'year'; availableUnits: number; unitLabel?: string; amenities?: string[]; photos?: Array<{ url: string; publicId?: string; altText?: string }> };
export type PropertyInput = { name: string; kind: 'Apartment' | 'Hotel' | 'Hostel' | 'Guest house' | 'apartment' | 'hotel' | 'hostel' | 'guest_house'; description?: string; address: string; area?: string; city: string; region: string; countryCode?: string; latitude?: number | null; longitude?: number | null; googlePlaceId?: string | null; baths?: number | null; sqft?: number | null; amenities?: string[]; photos: Array<{ url: string; publicId?: string; altText?: string; isCover?: boolean }>; roomTypes: RoomTypeInput[] };
export type ApiProperty = { id: string; hostId: string; name: string; kind: string; description: string; address: string; area: string; location: string; city: string; region: string; latitude?: number | null; longitude?: number | null; rating: number; reviews: number; photos: string[]; amenities: string[]; roomTypes: Array<{ id: string; name: string; description: string; capacity?: number | null; price: number; pricePeriod: 'night' | 'year'; availableUnits: number; amenities: string[]; photos: string[]; isActive?: boolean }>; price?: number | null; pricePeriod?: 'night' | 'year' | null; status: string };
