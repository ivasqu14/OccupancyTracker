const crypto = require("crypto");
const { app } = require("@azure/functions");
const { getContainers } = require("../db");
const { response, errorResponse, HttpError } = require("../auth");
const { readJson } = require("../http");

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
      if (!hasAdminKey(request)) throw new HttpError(403, "Administrator key is not valid.");
      const body = await readJson(request);
      const id = typeof body.id === "string" ? body.id.trim() : "";
      const name = typeof body.name === "string" ? body.name.trim() : "";
      const capacity = Number(body.capacity);
      if (!/^[a-zA-Z0-9_-]{2,100}$/.test(id)) throw new HttpError(400, "Spot id must use 2–100 letters, numbers, underscores or hyphens.");
      if (!name || name.length > 120) throw new HttpError(400, "Spot name must be 1–120 characters.");
      if (!Number.isInteger(capacity) || capacity < 1 || capacity > 1000000) {
        throw new HttpError(400, "Capacity must be a whole number above zero.");
      }

      const { spots } = await getContainers();
      const spot = { id, name, capacity, createdAt: new Date().toISOString() };
      await spots.items.upsert(spot);
      return response(201, { success: true, spot });
    } catch (error) {
      return errorResponse(error, context);
    }
  },
});
