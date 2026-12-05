const { app } = require("@azure/functions");
const { getContainers } = require("../db");
const { HttpError, requireUser, response, errorResponse } = require("../auth");
const { readJson } = require("../http");
const { getSpot, getOccupancy } = require("../spots");

app.http("leaveSpot", {
  methods: ["POST"],
  authLevel: "anonymous",
  handler: async (request, context) => {
    try {
      const body = await readJson(request);
      const spotId = typeof body.spotId === "string" ? body.spotId.trim() : "";
      const visitId = typeof body.visitId === "string" ? body.visitId.trim() : "";
      if (!visitId) throw new HttpError(400, "visitId is required.");
      const { spots, visits } = await getContainers();
      const spot = await getSpot(spots, spotId);

      let visitorKey;
      const authorization = request.headers.get("authorization");
      if (authorization) {
        const user = requireUser(request);
        visitorKey = `user:${user.username}`;
      } else {
        const guestId = typeof body.guestId === "string" ? body.guestId.trim() : "";
        if (!/^[a-zA-Z0-9_-]{16,100}$/.test(guestId)) throw new HttpError(400, "A valid guestId is required.");
        visitorKey = `guest:${guestId}`;
      }

      let visit;
      try {
        ({ resource: visit } = await visits.item(visitId, spot.id).read());
      } catch (error) {
        if (error.code === 404 || error.statusCode === 404) visit = null;
        else throw error;
      }
      if (!visit || visit.visitorKey !== visitorKey) throw new HttpError(404, "Active visit not found.");
      if (!visit.checkedOutAt) {
        visit.checkedOutAt = new Date().toISOString();
        await visits.item(visit.id, spot.id).replace(visit);
      }
      const currentOccupancy = await getOccupancy(visits, spot.id);
      return response(200, {
        success: true,
        checkedOutAt: visit.checkedOutAt,
        spot: { id: spot.id, name: spot.name, capacity: spot.capacity, currentOccupancy },
      });
    } catch (error) {
      return errorResponse(error, context);
    }
  },
});
