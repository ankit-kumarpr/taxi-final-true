# Trueway Taxis CRM — Client API pack

This folder is the client documentation set.

## Files

- `Trueway-Taxis-CRM.postman_collection.json` — every API, grouped by module
- `Trueway-Local.postman_environment.json` — base URL and empty credential slots
- `Trueway-CRM-API-Flow.pdf` — pictorial flow for login, trip, payment, and driver payout

## Import in Postman

1. Open Postman.
2. Import `Trueway-Taxis-CRM.postman_collection.json`.
3. Import `Trueway-Local.postman_environment.json` and select that environment.
4. Set `baseUrl`, `email`, and `password`.
5. Run **01 Auth → POST /auth/login**.
6. The login test script saves `accessToken` and `refreshToken`.
7. Continue with Leads → Quotations → Booking & Payment → Fleet → Invoice.

## Notes

- Live server URL should replace `baseUrl`. Example shape: `https://your-api-host/api/v1`.
- Do not store real passwords in the collection file.
- Replace sample ids (`leadCode`, `quotationId`, `bookingId`) with values returned by earlier calls.
- Lead detail uses the lead code, for example `led_...`, not the display id `TWLED0046`.
- Travel time samples use 12-hour format, for example `09:00 AM`.
- Driver payout is recorded with `leadCode`, not `bookingId`.
- File-upload APIs use form-data. Attach the file in the field named on that request, such as `documents`, `images`, `proof`, `logo`, or `aadhaar`.
- Company brand, company ops, and every other `/admin` API require the bearer token.
