const { app } = require("@azure/functions");
const { getContainers } = require("../db");
const { HttpError, response, errorResponse } = require("../auth");
const { getSpot, getSpotVisitsInRange } = require("../spots");
const { averageOccupancyByHour } = require("../averagesHelpers");

const WINDOW_DAYS = 90;

app.http("getVisits", {
  methods: ["GET"],
  authLevel: "anonymous",
  handler: async (request, context) => {
    try {
      const timeZone = (request.query.get("timeZone") || "America/New_York").trim();
      try {
        new Intl.DateTimeFormat("en-US", { timeZone });
      } catch {
        throw new HttpError(400, "timeZone must be a valid IANA zone, e.g. America/New_York.");
      }

      const openHour = request.query.has("openHour") ? Number(request.query.get("openHour")) : 0;
      const closeHour = request.query.has("closeHour") ? Number(request.query.get("closeHour")) : 24;
      if (
        !Number.isInteger(openHour) || !Number.isInteger(closeHour) ||
        openHour < 0 || closeHour > 24 || openHour >= closeHour
      ) {
        throw new HttpError(400, "openHour and closeHour must be whole hours with 0 <= openHour < closeHour <= 24.");
      }

      const { spots, visits } = await getContainers();
      const spot = await getSpot(spots, request.query.get("spotId"));

      const to = new Date();
      const from = new Date(to.getTime() - WINDOW_DAYS * 24 * 3600000);
      const savedVisits = await getSpotVisitsInRange(visits, spot.id, from, to);
      // Treat a visit that is still active as ongoing through the end of this analytics window.
      const spotVisits = savedVisits.map((visit) => ({
        ...visit,
        checkedOutAt: visit.checkedOutAt || to.toISOString(),
      }));

      const occupancy = averageOccupancyByHour(spotVisits, {
        timeZone, from, to, openHour, closeHour,
      });

      return response(200, { success: true, timeZone, openHour, closeHour, windowDays: WINDOW_DAYS, occupancy });
    } catch (error) {
      return errorResponse(error, context);
    }
  },
});
