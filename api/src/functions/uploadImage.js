const { app } = require("@azure/functions");
const { requireUser, HttpError, response, errorResponse } = require("../auth");
const { readJson } = require("../http");
const { uploadImage } = require("../storage");

const MAX_BYTES = 2 * 1024 * 1024;
const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/gif", "image/webp"]);

app.http("uploadImage", {
  methods: ["POST"],
  authLevel: "anonymous",
  handler: async (request, context) => {
    try {
      const user = requireUser(request);
      const body = await readJson(request);
      if (body.username && body.username.trim().toLowerCase() !== user.username) {
        throw new HttpError(403, "You cannot upload an image for another account.");
      }
      const { contentType, data } = body;
      if (!ALLOWED_TYPES.has(contentType) || typeof data !== "string" || !data) {
        throw new HttpError(400, "Choose a JPEG, PNG, GIF or WebP image.");
      }
      const bytes = Buffer.from(data, "base64");
      if (!bytes.length) throw new HttpError(400, "The image is empty.");
      if (bytes.length > MAX_BYTES) throw new HttpError(413, "Image must be 2 MB or smaller.");
      const result = await uploadImage(contentType, bytes);
      return response(201, { success: true, ...result });
    } catch (error) {
      return errorResponse(error, context);
    }
  },
});
