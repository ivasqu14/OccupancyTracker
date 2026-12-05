const crypto = require("crypto");
const { app } = require("@azure/functions");
const { getContainers } = require("../db");
const { HttpError, requireUser, response, errorResponse } = require("../auth");
const { readJson } = require("../http");
const { getSpot, getOccupancy, findActiveVisit } = require("../spots");

app.http("joinSpot", {
  methods: ["POST"],
  authLevel: "anonymous",
  handler: async (request, context) => {
    try {
      const body = await readJson(request);
      const spotId = typeof body.spotId === "string" ? body.spotId.trim() : "";
      const { spots, visits } = await getContainers();
      const spot = await getSpot(spots, spotId);

      let user = null;
      const authorization = request.headers.get("authorization");
      if (authorization) user = requireUser(request);
      const guestId = typeof body.guestId === "string" ? body.guestId.trim() : "";
      if (!user && !/^[a-zA-Z0-9_-]{16,100}$/.test(guestId)) {
        throw new HttpError(400, "A valid guestId is required when joining without an account.");
      }
      const visitorKey = user ? `user:${user.username}` : `guest:${guestId}`;
      const existing = await findActiveVisit(visits, spot.id, visitorKey);
      if (existing) {
        const currentOccupancy = await getOccupancy(visits, spot.id);
        return response(200, {
          success: true,
          alreadyJoined: true,
          visitId: existing.id,
          checkedInAt: existing.checkedInAt,
          spot: { id: spot.id, name: spot.name, capacity: spot.capacity, currentOccupancy },
        });
      }

      const currentOccupancy = await getOccupancy(visits, spot.id);
      if (currentOccupancy >= spot.capacity) throw new HttpError(409, "This Spot is at capacity.");
      const visit = {
        id: `visit_${crypto.randomUUID()}`,
        spotId: spot.id,
        visitorKey,
        userId: user?.sub || null,
        username: user?.username || null,
        guestId: user ? null : guestId,
        checkedInAt: new Date().toISOString(),
        checkedOutAt: null,
      };
      await visits.items.create(visit);
      const updatedOccupancy = await getOccupancy(visits, spot.id);
      return response(201, {
        success: true,
        alreadyJoined: false,
        visitId: visit.id,
        checkedInAt: visit.checkedInAt,
        spot: { id: spot.id, name: spot.name, capacity: spot.capacity, currentOccupancy: updatedOccupancy },
      });
    } catch (error) {
      return errorResponse(error, context);
    }
  },
});
