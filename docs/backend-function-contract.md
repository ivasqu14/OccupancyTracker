# SpotTrack Azure Functions

The `api/` folder contains the deployable Node.js Azure Functions app. It uses the Azure Functions Node v4 programming model, Cosmos DB for app data, and Blob Storage for post photos. `frontend/server.js` proxies browser requests through the HTTPS web app, so browser requests stay same-origin.

## HTTP Functions

| Function | Method | Route | Purpose |
|---|---|---|---|
| `getSpot` | GET | `/api/getSpot?spotId=<id>` | Return spot name, capacity, and current occupancy. |
| `createSpot` | POST | `/api/createSpot` | Signed-in users create their own location; administrators can also use `x-admin-key`. Generates and stores a permanent QR PNG. |
| `deleteSpot` | POST | `/api/deleteSpot` | Delete a Spot owned by the signed-in user and delete its QR PNG. |
| `getDashboard` | GET | `/api/getDashboard` | Return the signed-in user's visit history and Spots they created. |
| `getVisits` | GET | `/api/getVisits?spotId=<id>` | Return average occupancy by hour for all seven weekdays over the previous 90 days. |
| `joinSpot` | POST | `/api/joinSpot` | Check in a signed-in user or guest. Repeated active joins are idempotent. |
| `leaveSpot` | POST | `/api/leaveSpot` | Check a visitor out by `visitId`. |
| `register` | POST | `/api/register` | Create a user with a salted scrypt password hash. |
| `login` | POST | `/api/login` | Verify credentials and return a signed 12-hour bearer token. |
| `getPosts` | GET | `/api/getPosts?spotId=<id>` | Return reviews for one spot only. |
| `createPost` | POST | `/api/createPost` | Create a message or photo review for a spot; requires sign-in. |
| `uploadImage` | POST | `/api/uploadImage` | Upload a JPEG, PNG, GIF or WebP post photo, up to 2 MB; requires sign-in. |
| `photoOccupancyUpdate` | POST | `/api/photoOccupancyUpdate` | Update occupancy from a browser-detected photo count by adding synthetic visit records. |
| `syncVisits` | Cosmos DB trigger | Change feed on `spottrack/visits` | Asynchronously replicate visit records to Azure SQL using the Function App managed identity. |

### Request shapes

- `createSpot` as a signed-in user: `{ "name": "Campus Gym", "capacity": 80 }` plus bearer token. The API generates a unique `spotId` and QR image URL.
- `createSpot` as admin: `{ "id": "campus-gym", "name": "Campus Gym", "capacity": 80 }` plus `x-admin-key`.
- `deleteSpot`: `{ "spotId": "campus-gym" }` plus bearer token; only the creator can delete it. Its QR blob is removed with it.
- `getDashboard`: bearer token; returns `{ visits: [...], spots: [...], availableSpots: [...] }`. Visit history and owned Spots are scoped to the authenticated account; `availableSpots` lists locations for the dashboard search.
- `getVisits`: `{ occupancy: [{ day: "Sun", hours: [{ hour: 0, occupancy: 1.4 }, ...] }, ...] }`; `occupancy` values are average people present rounded to one decimal place.
- `joinSpot` as guest: `{ "spotId": "campus-gym", "guestId": "<random browser UUID>" }`
- `joinSpot` as a user: `{ "spotId": "campus-gym" }` plus `Authorization: Bearer <token>`
- `leaveSpot` as guest: `{ "spotId": "campus-gym", "visitId": "<visit id>", "guestId": "<same UUID>" }`
- `leaveSpot` as a user: `{ "spotId": "campus-gym", "visitId": "<visit id>" }` plus bearer token
- `createPost`: `{ "spotId": "campus-gym", "text": "Clean and quiet", "imageUrl": null }` plus bearer token. Text can be empty when an image is attached.
- `uploadImage`: `{ "purpose": "post", "contentType": "image/jpeg", "data": "<base64>" }` plus bearer token

`register` returns `{ success, user: { id, username, displayName } }`. `login` returns the same safe user fields plus `token`; send later signed-in requests with `Authorization: Bearer <token>`. The token lasts 12 hours.

All errors use `{ "success": false, "error": "..." }`. All successful responses include `success: true`. Spot responses include `{ id, name, capacity, currentOccupancy, occupancyPercent }`. Join responses include `{ visitId, checkedInAt, spot }`; leave responses include `{ checkedOutAt, spot }`.

## Azure resources and settings

Add these Function App settings. Do not put real values in `local.settings.example.json` or source control.

| Setting | Purpose |
|---|---|
| `AzureWebJobsStorage` | Storage account connection string used by the Functions host. |
| `FUNCTIONS_WORKER_RUNTIME` | Set to `node` on plans that require the setting. Flex Consumption apps configure the runtime stack separately; don't add this setting if the Portal rejects it. |
| `CosmosDBConnection` | Cosmos DB account connection string. |
| `StorageConnection` | Storage account connection string for post photos. |
| `SPOTTRACK_WEB_BASE_URL` | Public HTTPS website origin used to build the destination URL encoded in QR images, such as `https://spottrack.example.com` (no trailing slash). |
| `SQL_SERVER` | Azure SQL logical server hostname used by `syncVisits`, such as `myserver.database.windows.net`. |
| `SQL_DATABASE` | Azure SQL database name containing the reporting schema. |
| `JWT_SECRET` | Random secret, at least 32 characters, used to sign login tokens. |
| `ADMIN_API_KEY` | Random secret, at least 32 characters, used to create spots. |

The API creates the Cosmos DB database `spottrack` and containers `users` (`/username`), `spots` (`/id`), `visits` (`/spotId`) and `posts` (`/spotId`) on first use. The first `createSpot` request creates a QR-addressable Spot. The `syncVisits` trigger also creates/uses a `sql-sync-leases` container to track change-feed progress. Cosmos DB is the operational source of truth; Azure SQL receives an asynchronous reporting copy. Run `sqldatabase/schema.sql` manually against SQL before enabling that sync, and grant the Function App managed identity permission to write its `Locations` and `Visits` tables.

The image helper creates a Blob Storage container named `images` with blob-level anonymous read access. The QR helper creates a separate `spot-qrs` container with blob-level anonymous read access. Azure Storage also needs account-level anonymous blob access enabled. Anyone with a URL can read an image in either public container; don't use these containers for private or sensitive content. Deleting a Spot through the dashboard removes that Spot's QR blob. If your account policy forbids anonymous access, use private blobs and short-lived SAS URLs instead.

Set the Function App CORS allowed origin to the exact HTTPS origin of the deployed website (for example, `https://spottrack.example.com`, with no path or trailing slash). The current front-end proxy calls Functions server-to-server, so the browser does not need direct cross-origin access. Keep the app HTTPS-only.

## QR codes and occupancy

When a signed-in user creates a Spot, the API generates a 500px QR PNG, uploads it to `spot-qrs/spot-<spotId>.png`, and returns the stable image URL (`qrUrl`) and target website URL (`qrTargetUrl`). The destination origin comes from `SPOTTRACK_WEB_BASE_URL`; set it to the final HTTPS domain before creating Spots. QR images can be fetched again from the dashboard and printed. Persistent PNG storage is useful here because users can retrieve the same image later; the files are small. If you change your website domain, regenerate the QR images so they encode the new URL.

QR codes are optional shortcuts; users can also find Spots in the authenticated dashboard and open the Spot page directly. When used, the QR points to the deployed web app, for example:

```text
https://spottrack.example.com/?spotId=campus-gym&spotName=Campus%20Gym
```

The dashboard returns a searchable list of saved Spots. Spot names link to `/?spotId=<id>#spot`, so users can return without scanning a code. The API uses `spotId` as the stable identifier; the name in the URL is only a fallback while the API loads the saved spot. Guest IDs are random browser UUIDs, not names or email addresses. The API records check-in/check-out timestamps in `visits` and calculates active occupancy for the spot. The `getVisits` analytics route includes completed visits and ongoing visits in its 90-day time-weighted averages.

`joinSpot` checks existing visits before adding a new visit and rejects joins when full. These checks are not a transactional lock across multiple simultaneous requests; for a class prototype this is usually acceptable, but strict capacity enforcement needs an atomic reservation design.

## Deployment

Deploy `api/` to the Function App and `frontend/` to the HTTPS Node Web App as separate GitHub Actions jobs, keeping their deployment roots separate. Set `SPOTTRACK_API_BASE` on the Web App to the Function App URL ending in `/api`, for example `https://<function-app>.azurewebsites.net/api`. The same-origin proxy in `frontend/server.js` forwards only the Functions used by the app.

After deployment, set the required Function App settings including `SPOTTRACK_WEB_BASE_URL`, deploy the API, and configure the SQL schema and managed-identity access if using SQL synchronization. Signed-in users can create and delete their own Spots from the dashboard. The legacy admin-key path remains available for seeded Spots; never put the admin key in browser code or source control. The repository’s GitHub Actions deploy code only; they do not apply App Service settings or SQL schema changes.
