// ============================================================
// INST347 - Tiny web server for the website
// App Service runs "npm start", which runs this file.
//   /        -> sends index.html
//   /config  -> tells the page where the API is (from the API_BASE app setting)
// No packages needed - it only uses what comes with Node.js.
// ============================================================

const http = require("http");
const https = require("https");
const fs = require("fs");
const path = require("path");

// App Service tells us which port to listen on through the PORT variable
const port = process.env.PORT || 8080;
const page = path.join(__dirname, "index.html");
const apiBase = (process.env.SPOTTRACK_API_BASE || process.env.API_BASE ||
  "https://lab11-functionapp-fbdxa9ckfjf0aea3.westus-01.azurewebsites.net/api").replace(/\/+$/, "");
const apiMethods = {
  getSpot: "GET",
  createSpot: "POST",
  joinSpot: "POST",
  leaveSpot: "POST",
  login: "POST",
  register: "POST",
  getPosts: "GET",
  createPost: "POST",
  uploadImage: "POST",
  getDashboard: "GET",
  deleteSpot: "POST",
  getVisits: "GET",
  photoOccupancyUpdate: "POST",
};

http
  .createServer((request, response) => {
    const requestUrl = new URL(request.url, "http://localhost");
    const urlPath = requestUrl.pathname;

    // The page asks here for the API address. It lives in an app setting,
    // not in the code, so each copy of the app can point at its own API.
    if (urlPath === "/config") {
      response.writeHead(200, { "Content-Type": "application/json" });
      response.end(JSON.stringify({ apiBase: "/api" }));
      return;
    }

    // Keep browser calls same-origin and forward them from Node to Azure.
    // The Function App preflight currently lacks Access-Control-Allow-Origin.
    if (urlPath.startsWith("/api/")) {
      const functionName = urlPath.slice("/api/".length);
      if (!apiMethods[functionName]) {
        response.writeHead(404, { "Content-Type": "application/json" });
        response.end(JSON.stringify({ success: false, error: "Unknown API function" }));
        return;
      }
      if (request.method !== apiMethods[functionName]) {
        response.writeHead(405, { "Content-Type": "application/json", "Allow": apiMethods[functionName] });
        response.end(JSON.stringify({ success: false, error: "Method not allowed" }));
        return;
      }

      const upstream = https.request(apiBase + "/" + functionName + requestUrl.search, {
        method: request.method,
        headers: {
          "Content-Type": request.headers["content-type"] || "application/json",
          ...(request.headers.authorization ? { Authorization: request.headers.authorization } : {}),
        },
      }, (apiResponse) => {
        response.writeHead(apiResponse.statusCode || 502, {
          "Content-Type": apiResponse.headers["content-type"] || "application/json",
          "Cache-Control": "no-store",
        });
        apiResponse.pipe(response);
      });

      upstream.setTimeout(60000, () => upstream.destroy(new Error("The API request timed out.")));
      upstream.on("error", (error) => {
        if (!response.headersSent) {
          response.writeHead(502, { "Content-Type": "application/json" });
          response.end(JSON.stringify({ success: false, error: "Could not reach the configured API." }));
        } else {
          response.destroy(error);
        }
      });
      request.pipe(upstream);
      return;
    }

    if ((urlPath === "/" || urlPath === "/index.html") && request.method === "GET") {
      fs.readFile(page, (error, contents) => {
        if (error) {
          response.writeHead(500, { "Content-Type": "text/plain" });
          response.end("index.html not found next to server.js");
          return;
        }
        response.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
        response.end(contents);
      });
      return;
    }

    // Anything else really doesn't exist. A clear 404 beats sending the
    // page back for every address, which hides mistakes.
    response.writeHead(404, { "Content-Type": "text/plain" });
    response.end("Not found: " + urlPath);
  })
  .listen(port, () => console.log("Website running on port " + port));
