const crypto = require("crypto");
const { app } = require("@azure/functions");
const QRCode = require("qrcode");
const { getContainers } = require("../db");
const { response, errorResponse, HttpError, requireUser } = require("../auth");
const { readJson } = require("../http");
const { uploadSpotQr } = require("../storage");

function hasAdminKey(request) {
  const expected = process.env.ADMIN_API_KEY || "";
  const supplied = request.headers.get("x-admin-key") || "";
  if (!expected || Buffer.byteLength(expected) < 32) {
    throw new HttpError(503, "ADMIN_API_KEY must be configured with at least 32 characters.");
  }
  const expectedBytes = Buffer.from(expected);
  const suppliedBytes = Buffer.from(supplied);
  return expectedBytes.length === suppliedBytes.length && crypto.timingSafeEqual(expectedBytes, suppliedBytes);
}

app.http("createSpot", {
  methods: ["POST"],
  authLevel: "anonymous",
  handler: async (request, context) => {
    try {
      const body = await readJson(request);
      const authorization = request.headers.get("authorization") || "";
      const isAdmin = !authorization && !!request.headers.get("x-admin-key") && hasAdminKey(request);
      const user = authorization ? requireUser(request) : null;
      if (!isAdmin && !user) throw new HttpError(401, "Sign in to create a Spot.");

      const name = typeof body.name === "string" ? body.name.trim() : "";
      const capacity = Number(body.capacity);
      if (!name || name.length > 120) throw new HttpError(400, "Spot name must be 1–120 characters.");
      if (!Number.isInteger(capacity) || capacity < 1 || capacity > 1000000) {
        throw new HttpError(400, "Capacity must be a whole number above zero.");
      }

      const webBaseUrl = (process.env.SPOTTRACK_WEB_BASE_URL || "").replace(/\/$/, "");
      if (!webBaseUrl || !/^https:\/\//i.test(webBaseUrl)) {
        throw new HttpError(503, "SPOTTRACK_WEB_BASE_URL must be set to the public HTTPS website URL.");
      }

      const id = isAdmin && typeof body.id === "string" && body.id.trim()
        ? body.id.trim()
        : `${name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 45) || "spot"}-${crypto.randomBytes(5).toString("hex")}`;
      if (!/^[a-zA-Z0-9_-]{2,100}$/.test(id)) throw new HttpError(400, "Spot id must use 2–100 letters, numbers, underscores or hyphens.");

      const { spots } = await getContainers();
      const createdAt = new Date().toISOString();
      const targetUrl = `${webBaseUrl}/?spotId=${encodeURIComponent(id)}`;
      const qrBuffer = await QRCode.toBuffer(targetUrl, { type: "png", width: 500, margin: 2 });
      const qrUrl = await uploadSpotQr(id, qrBuffer);
      const spot = {
        id,
        name,
        capacity,
        createdAt,
        ...(user ? { createdByUserId: user.sub, createdByUsername: user.username } : {}),
        qrUrl,
        qrTargetUrl: targetUrl,
      };
      await spots.items.create(spot);
      return response(201, { success: true, spot });
    } catch (error) {
      if (error.code === 409 || error.statusCode === 409) {
        return response(409, { success: false, error: "That Spot id already exists. Try again." });
      }
      return errorResponse(error, context);
    }
  },
});
