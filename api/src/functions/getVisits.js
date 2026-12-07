const { app } = require("@azure/functions");
const { getContainers } = require("../db");
const { response, errorResponse } = require("../auth");
const { getSpot, getSpotVisits } = require("../spots");

app.http("getVisits", {
  methods: ["GET"],
  authLevel: "anonymous",
  handler: async (request, context) => {
    try {
      const { spots, visits } = await getContainers();
      const spot = await getSpot(spots, request.query.get("spotId"));
      const spotVisits = await getSpotVisits(visits, spot.id);
      return response(200, {
        success: true,
        spotId: spot.id,
        visitCount: spotVisits.length,
        visits: spotVisits,
      });
    } catch (error) {
      return errorResponse(error, context);
    }
  },
});