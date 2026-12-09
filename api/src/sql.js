const sql = require("mssql");

let pool;

async function getSqlPool() {
    if (!process.env.SQL_SERVER || !process.env.SQL_DATABASE) {
        throw new Error("SQL server or database is not configured");
    }

    const config = {
        server: process.env.SQL_SERVER,
        database: process.env.SQL_DATABASE,
        port: 1433,
        authentication: {
            type: "azure-active-directory-msi-app-service"
        },
        options: {
            encrypt: true
        }
    };

    if (!pool) {
        pool = sql.connect(config).catch(error => {
            pool = null;
            throw error;
        });
    }

    return pool;
}

module.exports = { sql, getSqlPool };