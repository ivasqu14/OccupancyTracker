# spotTrack Azure Functions API

Node.js 22 Azure Functions API for the SpotTrack front end. Deploy this folder to the Function App from its own GitHub Actions workflow/job.

## Functions

- `GET /api/getSpot?spotId=<id>`: spot details and current occupancy.
- `POST /api/createSpot`: create/update a spot. Requires `x-admin-key`.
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

- `AzureWebJobsStorage`
- `FUNCTIONS_WORKER_RUNTIME=node`
- `CosmosDBConnection`
- `StorageConnection`
- `JWT_SECRET` (random, at least 32 characters)
- `ADMIN_API_KEY` (random, at least 32 characters)

The code creates database `spottrack` and its four containers the first time they are needed. Configure the `images` Blob Storage container for anonymous blob reads if the project will display public photo URLs. See the contract doc for the tradeoff and CORS/HTTPS setup.

## Local development

Copy `local.settings.example.json` to `local.settings.json`, fill in real local values, then from this folder run `npm install` and `npm start` with Azure Functions Core Tools installed. `local.settings.json` is gitignored; never commit it.
