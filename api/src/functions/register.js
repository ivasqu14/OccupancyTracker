const { app } = require("@azure/functions");
const { getContainers } = require("../db");
const { hashPassword, response, errorResponse, HttpError } = require("../auth");
const { readJson, cleanUsername } = require("../http");

app.http("register", {
  methods: ["POST"],
  authLevel: "anonymous",
  handler: async (request, context) => {
    try {
      const body = await readJson(request);
      const username = cleanUsername(body.username);
      const password = typeof body.password === "string" ? body.password : "";
      const displayName = typeof body.displayName === "string" ? body.displayName.trim().slice(0, 80) : username;
      if (password.length < 8 || password.length > 128) {
        throw new HttpError(400, "Password must be between 8 and 128 characters.");
      }
      const { users } = await getContainers();
      const user = {
        id: `user_${username}`,
        username,
        displayName: displayName || username,
        passwordHash: await hashPassword(password),
        createdAt: new Date().toISOString(),
      };
      await users.items.create(user);
      return response(201, {
        success: true,
        user: { id: user.id, username: user.username, displayName: user.displayName },
      });
    } catch (error) {
      if (error.code === 409 || error.statusCode === 409) {
        return response(409, { success: false, error: "That username is already in use." });
      }
      return errorResponse(error, context);
    }
  },
});
