import sql from "mssql";
import dotenv from "dotenv/config";

//configuration for sql server
const config = {
    server: process.env.DB_SERVER,
    database: process.env.DB_NAME, 
    user: process.env.DB_USER, 
    password: process.env.DB_PASSWORD, 
    options: {
        trustServerCertificate: true
        // encrypt: false,
        // enableArithAbort: true
    },
    port: parseInt(process.env.DB_PORT)
}

// create connection pool and export as promsie
const poolPromise= new sql.ConnectionPool(config)
.connect()
.then(pool=> {
    console.log('Connected to database');
    return pool;
})
.catch(err=> {
    console.error('Error in connecting to database, error ', err);
    throw err;
})

export { 
    sql, 
    poolPromise
}

