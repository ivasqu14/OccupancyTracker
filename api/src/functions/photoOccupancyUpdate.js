const { app } = require("@azure/functions");
const { getContainers } = require("../db");
const { HttpError, response, errorResponse } = require("../auth");
const { readJson } = require("../http");
const { getSpot, getSpotSummary, raiseOccupancyTo } = require("../spots");

const GUEST_VISIT_MS = 60 * 60 * 1000;
const max_update = 200;

app.http("photoOccupancyUpdate", {
  methods: ["POST"],
  authLevel: "anonymous",
  handler: async (request, context) => {
    try {
      const body = await readJson(request);
      const count = body.count;
      if (!Number.isInteger(count) || count < 0 || count>max_update) {
        throw new HttpError(400, `count must be a whole number between 0 and ${max_update}.`);
      }

      const { spots, visits } = await getContainers();
      const spot = await getSpot(spots, body.spotId);

      const result = await raiseOccupancyTo(visits, spot.id, count, GUEST_VISIT_MS);
      const summary = await getSpotSummary(spots, visits, spot.id);

      return response(200, {
        success: true,
        added: result.added,
        previousOccupancy: result.before,
        spot: summary,
      });
    } catch (error) {
      return errorResponse(error, context);
    }
  },
});