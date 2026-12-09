const { app } = require("@azure/functions");
const { sql, getSqlPool } = require("../sql");

app.cosmosDB("syncVisits", {
    connection: "CosmosDBConnection",
    databaseName: "spottrack",
    containerName: "visits",
    leaseContainerName: "sql-sync-leases",
    createLeaseContainerIfNotExists: true,
    startFromBeginning: true,

    handler: async (documents, context) => {
        const pool = await getSqlPool();

        for (const visit of documents) {
            if (!visit.id || !visit.spotId || !visit.checkedInAt) {
                throw new Error("Visit is missing required fields");
            }

            const location = await pool.request()
                .input("SpotId", sql.VarChar(100), visit.spotId)
                .query(`
                    SELECT LocationID
                    FROM Locations
                    WHERE CosmosSpotID = @SpotId
                `);

            if (location.recordset.length !== 1) {
                throw new Error("Spot not mapped in SQL: " + visit.spotId);
            }

            const locationId = location.recordset[0].LocationID;
            const checkIn = new Date(visit.checkedInAt);
            const checkOut = visit.checkedOutAt
                ? new Date(visit.checkedOutAt)
                : null;

            if (isNaN(checkIn.getTime()) ||
                (checkOut && isNaN(checkOut.getTime()))) {
                throw new Error("Invalid visit timestamp: " + visit.id);
            }

            await pool.request()
                .input("CosmosVisitID", sql.VarChar(100), visit.id)
                .input("LocationID", sql.Int, locationId)
                .input("VisitorKey", sql.VarChar(200), visit.visitorKey || null)
                .input("CheckInTime", sql.DateTime2, checkIn)
                .input("CheckOutTime", sql.DateTime2, checkOut)
                .query(`
                    UPDATE Visits
                    SET LocationID = @LocationID,
                        VisitorKey = @VisitorKey,
                        CheckInTime = @CheckInTime,
                        CheckOutTime = @CheckOutTime
                    WHERE CosmosVisitID = @CosmosVisitID;

                    IF @@ROWCOUNT = 0
                    BEGIN
                        INSERT INTO Visits
                        (CosmosVisitID, LocationID, VisitorKey,
                         CheckInTime, CheckOutTime)
                        VALUES
                        (@CosmosVisitID, @LocationID, @VisitorKey,
                         @CheckInTime, @CheckOutTime);
                    END
                `);
        }

        context.log("Synchronized " + documents.length + " visits");
    }
});