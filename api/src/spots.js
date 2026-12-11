const crypto = require("crypto");
const { HttpError } = require("./auth");

async function getSpot(spots, spotId) {
  const id = typeof spotId === "string" ? spotId.trim() : "";
  if (!id || id.length > 100) throw new HttpError(400, "A valid spotId is required.");
  let resource;
  try {
    ({ resource } = await spots.item(id, id).read());
  } catch (error) {
    if (error.code === 404 || error.statusCode === 404) {
      throw new HttpError(404, "Spot not found. Check the QR code or ask a manager to create this Spot.");
    }
    throw error;
  }
  if (!resource) throw new HttpError(404, "Spot not found. Check the QR code or ask a manager to create this Spot.");
  return resource;
}

async function getOccupancy(visits, spotId) {
  const { resources } = await visits.items.query({
    query: "SELECT VALUE COUNT(1) FROM c WHERE c.spotId = @spotId AND (IS_NULL(c.checkedOutAt) OR c.checkedOutAt > @now)",
    parameters: [{ name: "@spotId", value: spotId },
      { name: "@now", value: new Date().toISOString() },],
  }, { partitionKey: spotId }).fetchAll();
  return Number(resources[0] || 0);
}

async function findActiveVisit(visits, spotId, visitorKey) {
  const { resources } = await visits.items.query({
    query: "SELECT TOP 1 * FROM c WHERE c.spotId = @spotId AND c.visitorKey = @visitorKey AND IS_NULL(c.checkedOutAt)",
    parameters: [
      { name: "@spotId", value: spotId },
      { name: "@visitorKey", value: visitorKey },
    ],
  }, { partitionKey: spotId }).fetchAll();
  return resources[0] || null;
}

async function getSpotSummary(spots, visits, spotId) {
  const spot = await getSpot(spots, spotId);
  const currentOccupancy = await getOccupancy(visits, spot.id);
  return {
    id: spot.id,
    name: spot.name,
    capacity: spot.capacity,
    currentOccupancy,
    occupancyPercent: spot.capacity > 0 ? Math.round(currentOccupancy / spot.capacity * 100) : 0,
  };
}

async function getSpotVisits(visits, spotId) {
  const id = typeof spotId === "string" ? spotId.trim() : "";
  if (!id || id.length > 100) throw new HttpError(400, "A valid spotId is required.");
  const { resources } = await visits.items
    .query({
      query: `SELECT c.id, c.spotId, c.checkedInAt, c.checkedOutAt
              FROM c
              WHERE c.spotId = @spotId
                AND IS_DEFINED(c.checkedOutAt)
                AND NOT IS_NULL(c.checkedOutAt)
              ORDER BY c.checkedInAt DESC`,
      parameters: [{ name: "@spotId", value: id }],
    })
    .fetchAll();
  return resources;
}

async function getSpotVisitsInRange(visits, spotId, from, to) {
  const id = typeof spotId === "string" ? spotId.trim() : "";
  if (!id || id.length > 100) throw new HttpError(400, "A valid spotId is required.");
  const { resources } = await visits.items
    .query({
      query: `SELECT c.id, c.spotId, c.checkedInAt, c.checkedOutAt
              FROM c
              WHERE c.spotId = @spotId
                AND IS_DEFINED(c.checkedOutAt)
                AND NOT IS_NULL(c.checkedOutAt)
                AND c.checkedInAt < @to
                AND c.checkedOutAt > @from
              ORDER BY c.checkedInAt DESC`,
      parameters: [
        { name: "@spotId", value: id },
        { name: "@from", value: new Date(from).toISOString() },
        { name: "@to", value: new Date(to).toISOString() },
      ],
    })
    .fetchAll();
  return resources;
}

async function createGuestVisit(visits, spotId, guestId, durationMs) {
  const now = Date.now();
  const visit = {
    id: `visit_${crypto.randomUUID()}`,
    spotId,
    visitorKey: "guest:" + guestId,
    userId: null,
    username: null,
    guestId,
    checkedInAt: new Date(now).toISOString(),
    checkedOutAt: new Date(now + durationMs).toISOString(), // check out is 1 hour after check in
    source: "photo",
  };
  await visits.items.create(visit);
  return visit;
}

async function raiseOccupancyTo(visits, spotId, targetCount, durationMs) {
  const before = await getOccupancy(visits, spotId);
  const toAdd = Math.max(0, targetCount - before);
  await Promise.all(
    Array.from({ length: toAdd }, () =>
      createGuestVisit(visits, spotId, crypto.randomUUID(), durationMs)
    )
  );
  return { before, added: toAdd, after: before + toAdd };
}

module.exports = { getSpot, getOccupancy, findActiveVisit, getSpotSummary, getSpotVisits, getSpotVisitsInRange, createGuestVisit, raiseOccupancyTo,};
