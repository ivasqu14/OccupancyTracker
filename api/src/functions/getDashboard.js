const { app } = require("@azure/functions");
const { getContainers } = require("../db");
const { requireUser, response, errorResponse } = require("../auth");

app.http("getDashboard", {
  methods: ["GET"],
  authLevel: "anonymous",
  handler: async (request, context) => {
    try {
      const user = requireUser(request);
      const { visits, spots } = await getContainers();
      const [visitResult, spotResult] = await Promise.all([
        visits.items.query({
          query: "SELECT TOP 100 * FROM c WHERE c.userId = @userId ORDER BY c.checkedInAt DESC",
          parameters: [{ name: "@userId", value: user.sub }],
        }).fetchAll(),
        spots.items.query({
          query: "SELECT * FROM c WHERE c.createdByUserId = @userId",
          parameters: [{ name: "@userId", value: user.sub }],
        }).fetchAll(),
      ]);

      const visitsWithSpot = await Promise.all((visitResult.resources || []).map(async (visit) => {
        try {
          const { resource: spot } = await spots.item(visit.spotId, visit.spotId).read();
          return {
            id: visit.id,
            spotId: visit.spotId,
            spotName: spot?.name || visit.spotId,
            checkedInAt: visit.checkedInAt,
            checkedOutAt: visit.checkedOutAt || null,
          };
        } catch (error) {
          if (error.code === 404 || error.statusCode === 404) {
            return { id: visit.id, spotId: visit.spotId, spotName: visit.spotId, checkedInAt: visit.checkedInAt, checkedOutAt: visit.checkedOutAt || null };
          }
          throw error;
        }
      }));
      const ownedSpots = (spotResult.resources || []).map(({ id, name, capacity, createdAt, qrUrl, qrTargetUrl }) => ({ id, name, capacity, createdAt, qrUrl, qrTargetUrl }));
      return response(200, { success: true, visits: visitsWithSpot, spots: ownedSpots });
    } catch (error) {
      return errorResponse(error, context);
    }
  },
});
