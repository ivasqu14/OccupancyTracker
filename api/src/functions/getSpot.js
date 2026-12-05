const { app } = require("@azure/functions");
const { getContainers } = require("../db");
const { response, errorResponse } = require("../auth");
const { getSpotSummary } = require("../spots");

app.http("getSpot", {
  methods: ["GET"],
  authLevel: "anonymous",
  handler: async (request, context) => {
    try {
      const spotId = request.query.get("spotId");
      const { spots, visits } = await getContainers();
      const spot = await getSpotSummary(spots, visits, spotId);
      return response(200, { success: true, spot });
    } catch (error) {
      return errorResponse(error, context);
    }
  },
});
