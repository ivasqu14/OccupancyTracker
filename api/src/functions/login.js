const { app } = require("@azure/functions");
const { getContainers } = require("../db");
const { checkPassword, createToken, response, errorResponse, HttpError } = require("../auth");
const { readJson, cleanUsername } = require("../http");

app.http("login", {
  methods: ["POST"],
  authLevel: "anonymous",
  handler: async (request, context) => {
    try {
      const body = await readJson(request);
      const username = cleanUsername(body.username);
      const password = typeof body.password === "string" ? body.password : "";
      if (!password) throw new HttpError(400, "Password is required.");
      const { users } = await getContainers();
      let user;
      try {
        ({ resource: user } = await users.item(`user_${username}`, username).read());
      } catch (error) {
        if (error.code === 404 || error.statusCode === 404) user = null;
        else throw error;
      }
      if (!user || !(await checkPassword(password, user.passwordHash))) {
        throw new HttpError(401, "Invalid username or password.");
      }
      const safeUser = { id: user.id, username: user.username, displayName: user.displayName };
      return response(200, { success: true, user: safeUser, token: createToken(safeUser) });
    } catch (error) {
      return errorResponse(error, context);
    }
  },
});
