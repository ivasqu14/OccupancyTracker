# spotTrack

Azure-hosted occupancy tracker prototype. This repository has separate `frontend/` and `api/` deployment roots for GitHub Actions. The counter API that came from the professor's starter has been replaced with SpotTrack Functions. The lecture 8 social project was used as a reference for login and post/photo flows.

## Deploy through GitHub Actions

Deploy the two folders as separate applications:

- **Azure Web App:** deploy `frontend/` using Node.js 22. Set `SPOTTRACK_API_BASE` to the Function App URL ending in `/api` (the supplied API URL is currently the default).
- **Azure Function App:** deploy `api/` using Node.js 22, installing dependencies from `api/package-lock.json`.

Configure the Function App settings listed in [api/README.md](api/README.md). Add the exact public HTTPS Web App origin to the Function App's CORS allowed origins (for example, `https://your-site.azurewebsites.net`, no path or trailing slash). Keep the Web App HTTPS-only. The browser calls same-origin `/api/...` routes and the Web App's Node server proxies them to the Functions App, so browser CORS does not block those requests.

## Cosmos DB

Set `CosmosDBConnection` in the Function App. On first request, the API creates database `spottrack` and containers `users`, `spots`, `visits`, and `posts` with the partition keys documented in [the Function contract](docs/backend-function-contract.md).

## Photo storage

Yes, user photos need Blob Storage. Set `StorageConnection` in the Function App. The API creates an `images` container with blob-level anonymous read access when the first photo is uploaded. For Azure accounts that block public blob access, create the container and enable anonymous blob reads at the storage-account level first. The prototype returns public image URLs, so only upload photos intended to be public; use private blobs and SAS URLs if posts need access control.

## Find locations and optional QR codes

Signed-in users can create, find, and reopen Spots from the dashboard. Spot names link directly to their Spot pages, and the dashboard includes a name search across all Spots. QR codes remain optional shortcuts. For initial seeded locations, an administrator can still create a Spot through the API (do not put the admin key in the website or repository):

```sh
export SPOTTRACK_API_BASE="https://<function-app>.azurewebsites.net/api"
export ADMIN_API_KEY="<the same secret configured in Azure>"

curl -X POST "$SPOTTRACK_API_BASE/createSpot" \
  -H "Content-Type: application/json" \
  -H "x-admin-key: $ADMIN_API_KEY" \
  -d '{"id":"campus-gym","name":"Campus Gym","capacity":80}'
```

The QR image, if used, points to the HTTPS Web App:

```text
https://your-site.azurewebsites.net/?spotId=campus-gym
```

Full request and response shapes, security notes, and the function list are in [docs/backend-function-contract.md](docs/backend-function-contract.md).

## Folder-specific instructions

- [Frontend deployment and local run](frontend/README.md)
- [Functions setup and local run](api/README.md)
