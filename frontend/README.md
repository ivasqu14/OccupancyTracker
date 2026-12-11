# spotTrack Front End

This folder is the deployment root for the HTTPS Node Web App. It contains the landing page, login/register form, searchable dashboard Spot catalog, past visits and owned Spots, optional QR spot links, join/leave controls, photo/message review UI, and the hourly occupancy analytics chart.

## GitHub deployment

Deploy the `frontend/` directory to the Node.js 22 App Service. Set the App Service setting `SPOTTRACK_API_BASE` to the Function App URL ending in `/api`, such as `https://<function-app>.azurewebsites.net/api`. `API_BASE` is accepted as an alias for the starter pipeline.

`server.js` serves `index.html` and proxies supported `/api/...` calls from the Web App to the Functions App. The browser stays on the website's HTTPS origin, so it does not make direct cross-origin API calls. The Functions App CORS allowlist should still contain the exact deployed website HTTPS origin for future direct clients.

## Local run

With Node.js 22 or newer, run `npm start` (or `node server.js`) in this folder, then open `http://localhost:8080`. Users can find and open locations from the signed-in dashboard; QR images remain an optional shortcut.

## QR URL

Spot pages use `https://<web-app-host>/?spotId=<stable-id>`. User-created Spots also get a permanent optional QR PNG in Blob Storage. Set `SPOTTRACK_WEB_BASE_URL` on the Function App to the production HTTPS website origin before users create Spots. Past visits are read-only, and users can open a location again from the dashboard Spot list.

## Occupancy analytics

The Spot page calls `GET /api/getVisits?spotId=<id>` and plots the returned 90-day average hourly occupancy. Use the day selector to view Monday through Sunday. The API returns fractional average counts rounded to one decimal place and includes ongoing visits in the window.
