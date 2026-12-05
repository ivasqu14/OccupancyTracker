const { app } = require("@azure/functions");
const { getContainers } = require("../db");
const { HttpError, requireUser, response, errorResponse } = require("../auth");
const { readJson } = require("../http");
const { deleteSpotQr } = require("../storage");

app.http("deleteSpot", {
  methods: ["POST"],
  authLevel: "anonymous",
  handler: async (request, context) => {
    try {
      const user = requireUser(request);
      const body = await readJson(request);
      const spotId = typeof body.spotId === "string" ? body.spotId.trim() : "";
      if (!spotId) throw new HttpError(400, "spotId is required.");
      const { spots } = await getContainers();
      let spot;
      try {
        ({ resource: spot } = await spots.item(spotId, spotId).read());
      } catch (error) {
        if (error.code === 404 || error.statusCode === 404) throw new HttpError(404, "Spot not found.");
        throw error;
      }
      if (!spot || spot.createdByUserId !== user.sub) throw new HttpError(403, "Only the Spot creator can delete it.");

      // Remove the QR asset first so a failed Blob operation leaves the Spot intact.
      await deleteSpotQr(spotId);
      await spots.item(spotId, spotId).delete();
      return response(200, { success: true, deletedSpotId: spotId });
    } catch (error) {
      return errorResponse(error, context);
    }
  },
});
