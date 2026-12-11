# SpotTrack SQL Reporting Database

This directory contains the relational schema used by the Azure SQL reporting projection. Cosmos DB remains the operational source of truth for the web application. The Azure Functions `syncVisits` change-feed trigger asynchronously copies Cosmos visit records into SQL and ensures there is a corresponding SQL location record for each Spot.

## Schema contents

Run [`schema.sql`](schema.sql) against the target Azure SQL database. It defines:

- `Locations` for mapped Spot IDs, display names, and maximum capacities.
- `Visits` for visit identifiers, location, visitor key, and check-in/check-out timestamps.
- A filtered unique index on `Visits.CosmosVisitID` to make change-feed upserts idempotent.
- Reporting views: `CurrentOccupancy`, `DailyTrends`, `HourlyOccupancy`, `AverageHourlyOccupancy`, and `OccupancyPercentage`.
- Two initial location records used by this project’s sample dataset.

The script creates the base tables and should be applied to a new database before the trigger processes visits. It also contains guarded column/index alterations and seed inserts for existing databases. Review the script and back up production data before applying schema changes.

## Apply the schema

1. Create/select the Azure SQL database used by the Function App (`SQL_DATABASE`).
2. Connect with a database administrator using Azure Data Studio, SQL Server Management Studio, or another approved SQL client.
3. Open and execute `schema.sql` in that database.
4. Verify that the tables, reporting views, and seeded locations exist.
5. Enable the Function App’s system-assigned managed identity, create the corresponding database principal, and grant the `syncVisits` function the permissions it needs to select and upsert records in `Locations` and `Visits`.
6. Set `SQL_SERVER` and `SQL_DATABASE` in the Function App and confirm its networking/firewall rules allow SQL access.

The GitHub Actions workflows deploy application code only; they do not run this SQL script or grant database permissions. Additional details are in the [root project guide](../README.md) and [API guide](../api/README.md).
