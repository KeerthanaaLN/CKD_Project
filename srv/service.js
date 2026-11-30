
import cds from "@sap/cds";
import mysql from "mysql2/promise";

const pool = mysql.createPool({
    host: process.env.MYSQL_HOST || "localhost",
    port: Number(process.env.MYSQL_PORT || 3306),
    user: process.env.MYSQL_USER || "root",
    password: process.env.MYSQL_PASSWORD,
    database: process.env.MYSQL_DATABASE || "ckd_qpr",
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0
});

const TABLE = "RoleAssignment";

const FIELDS = [
    "MailAddress",
    "NewRole",
    "OldRole",
    "CreatedBy"
];

const KEYS = ["MailAddress", "NewRole"];

function getKeys(req) {
    const params = req.params?.[0] || {};

    return {
        MailAddress: req.data?.MailAddress ?? params.MailAddress,
        NewRole: req.data?.NewRole ?? params.NewRole
    };
}

function validateKeys(keys) {
    if (!keys.MailAddress || !keys.NewRole) {
        throw new Error("MailAddress and NewRole are required.");
    }
}

function getAllowedData(data) {
    const result = {};

    for (const field of FIELDS) {
        if (Object.prototype.hasOwnProperty.call(data, field)) {
            result[field] = data[field];
        }
    }

    return result;
}

export default cds.service.impl(async function () {

    // READ: Get RoleAssignment records
    this.on("READ", "RoleAssignment", async (req) => {
        try {
            const select = req.query?.SELECT;

            // Basic pagination support
            const limit = Number(select?.limit?.rows?.val ?? 1000);
            const offset = Number(select?.limit?.offset?.val ?? 0);

            if (select?.where?.length) {
                return req.reject(
                    501,
                    "Filtering is not implemented in this MySQL handler yet."
                );
            }

            const safeLimit = Math.max(0, Math.min(limit, 5000));
            const safeOffset = Math.max(0, offset);

            const [rows] = await pool.execute(
                `SELECT ${FIELDS.map(f => `\`${f}\``).join(", ")}
                 FROM \`${TABLE}\`
                 LIMIT ? OFFSET ?`,
                [safeLimit, safeOffset]
            );

            return rows;

        } catch (error) {
            console.error("RoleAssignment READ error:", error);
            return req.reject(500, error.message);
        }
    });

    // CREATE: Add a new role assignment
    this.on("CREATE", "RoleAssignment", async (req) => {
        try {
            const data = getAllowedData(req.data);

            if (!data.MailAddress || !data.NewRole) {
                return req.reject(
                    400,
                    "MailAddress and NewRole are mandatory."
                );
            }

            const columns = Object.keys(data);

            const sql = `
                INSERT INTO \`${TABLE}\`
                (${columns.map(c => `\`${c}\``).join(", ")})
                VALUES (${columns.map(() => "?").join(", ")})
            `;

            await pool.execute(sql, columns.map(c => data[c]));

            return data;

        } catch (error) {
            console.error("RoleAssignment CREATE error:", error);

            if (error.code === "ER_DUP_ENTRY") {
                return req.reject(409, "This role assignment already exists.");
            }

            return req.reject(500, error.message);
        }
    });

    // UPDATE: Update a role assignment
    this.on("UPDATE", "RoleAssignment", async (req) => {
        try {
            const keys = getKeys(req);
            validateKeys(keys);

            const data = getAllowedData(req.data);

            // Do not update primary-key fields
            delete data.MailAddress;
            delete data.NewRole;

            const columns = Object.keys(data);

            if (!columns.length) {
                return req.reject(400, "No fields provided for update.");
            }

            const setClause = columns
                .map(c => `\`${c}\` = ?`)
                .join(", ");

            const sql = `
                UPDATE \`${TABLE}\`
                SET ${setClause}
                WHERE \`MailAddress\` = ?
                  AND \`NewRole\` = ?
            `;

            const [result] = await pool.execute(sql, [
                ...columns.map(c => data[c]),
                keys.MailAddress,
                keys.NewRole
            ]);

            if (result.affectedRows === 0) {
                return req.reject(404, "Role assignment not found.");
            }

            return {
                ...keys,
                ...data
            };

        } catch (error) {
            console.error("RoleAssignment UPDATE error:", error);
            return req.reject(500, error.message);
        }
    });

    // DELETE: Remove a role assignment
    this.on("DELETE", "RoleAssignment", async (req) => {
        try {
            const keys = getKeys(req);
            validateKeys(keys);

            const [result] = await pool.execute(
                `DELETE FROM \`${TABLE}\`
                 WHERE \`MailAddress\` = ?
                   AND \`NewRole\` = ?`,
                [keys.MailAddress, keys.NewRole]
            );

            if (result.affectedRows === 0) {
                return req.reject(404, "Role assignment not found.");
            }

            return;

        } catch (error) {
            console.error("RoleAssignment DELETE error:", error);
            return req.reject(500, error.message);
        }
    });

    console.log("CKDQPRService: MySQL RoleAssignment handlers registered.");
});
