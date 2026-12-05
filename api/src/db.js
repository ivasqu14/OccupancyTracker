const { CosmosClient } = require("@azure/cosmos");

const DATABASE_ID = "spottrack";
let containersPromise;

async function connect() {
  const connectionString = process.env.CosmosDBConnection;
  if (!connectionString) throw new Error("CosmosDBConnection app setting is missing.");

  const client = new CosmosClient(connectionString);
  const { database } = await client.databases.createIfNotExists({ id: DATABASE_ID });
  const [users, spots, visits, posts] = await Promise.all([
    database.containers.createIfNotExists({ id: "users", partitionKey: { paths: ["/username"] } }),
    database.containers.createIfNotExists({ id: "spots", partitionKey: { paths: ["/id"] } }),
    database.containers.createIfNotExists({ id: "visits", partitionKey: { paths: ["/spotId"] } }),
    database.containers.createIfNotExists({ id: "posts", partitionKey: { paths: ["/spotId"] } }),
  ]);
  return {
    users: users.container,
    spots: spots.container,
    visits: visits.container,
    posts: posts.container,
  };
}

function getContainers() {
  if (!containersPromise) {
    containersPromise = connect().catch((error) => {
      containersPromise = null;
      throw error;
    });
  }
  return containersPromise;
}

module.exports = { getContainers };
