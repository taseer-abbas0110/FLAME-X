
require('dotenv').config();

const mysql = require('mysql2/promise');

const db = mysql.createPool({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    port: Number(process.env.DB_PORT) || 3306,

    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,

    // Allow RSA public-key retrieval on trusted Railway
    // private networking, which is encrypted by WireGuard.
    allowPublicKeyRetrieval:
        process.env.NODE_ENV !== 'production' ||
        process.env.DB_ALLOW_PUBLIC_KEY_RETRIEVAL === 'true'
});

module.exports = db;
