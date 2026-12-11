# spotTrack Azure Functions API

Node.js 22 Azure Functions API for the SpotTrack front end. Deploy this folder to the Function App from its own GitHub Actions workflow/job.

## Functions

- `GET /api/getSpot?spotId=<id>`: spot details and current occupancy.
- `POST /api/createSpot`: signed-in users create their own Spot; administrators can still create Spots with `x-admin-key`. Generates and stores its permanent QR image.
- `POST /api/deleteSpot`: delete a Spot you created and its QR image.
- `GET /api/getDashboard`: signed-in user's visit history and owned Spots.
- `GET /api/getVisits?spotId=<id>`: average occupancy by hour for each weekday, based on the previous 90 days.
- `POST /api/joinSpot`: check in a user (bearer token) or guest UUID.
- `POST /api/leaveSpot`: check out by visit ID.
- `POST /api/register`: create an account.
- `POST /api/login`: verify a password and return a 12-hour bearer token.
- `GET /api/getPosts?spotId=<id>`: location-specific reviews.
- `POST /api/createPost`: authenticated message/photo review.
- `POST /api/uploadImage`: authenticated image upload to Blob Storage.

See [`../docs/backend-function-contract.md`](../docs/backend-function-contract.md) for request shapes, data model, and deployment details.

## Required Function App settings

Configure these in Azure Function App settings (or in a private local `local.settings.json` for development):

- `AzureWebJobsStorage` (the Functions host storage connection; on Flex Consumption, keep the platform-provided deployment storage setting and don't add the invalid `FUNCTIONS_WORKER_RUNTIME` app setting)
- `CosmosDBConnection`
- `StorageConnection`
- `SPOTTRACK_WEB_BASE_URL` (the deployed website origin, HTTPS, no trailing slash)
- `JWT_SECRET` (random, at least 32 characters)
- `ADMIN_API_KEY` (random, at least 32 characters)

The code creates database `spottrack` and its containers the first time they are needed. `images` holds public review photos and `spot-qrs` holds optional public QR PNGs. Anyone with a QR image URL can retrieve it, and its contents link to that Spot; users can also find and open Spots from the dashboard without a QR code. The container must allow Blob anonymous access, as must the storage account. Set `SPOTTRACK_WEB_BASE_URL` so QR images encode the correct production site URL.

## Local development

Copy `local.settings.example.json` to `local.settings.json`, fill in real local values, then from this folder run `npm install` and `npm start` with Azure Functions Core Tools installed. `local.settings.json` is gitignored; never commit it.
