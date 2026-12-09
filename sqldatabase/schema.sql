CREATE TABLE Locations (
    LocationID INT IDENTITY(1,1) PRIMARY KEY,
    LocationName VARCHAR(100) NOT NULL,
    Description VARCHAR(255),
    MaxCapacity INT NOT NULL
);
CREATE TABLE Visits (
    VisitID INT IDENTITY(1,1) PRIMARY KEY,
    LocationID INT NOT NULL,
    CheckInTime DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
    CheckOutTime DATETIME2 NULL,

    FOREIGN KEY (LocationID) REFERENCES Locations(LocationID)
);


GO

CREATE OR ALTER VIEW CurrentOccupancy AS
SELECT
    l.LocationID,
    l.LocationName,
    l.MaxCapacity,
    COUNT(v.VisitID) AS OccupancyCount
FROM Locations l
LEFT JOIN Visits v
    ON l.LocationID = v.LocationID
    AND v.CheckOutTime IS NULL
GROUP BY l.LocationID, l.LocationName, l.MaxCapacity;

GO

/*Daily Trends*/
GO

CREATE OR ALTER VIEW DailyTrends AS
SELECT
    LocationID,
    CAST(CheckInTime AS DATE) AS VisitDate,
    COUNT(*) AS TotalVisits
FROM Visits
GROUP BY
    LocationID,
    CAST(CheckInTime AS DATE);

GO

/*Hourly Occupancy*/
GO

CREATE OR ALTER VIEW HourlyOccupancy AS
SELECT
    v.LocationID,
    DATEADD(
        HOUR,
        s.value,
        DATEADD(HOUR, DATEDIFF(HOUR, 0, v.CheckInTime), 0)
    ) AS HourStart,
    COUNT(*) AS OccupancyDuringHour
FROM Visits v
CROSS APPLY GENERATE_SERIES(
    0,
    DATEDIFF(
        HOUR,
        DATEADD(HOUR, DATEDIFF(HOUR, 0, v.CheckInTime), 0),
        COALESCE(v.CheckOutTime, SYSUTCDATETIME())
    )
) s
WHERE DATEADD(
        HOUR,
        s.value,
        DATEADD(HOUR, DATEDIFF(HOUR, 0, v.CheckInTime), 0)
    ) < COALESCE(v.CheckOutTime, SYSUTCDATETIME())
GROUP BY
    v.LocationID,
    DATEADD(
        HOUR,
        s.value,
        DATEADD(HOUR, DATEDIFF(HOUR, 0, v.CheckInTime), 0)
    );

GO

/*Average Hourly Occupancy*/
GO

CREATE OR ALTER VIEW AverageHourlyOccupancy AS
WITH HourSlots AS (
    SELECT
        l.LocationID,
        h.value AS VisitHour,
        DATEADD(
            HOUR, h.value,
            DATEADD(
                DAY, -d.value,
                CAST(CAST(SYSUTCDATETIME() AS DATE) AS DATETIME2)
            )
        ) AS HourStart
    FROM Locations l
    CROSS JOIN GENERATE_SERIES(0, 6) d
    CROSS JOIN GENERATE_SERIES(0, 23) h
)
SELECT
    s.LocationID,
    s.VisitHour,
    CAST(
        SUM(
            CASE
                WHEN v.VisitID IS NULL THEN 0.0
                ELSE DATEDIFF(
                    SECOND,
                    CASE
                        WHEN v.CheckInTime > s.HourStart
                        THEN v.CheckInTime
                        ELSE s.HourStart
                    END,
                    CASE
                        WHEN COALESCE(v.CheckOutTime, SYSUTCDATETIME())
                             < DATEADD(HOUR, 1, s.HourStart)
                        THEN COALESCE(v.CheckOutTime, SYSUTCDATETIME())
                        ELSE DATEADD(HOUR, 1, s.HourStart)
                    END
                ) / 3600.0
            END
        ) / 7.0 AS DECIMAL(10,2)
    ) AS AverageOccupancy
FROM HourSlots s
LEFT JOIN Visits v
    ON v.LocationID = s.LocationID
    AND v.CheckInTime < DATEADD(HOUR, 1, s.HourStart)
    AND COALESCE(v.CheckOutTime, SYSUTCDATETIME()) > s.HourStart
GROUP BY s.LocationID, s.VisitHour;

GO

/*Occupancy Percentage*/
GO

CREATE OR ALTER VIEW OccupancyPercentage AS
SELECT
    LocationID,
    LocationName,
    MaxCapacity,
    OccupancyCount,
    CAST(
        OccupancyCount * 100.0 / NULLIF(MaxCapacity, 0)
        AS DECIMAL(6,2)
    ) AS OccupancyPercent
FROM CurrentOccupancy;

GO

IF COL_LENGTH('dbo.Locations', 'CosmosSpotID') IS NULL
    ALTER TABLE Locations
    ADD CosmosSpotID VARCHAR(100) NULL;

IF COL_LENGTH('dbo.Visits', 'CosmosVisitID') IS NULL
    ALTER TABLE Visits
    ADD CosmosVisitID VARCHAR(100) NULL;

IF COL_LENGTH('dbo.Visits', 'VisitorKey') IS NULL
    ALTER TABLE Visits
    ADD VisitorKey VARCHAR(200) NULL;

IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE name = 'UX_Visits_CosmosVisitID'
    AND object_id = OBJECT_ID('dbo.Visits')
)
BEGIN
    CREATE UNIQUE INDEX UX_Visits_CosmosVisitID
    ON Visits (CosmosVisitID)
    WHERE CosmosVisitID IS NOT NULL;
END;


INSERT INTO Locations
(LocationName, Description, MaxCapacity, CosmosSpotID)
SELECT 'McKeldin Library', NULL, 200, 'mckeldin-library-f6e4a6ca0b'
WHERE NOT EXISTS (
    SELECT 1 FROM Locations
    WHERE CosmosSpotID = 'mckeldin-library-f6e4a6ca0b'
);

INSERT INTO Locations
(LocationName, Description, MaxCapacity, CosmosSpotID)
SELECT 'TERPS ESPORTS CENTER', NULL, 30, 'terps-esports-center-936cbeb351'
WHERE NOT EXISTS (
    SELECT 1 FROM Locations
    WHERE CosmosSpotID = 'terps-esports-center-936cbeb351'
);


