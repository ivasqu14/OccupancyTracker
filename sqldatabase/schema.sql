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

CREATE VIEW CurrentOccupancy AS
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

<<<<<<< HEAD
SELECT * FROM CurrentOccupancy;

SELECT * FROM Locations;
SELECT * FROM Visits;
=======

GO

CREATE VIEW DailyTrends AS
SELECT
    LocationID,
    CAST(CheckInTime AS DATE) AS VisitDate,
    COUNT(*) AS TotalVisits
FROM Visits
GROUP BY
    LocationID,
    CAST(CheckInTime AS DATE);

GO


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

>>>>>>> 8560e7e (Add occupancy tracking and analytics)
