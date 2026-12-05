const crypto = require("crypto");
const { app } = require("@azure/functions");
const { getContainers } = require("../db");
const { requireUser, HttpError, response, errorResponse } = require("../auth");
const { readJson } = require("../http");
const { getSpot } = require("../spots");
const { isOurImageUrl } = require("../storage");

app.http("createPost", {
  methods: ["POST"],
  authLevel: "anonymous",
  handler: async (request, context) => {
    try {
      const user = requireUser(request);
      const body = await readJson(request);
      const spotId = typeof body.spotId === "string" ? body.spotId.trim() : "";
      const text = typeof body.text === "string" ? body.text.trim() : "";
      const imageUrl = typeof body.imageUrl === "string" && body.imageUrl ? body.imageUrl : null;
      if (!text && !imageUrl) throw new HttpError(400, "Write a message or attach a photo.");
      if (text.length > 2000) throw new HttpError(400, "Messages are limited to 2,000 characters.");
      const { spots, posts } = await getContainers();
      const spot = await getSpot(spots, spotId);
      if (imageUrl && !(await isOurImageUrl(imageUrl))) {
        throw new HttpError(400, "Photo URL must come from this app's image upload function.");
      }
      const post = {
        id: `post_${crypto.randomUUID()}`,
        spotId: spot.id,
        author: user.username,
        displayName: user.displayName || user.username,
        text,
        imageUrl,
        createdAt: new Date().toISOString(),
      };
      await posts.items.create(post);
      return response(201, { success: true, post });
    } catch (error) {
      return errorResponse(error, context);
    }
  },
});
