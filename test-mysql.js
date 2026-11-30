
import mysql from "mysql2/promise";

const connection = await mysql.createConnection({
    host: "localhost",
    port: 3306,
    user: "root",
    password: "root",
    database: "ckd_qpr",
    allowPublicKeyRetrieval: true
});

console.log("MySQL connected successfully!");

const [rows] = await connection.execute(
    "SELECT * FROM RoleAssignment"
);

console.log("Role Assignments:", rows);

await connection.end();
