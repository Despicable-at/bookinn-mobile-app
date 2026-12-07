# Connect the Existing Website Host Application Form

The mobile admin queue is backed by the API's `host_applications` table. The existing BookInn website should submit the application to the API; it should not create host accounts or set a user's role directly.

## API request

`POST https://YOUR_API_DOMAIN/api/v1/host-applications`

No authentication is required for this application-submission endpoint. It is rate-limited. Browser website origin must be listed in `APP_ORIGINS` in backend `.env`.

Example JSON:

```json
{
  "applicantName": "Ama Mensah",
  "email": "ama@example.com",
  "phone": "+233240000000",
  "businessName": "Ama Guest House",
  "propertyTypes": ["guest_house", "apartment"],
  "businessAddress": "Kumasi, Ashanti Region, Ghana",
  "websiteUrl": "https://example.com",
  "notes": "We operate two guest houses.",
  "documents": [
    { "name": "Business registration", "url": "https://YOUR_PROJECT_REF.supabase.co/storage/v1/object/public/bookinn-media/host-document/..." }
  ]
}
```

Allowed `propertyTypes` values are `apartment`, `hotel`, `hostel`, `guest_house`. `documents` is optional; if the website uploads documents, store them in private/restricted storage where possible and submit only permitted secure URLs. Do not make sensitive identity/business documents publicly accessible.

Successful response shape:

```json
{
  "success": true,
  "message": "Your host application has been submitted for review.",
  "application": {
    "id": "...",
    "application_reference": "HA-...",
    "status": "pending"
  }
}
```

The API prevents more than one pending application for the same email.

## Admin review process

The platform administrator signs into the mobile admin account. The app calls:

- `GET /api/v1/host-applications/admin?status=pending`
- `PATCH /api/v1/host-applications/admin/:id/decision` with `{ "status": "approved", "decisionNote": "..." }` or `{ "status": "rejected", "decisionNote": "..." }`.

The admin endpoints require a valid JWT with role `admin`. Decisions are audited.

## What approval does

- If the applicant already has a verified guest account, the API promotes that account to role `host` and records `host_approved_at`. Their existing password remains valid.
- If the applicant has no account, the API creates an invited host account with no usable password and emails a host activation code. They use the app's **Forgot Password** flow with that email/code to set their first password and activate the account.
- An admin account can never be converted into a host account.
- A rejected application does not create host access.

The website should display the application reference and submitted status. The website must not tell an applicant that they are an approved host until the API's admin decision is `approved`.

## Website integration example

```js
async function submitHostApplication(formValues) {
  const response = await fetch(`${BOOKINN_API_URL}/host-applications`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
    body: JSON.stringify(formValues),
  });
  const result = await response.json();
  if (!response.ok || !result.success) {
    throw new Error(result.error?.message || 'Could not submit the host application.');
  }
  return result.application;
}
```

`BOOKINN_API_URL` should be a website build-time environment variable pointing to the deployed API base without the trailing slash, e.g. `https://api.your-real-domain.tld/api/v1`. Do not place private backend secrets in the website bundle.
