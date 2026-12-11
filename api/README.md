# SpotTrack API

This directory contains the Node.js 22 Azure Functions application for SpotTrack. It exposes the application’s HTTP API and includes a Cosmos DB change-feed trigger that synchronizes visits to Azure SQL. The API uses the Azure Functions Node.js v4 programming model, Cosmos DB for operational data, Blob Storage for uploaded media and QR images, and managed identity for Azure SQL access.

## Functions

| Function | Method and route | Purpose |
| --- | --- | --- |
| `register` | `POST /api/register` | Create an account with a salted scrypt password hash. |
| `login` | `POST /api/login` | Verify credentials and issue a 12-hour signed bearer token. |
| `getDashboard` | `GET /api/getDashboard` | Return the authenticated user’s visit history, owned Spots, and searchable Spot catalog. |
| `createSpot` | `POST /api/createSpot` | Create a Spot for the authenticated user, or create a seeded Spot using the admin key. Also creates and stores its optional QR PNG. |
| `deleteSpot` | `POST /api/deleteSpot` | Delete a Spot owned by the authenticated user and remove its QR image. |
| `getSpot` | `GET /api/getSpot?spotId=<id>` | Return the Spot’s capacity and current occupancy. |
| `joinSpot` | `POST /api/joinSpot` | Check in a user or guest. Rejects a full Spot and avoids duplicate active visits for the same visitor. |
| `leaveSpot` | `POST /api/leaveSpot` | Check out the matching signed-in user or guest visit. |
| `getVisits` | `GET /api/getVisits?spotId=<id>` | Calculate time-weighted average occupancy for each weekday and hour over the previous 90 days. |
| `getPosts` | `GET /api/getPosts?spotId=<id>` | Return posts for one Spot. |
| `createPost` | `POST /api/createPost` | Create a signed-in user’s text or photo review. |
| `uploadImage` | `POST /api/uploadImage` | Validate and upload a review image to Blob Storage. |
| `photoOccupancyUpdate` | `POST /api/photoOccupancyUpdate` | Add synthetic guest visits when the browser-detected count is above the current occupancy. |
| `syncVisits` | Cosmos DB trigger | Project inserted or changed visit records from the Cosmos DB change feed into Azure SQL. |

The HTTP contract, authentication headers, request payload examples, and data model are documented in [`../docs/backend-function-contract.md`](../docs/backend-function-contract.md).

## Application settings

Set application settings on the Function App in Azure. Use Azure settings or a local-only settings file for secrets; never commit real credentials.

| Setting | Required | Description |
| --- | --- | --- |
| `CosmosDBConnection` | Yes | Cosmos DB connection string. The API uses it for HTTP data operations and the `syncVisits` change-feed trigger. |
| `StorageConnection` | Yes for uploads/QR generation | Full Storage account connection string used by the Blob SDK. |
| `JWT_SECRET` | Yes | Random value with at least 32 characters for signing login tokens. |
| `ADMIN_API_KEY` | For administrator seeding | Random value with at least 32 characters. Send in `x-admin-key`; never include it in the website. |
| `SPOTTRACK_WEB_BASE_URL` | Yes for Spot creation | HTTPS public origin of the website, without a trailing slash. Spot creation currently generates a permanent optional QR image and encodes this destination. |
| `SQL_SERVER` | Yes for visit synchronization | Azure SQL logical server hostname, for example `myserver.database.windows.net`. |
| `SQL_DATABASE` | Yes for visit synchronization | Name of the Azure SQL database containing the SpotTrack schema. |
| `AzureWebJobsStorage` | Hosting-plan dependent | Storage used by the Functions host. Local Functions Core Tools commonly needs this setting. Flex Consumption manages deployment storage differently; retain its platform-provided configuration and do not add an app setting the Flex Portal rejects. |
| `FUNCTIONS_WORKER_RUNTIME` | Hosting-plan dependent | Local/non-Flex hosts may require `node`. Flex Consumption configures the runtime stack separately and may reject this setting in the app settings blade. |

The Web App uses `SPOTTRACK_API_BASE` (or `API_BASE`) to select the Function App URL. That setting belongs on the Web App, not in the Function App. See the [root README](../README.md) for the architecture and deployment workflow details.

### Azure SQL identity and schema

`syncVisits` connects with the Function App’s system-assigned managed identity; it does not use a SQL password. Enable that identity, create a database principal for it, and grant the permissions needed to read and upsert `Locations` and `Visits`. Configure SQL network/firewall access so the Function App can reach the server.

Run [`../sqldatabase/schema.sql`](../sqldatabase/schema.sql) against the SQL database before relying on visit synchronization. The schema is not deployed by this Functions package or GitHub Actions. The Cosmos change-feed trigger uses a lease container named `sql-sync-leases` to remember its progress. Cosmos DB remains the application’s operational source of truth; SQL is an asynchronous reporting projection.

### Blob Storage access

The API creates `images` for review photos and `spot-qrs` for optional permanent QR PNGs. Both use Blob-level anonymous read access so the website can render their direct URLs. Anonymous users cannot create containers or upload objects; uploads use the Function App’s authorized `StorageConnection`. Account-level Blob anonymous access must be enabled for the container ACLs to work. Treat anything placed in these containers as public to anyone with its URL.

## Cosmos DB model

On first use, `src/db.js` creates the `spottrack` database and these containers:

| Container | Partition key | Stores |
| --- | --- | --- |
| `users` | `/username` | Account names, display names, and password hashes. |
| `spots` | `/id` | Location name, capacity, creator ID, and optional QR metadata. |
| `visits` | `/spotId` | Check-in/out interval, visitor identity key, and source. |
| `posts` | `/spotId` | Spot-scoped reviews. |

## Local development

### Requirements

- Node.js 22.x.
- Azure Functions Core Tools v4.
- Development Cosmos DB and Storage credentials for the HTTP functions you want to exercise.

From this directory, copy `local.settings.example.json` to `local.settings.json` and replace the placeholder values. Then run:

```bash
npm install
npm start
```

The `start` script runs `func start`. The local settings file is gitignored and must not be committed. Configure `SPOTTRACK_WEB_BASE_URL` to the local or deployed website URL when creating Spots so generated QR codes point to the intended site.

The SQL change-feed trigger additionally requires `SQL_SERVER`, `SQL_DATABASE`, a prepared SQL schema, and a managed identity/token configuration accepted by the local environment. In Azure, it uses the Function App’s managed identity. If SQL is not configured, visit synchronization will fail even though the core Cosmos-backed HTTP API may be available.

## Deployment

The repository workflow [`../.github/workflows/main_lab11-functionapp.yml`](../.github/workflows/main_lab11-functionapp.yml) deploys this directory to the `lab11-functionapp` Production slot. It runs when a push to `main` changes `api/**` or the workflow file, and it can be started manually with `workflow_dispatch`. Set the Function App settings and managed identity in Azure separately; the workflow deploys code and dependencies, not Azure settings or SQL schema changes.

Keep the Web App and Function App HTTPS-only. The website’s same-origin proxy sends requests from App Service to Functions server-to-server. An exact website origin may be configured in Function App CORS for other direct clients, but the shipped browser flow does not call the Function App directly.
