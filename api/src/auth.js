const crypto = require("crypto");
const { promisify } = require("util");

const scrypt = promisify(crypto.scrypt);
const TOKEN_TTL_SECONDS = 60 * 60 * 12;

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function jwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret || Buffer.byteLength(secret) < 32) {
    throw new Error("JWT_SECRET must be configured with at least 32 characters.");
  }
  return secret;
}

async function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = await scrypt(password, salt, 64);
  return `${salt}:${hash.toString("hex")}`;
}

async function checkPassword(password, stored) {
  const [salt, expectedHex] = (stored || "").split(":");
  if (!salt || !expectedHex) return false;
  const expected = Buffer.from(expectedHex, "hex");
  if (expected.length !== 64) return false;
  const attempt = await scrypt(password, salt, expected.length);
  return attempt.length === expected.length && crypto.timingSafeEqual(attempt, expected);
}

function createToken(user) {
  const now = Math.floor(Date.now() / 1000);
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const payload = Buffer.from(JSON.stringify({
    sub: user.id,
    username: user.username,
    displayName: user.displayName,
    iat: now,
    exp: now + TOKEN_TTL_SECONDS,
  })).toString("base64url");
  const signingInput = `${header}.${payload}`;
  const signature = crypto.createHmac("sha256", jwtSecret()).update(signingInput).digest("base64url");
  return `${signingInput}.${signature}`;
}

function requireUser(request) {
  const header = request.headers.get("authorization") || "";
  const token = header.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) throw new HttpError(401, "Sign in to continue.");

  const parts = token.split(".");
  if (parts.length !== 3) throw new HttpError(401, "Your session is invalid. Sign in again.");
  const signingInput = `${parts[0]}.${parts[1]}`;
  const expected = crypto.createHmac("sha256", jwtSecret()).update(signingInput).digest();
  let supplied;
  try {
    supplied = Buffer.from(parts[2], "base64url");
  } catch {
    throw new HttpError(401, "Your session is invalid. Sign in again.");
  }
  if (expected.length !== supplied.length || !crypto.timingSafeEqual(expected, supplied)) {
    throw new HttpError(401, "Your session is invalid. Sign in again.");
  }

  let claims;
  try {
    claims = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
  } catch {
    throw new HttpError(401, "Your session is invalid. Sign in again.");
  }
  if (!claims.sub || !claims.username || !claims.exp || claims.exp <= Math.floor(Date.now() / 1000)) {
    throw new HttpError(401, "Your session has expired. Sign in again.");
  }
  return claims;
}

function response(status, jsonBody) {
  return { status, jsonBody };
}

function errorResponse(error, context) {
  if (error instanceof HttpError) return response(error.status, { success: false, error: error.message });
  context?.error?.("SpotTrack API error:", error.message);
  return response(500, { success: false, error: "The server could not complete this request." });
}

function requireJsonObject(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new HttpError(400, "Request body must be a JSON object.");
  }
  return value;
}

module.exports = {
  HttpError,
  hashPassword,
  checkPassword,
  createToken,
  requireUser,
  response,
  errorResponse,
  requireJsonObject,
};
