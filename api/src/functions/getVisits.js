const { app } = require("@azure/functions");
const { getContainers } = require("../db");
const { response, errorResponse } = require("../auth");
const { getSpot, getSpotVisits } = require("../spots");
const { getVisitDay } = require("../averagesHelpers");

app.http("getVisits", {
  methods: ["GET"],
  authLevel: "anonymous",
  handler: async (request, context) => {
    try {
      const { spots, visits } = await getContainers();
      const spot = await getSpot(spots, request.query.get("spotId"));
      const spotVisits = await getSpotVisits(visits, spot.id);
      const visitDays = spotVisits
        .map((v) => getVisitDay(v))
        .filter(Boolean)
        .map((day) => day.name);

      return response(200, { success: true, visitDays });
    } catch (error) {
      return errorResponse(error, context);
    }
  },
});