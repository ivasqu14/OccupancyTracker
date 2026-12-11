# SpotTrack

SpotTrack is a cloud occupancy tracker for shared spaces. Visitors can check into a Spot as a guest or as a signed-in user, view current occupancy, and—when signed in—post a message or photo review. Account holders can browse Spots, revisit them from their dashboard, create locations, review their past visits, and view weekday-by-weekday hourly occupancy trends.

This repository contains the web application, Azure Functions API, SQL reporting schema, and GitHub Actions deployment workflows. Cosmos DB is the operational source of truth for accounts, Spots, visits, and reviews. Azure SQL receives an asynchronous copy of visit activity for relational reporting.

## Architecture and Azure resources

```mermaid
flowchart LR
    Browser[Visitor browser] -->|HTTPS website| WebApp[Azure App Service<br/>OccupancyTrackWeb]
    WebApp -->|Same-origin /api proxy<br/>server-to-server HTTPS| Functions[Azure Functions<br/>lab11-functionapp]
    Functions -->|SDK operations| Cosmos[(Azure Cosmos DB<br/>spottrack database)]
    Functions -->|review photos and QR PNGs| Blobs[(Azure Blob Storage)]
    Cosmos -->|visits change feed| Sync[syncVisits trigger]
    Sync -->|Managed Identity over TLS| SQL[(Azure SQL Database)]
    Functions -->|Functions host state| HostStorage[(Azure Functions storage)]
    Browser -->|TensorFlow.js model and weights| ModelCDN[Public model CDN]
```

| Azure resource | What it does | How the code uses it |
| --- | --- | --- |
| **Azure App Service (Web App)** | Hosts the public HTTPS website. | Runs `frontend/server.js`, which serves `frontend/index.html` and proxies supported `/api/...` requests to the Function App. This keeps browser API calls on the website origin and avoids a browser-to-Functions CORS dependency. |
| **Azure Functions** | Runs the application API and background trigger. | Node.js 22 Functions use the v4 programming model. HTTP functions handle authentication, Spots, check-ins, reviews, photo-count occupancy updates, and analytics. `syncVisits` listens to the Cosmos DB change feed. |
| **Azure Cosmos DB** | Stores the application’s operational records. | The API creates the `spottrack` database and its containers on first use: `users` (`/username`), `spots` (`/id`), `visits` (`/spotId`), and `posts` (`/spotId`). It is the source of truth used by the web experience. |
| **Azure Storage account** | Supports the Functions host and stores media. | `AzureWebJobsStorage` is host/platform storage. `StorageConnection` is the Blob SDK connection used by the application for review photos in `images` and optional permanent QR images in `spot-qrs`. These are separate settings even if they point to the same account. |
| **Azure SQL logical server and database** | Provides a relational copy and reporting views for visit data. | The Cosmos change-feed trigger `syncVisits` maps Cosmos Spot and visit IDs into `Locations` and `Visits`. The schema and views are in [`sqldatabase/schema.sql`](sqldatabase/schema.sql). Cosmos remains the source for the interactive site; SQL is the reporting projection. |

### Request and data flow

1. The browser requests the site from App Service. After login, it sends same-origin calls to `/api/...`.
2. `frontend/server.js` forwards those requests over HTTPS to the configured Function App URL. It forwards the bearer token for authenticated operations.
3. HTTP Functions read and write Cosmos DB. Spot membership creates a visit record; leaving updates its checkout timestamp. Dashboard and chart requests query the stored records.
4. The `syncVisits` Cosmos DB trigger asynchronously copies new or changed visits to Azure SQL. SQL synchronization is eventually consistent with Cosmos because it runs from the change feed.
5. Review photos and QR PNGs are uploaded by the Functions API to Blob Storage. Containers are created by the code when first needed. Current image URLs are public-read, so only upload content intended to be viewable by anyone who has its URL.
6. “Count people in a photo” runs in the browser with TensorFlow.js and COCO-SSD. The selected photo is analyzed locally and is not uploaded by the headcount feature; only the resulting count is sent to `photoOccupancyUpdate`.

## Repository layout

```text
api/                         Azure Functions app and API documentation
docs/backend-function-contract.md
frontend/                    Website, dashboard, and same-origin API proxy
sqldatabase/                 Azure SQL schema and setup guide
.github/workflows/           Separate Web App and Function App deployments
```

## Prerequisites

- Node.js 22.x and npm.
- Azure Functions Core Tools v4 to run the API locally.
- Azure resources configured as described below for end-to-end local development.
- GitHub Actions secrets for the Azure federated-identity deployment used by the included workflows.

## Configure Azure

Set these application settings on the **Function App**. Keep secrets in Azure settings or GitHub Secrets; do not commit real values in the example settings file.

| Setting | Required for | Purpose |
| --- | --- | --- |
| `CosmosDBConnection` | API | Cosmos DB account connection string. The account needs permissions to create/use the database and containers. |
| `StorageConnection` | Media and QR images | Full Blob Storage connection string used by the Azure Storage SDK. |
| `SPOTTRACK_WEB_BASE_URL` | Spot creation | Public HTTPS website origin encoded into the automatically generated optional QR image, e.g. `https://occupancytrackweb.azurewebsites.net`, with no trailing slash. Users can open Spots from the dashboard without using a QR image. |
| `JWT_SECRET` | Login | Random secret of at least 32 characters used to sign 12-hour bearer tokens. |
| `ADMIN_API_KEY` | Admin seeding | Random secret of at least 32 characters for the legacy administrator `createSpot` route. Never expose it to the browser. |
| `SQL_SERVER` | Visit synchronization | Azure SQL logical server host name, such as `myserver.database.windows.net` (no protocol or port). |
| `SQL_DATABASE` | Visit synchronization | Azure SQL database name containing the schema in `sqldatabase/schema.sql`. |
| `AzureWebJobsStorage` | Functions host | Storage used by the Functions host when required by the hosting plan. On Flex Consumption, retain the platform’s deployment-storage configuration; do not add `FUNCTIONS_WORKER_RUNTIME` if the platform rejects it. |

Enable the Function App’s **system-assigned managed identity** and grant it a database user with appropriate write permissions in Azure SQL. The SQL client uses managed-identity authentication rather than a SQL username/password. Allow the Function App to reach the SQL server through its firewall/network configuration.

For the Web App, set `SPOTTRACK_API_BASE` to the Function App URL ending in `/api`, for example `https://lab11-functionapp.azurewebsites.net/api`. `API_BASE` is also supported as an alias. The server has a development fallback URL, but production should set the correct app-specific value explicitly.

The website and Function App should use HTTPS. The Functions CORS allowlist may contain the website’s exact HTTPS origin for other direct clients. The shipped browser flow uses the Web App proxy and therefore sends its API requests to the same origin.

### Blob access

The application creates `images` and `spot-qrs` containers with Blob-level anonymous read access so the browser can display photos and QR PNGs from their URLs. Account-level anonymous Blob access must also be allowed. This enables **read access only** for anonymous visitors; container creation and uploading still use the Function App’s authorized `StorageConnection`. Do not put sensitive images in these public containers. If public reads are not acceptable, replace direct public URLs with private blobs and short-lived SAS URLs.

### Cosmos DB and SQL setup

Cosmos DB database and container creation is handled by the API. The Functions Cosmos trigger also creates/uses a lease container named `sql-sync-leases` to track change-feed progress.

Create the Azure SQL tables, indexes, and reporting views by running [`sqldatabase/schema.sql`](sqldatabase/schema.sql) against the target database before enabling visit synchronization. Configure the Function App managed identity as a SQL principal and grant it the permissions needed to read and upsert the `Locations` and `Visits` records. The SQL script is separate from the Functions deployment and is not automatically executed by GitHub Actions.

## Run locally

### Frontend

```bash
cd frontend
npm install
npm start
```

Open `http://localhost:8080`. Set `SPOTTRACK_API_BASE` in the environment when you need to point the proxy at a non-default Function App. The browser calls the local proxy at `/api`; it does not need a direct Functions CORS exception.

### API

Copy `api/local.settings.example.json` to `api/local.settings.json`, replace placeholders with development values, then start the Functions host:

```bash
cd api
npm install
npm start
```

Azure Functions Core Tools v4 must be installed. The local settings file is gitignored and must never be committed. For local Functions Core Tools, set the Node worker runtime as shown in the example if required by that host. Azure Flex Consumption can configure its runtime stack separately and may reject a `FUNCTIONS_WORKER_RUNTIME` app setting. Visit-change synchronization also needs a reachable SQL database and credentials supported by the local environment; in Azure it uses the Function App managed identity.

## GitHub Actions CI/CD

The repository has two independent workflows so frontend-only changes do not deploy the API and API-only changes do not deploy the website.

| Workflow | Trigger on `main` | Build and deployment |
| --- | --- | --- |
| [`main_occupancytrackweb.yml`](.github/workflows/main_occupancytrackweb.yml) | Pushes affecting `frontend/**` or that workflow file; also supports `workflow_dispatch`. | Installs frontend dependencies, runs build/test scripts if present, uploads a build artifact, authenticates to Azure with GitHub OIDC, and deploys to the Production slot of `OccupancyTrackWeb`. |
| [`main_lab11-functionapp.yml`](.github/workflows/main_lab11-functionapp.yml) | Pushes affecting `api/**` or that workflow file; also supports `workflow_dispatch`. | Installs API dependencies, runs build/test scripts if present, packages the Function App, authenticates to Azure with GitHub OIDC, and deploys to the Production slot of `lab11-functionapp`. |

Both workflows use `actions/checkout`, `actions/setup-node` with Node.js 22, artifacts to pass the build output between jobs, and `azure/login@v2` followed by the corresponding Azure deploy action. Azure login uses the repository’s configured `AZUREAPPSERVICE_CLIENTID_*`, `AZUREAPPSERVICE_TENANTID_*`, and `AZUREAPPSERVICE_SUBSCRIPTIONID_*` secrets with federated credentials. The deployment identity needs permission to deploy to its target App Service resource.

The workflows do not deploy Azure application settings or SQL schema changes. Configure settings and database access in Azure separately. A push that only changes `README.md`, `docs/**`, or `sqldatabase/**` does not match either workflow’s path filter; deploy those external changes (such as running the SQL schema) separately when necessary. Workflow dispatch can be used for a manual redeployment.

## API overview

The API includes account registration and login, dashboard and Spot discovery, Spot creation/deletion, guest or signed-in check-in and checkout, location-scoped reviews, photo uploads, photo-count occupancy updates, and weekday/hourly occupancy analytics. See [`api/README.md`](api/README.md) for the function list and [`docs/backend-function-contract.md`](docs/backend-function-contract.md) for request shapes and data contracts.

## Security and operational notes

- Passwords are stored as salted scrypt hashes; the API returns signed bearer tokens after login.
- Keep `JWT_SECRET`, `ADMIN_API_KEY`, and all database/storage credentials out of source control and frontend configuration.
- Blob image URLs are public-read; a URL is sufficient to view the image.
- The photo headcount model and its weights are loaded by the user’s browser from public CDN/model hosts. The selected photo is processed locally.
- Cosmos DB remains authoritative for the app. Azure SQL replication runs asynchronously through the change feed.
- The current capacity check is suitable for a course prototype, but simultaneous joins can race; strict reservations require an atomic capacity-control design.

## Further documentation

- [Frontend setup and behavior](frontend/README.md)
- [Functions setup and configuration](api/README.md)
- [HTTP contract, data model, and deployment notes](docs/backend-function-contract.md)
- [Azure SQL schema setup](sqldatabase/README.md)
