# SpotTrack Web App

The frontend is the public SpotTrack website and the reverse proxy used by the browser to reach Azure Functions. It is deployed as a Node.js 22 Azure App Service. The application is intentionally lightweight: `server.js` serves the single-page `index.html` and uses Node’s built-in HTTP/HTTPS modules to forward approved API routes.

## Features

- Landing page and account registration/login.
- Signed-in dashboard with visit history, owned Spots, and a name-searchable Spot catalog.
- Spot pages with check-in/check-out, current occupancy, location reviews, and a Monday–Sunday hourly average occupancy chart.
- Local photo headcount using TensorFlow.js and COCO-SSD in the browser. The photo is not uploaded by this feature; only its detected count is sent to the API.
- Review text and image submission. Review images are uploaded through the API to Blob Storage.
- Optional persistent QR images for Spots. Users can open Spots from the dashboard without scanning a QR code.

## Configuration

Set `SPOTTRACK_API_BASE` in App Service to the Function App base URL ending in `/api`, for example:

```text
https://lab11-functionapp.azurewebsites.net/api
```

`API_BASE` is accepted as an alias. If neither is set, `server.js` uses its development fallback URL; explicitly configure `SPOTTRACK_API_BASE` for production. The browser calls same-origin `/api/...` URLs, and the Node server forwards the request to Functions with the query string, JSON body, and bearer authorization header.

The Web App should be HTTPS-only. Configure the Function App CORS allowlist with the website’s exact HTTPS origin if other clients call Functions directly. The shipped browser-to-API requests use the same-origin proxy and do not rely on cross-origin browser requests.

## Run locally

Requirements: Node.js 22.x and npm.

```bash
cd frontend
npm install
npm start
```

Open `http://localhost:8080`. To use a non-default Function App while running locally, set `SPOTTRACK_API_BASE` before starting the server. Run the API separately with Azure Functions Core Tools; see [`../api/README.md`](../api/README.md).

The website loads the TensorFlow.js and COCO-SSD scripts from jsDelivr, and COCO-SSD retrieves its pretrained model weights separately. Photo headcount therefore requires the client browser to reach those public hosts. First-time model initialization can take longer than subsequent counts; failures are shown in the count status area. Safari may behave differently from Chromium browsers depending on network access and its TensorFlow.js backend.

## Dashboard and Spot routing

The dashboard obtains the user’s visits and the Spot catalog from `GET /api/getDashboard`. Spot names link to URLs of the form:

```text
https://<web-app-host>/?spotId=<spot-id>#spot
```

The Spot ID is the stable identifier; the display name is fetched from the API. Users may search for and revisit any listed Spot from the dashboard. A QR image can encode the same URL as an optional shortcut.

## Occupancy analytics

Each Spot page calls `GET /api/getVisits?spotId=<spot-id>`, then plots its 24 hourly average points for the selected weekday. The API calculates time-weighted average occupancy for each hour and weekday over the previous 90 days, includes open visits through the current time, and returns averages rounded to one decimal place. The day selector displays Monday through Sunday; the API response is timezone-aware and the frontend passes the browser’s IANA time zone.

## Deployment workflow

[`../.github/workflows/main_occupancytrackweb.yml`](../.github/workflows/main_occupancytrackweb.yml) deploys this directory to the `OccupancyTrackWeb` Production slot. A push to `main` runs it when `frontend/**` or the workflow itself changes. The workflow installs dependencies, runs build/test scripts if present, uploads an artifact, authenticates to Azure using the repository’s OIDC-backed GitHub Secrets, and deploys the artifact. It can also be started manually with `workflow_dispatch`.

The workflow does not configure App Service settings. Set `SPOTTRACK_API_BASE`, the Node.js runtime/stack, startup command (`npm start` if needed), and HTTPS configuration in Azure. Changes limited to the root README, `docs/`, or `api/` do not trigger this frontend deployment.
