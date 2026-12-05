const { HttpError, requireJsonObject } = require("./auth");

async function readJson(request) {
  try {
    return requireJsonObject(await request.json());
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw new HttpError(400, "Request body must be a JSON object.");
  }
}

function cleanUsername(value) {
  if (typeof value !== "string") throw new HttpError(400, "Username is required.");
  const username = value.trim().toLowerCase();
  if (!/^[a-z0-9._-]{3,30}$/.test(username)) {
    throw new HttpError(400, "Username must be 3–30 characters using letters, numbers, dots, underscores or hyphens.");
  }
  return username;
}

module.exports = { readJson, cleanUsername };
