const { app } = require("@azure/functions");
const { getContainers } = require("../db");
const { response, errorResponse } = require("../auth");
const { getSpot } = require("../spots");

app.http("getPosts", {
  methods: ["GET"],
  authLevel: "anonymous",
  handler: async (request, context) => {
    try {
      const spotId = request.query.get("spotId");
      const { spots, posts } = await getContainers();
      const spot = await getSpot(spots, spotId);
      const result = await posts.items.query({
        query: "SELECT c.id, c.spotId, c.author, c.displayName, c.text, c.imageUrl, c.createdAt FROM c WHERE c.spotId = @spotId ORDER BY c.createdAt DESC",
        parameters: [{ name: "@spotId", value: spot.id }],
      }, { partitionKey: spot.id }).fetchAll();
      return response(200, { success: true, posts: result.resources });
    } catch (error) {
      return errorResponse(error, context);
    }
  },
});
