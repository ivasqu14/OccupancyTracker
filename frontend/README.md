# spotTrack Front End

This folder is the deployment root for the HTTPS Node Web App. It contains the landing page, login/register form, authenticated dashboard with past visits and owned Spots, QR spot view, join/leave controls, photo/message review UI, and same-origin API proxy.

## GitHub deployment

Deploy the `frontend/` directory to the Node.js 22 App Service. Set the App Service setting `SPOTTRACK_API_BASE` to the Function App URL ending in `/api`, such as `https://<function-app>.azurewebsites.net/api`. `API_BASE` is accepted as an alias for the starter pipeline.

`server.js` serves `index.html` and proxies supported `/api/...` calls from the Web App to the Functions App. The browser stays on the website's HTTPS origin, so it does not make direct cross-origin API calls. The Functions App CORS allowlist should still contain the exact deployed website HTTPS origin for future direct clients.

## Local run

With Node.js 22 or newer, run `npm start` (or `node server.js`) in this folder, then open `http://localhost:8080`. For a QR scan from another device, use the computer's LAN address in the QR URL and keep both devices on the same network.

## QR URL

Use `https://<web-app-host>/?spotId=<stable-id>` and optionally `&spotName=<display-name>`. User-created Spots get a permanent QR PNG in Blob Storage. Set `SPOTTRACK_WEB_BASE_URL` on the Function App to the production HTTPS website origin before users create Spots. The dashboard history is read-only; returning to a Spot requires scanning its QR code.
