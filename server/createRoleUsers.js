
const bcrypt = require("bcrypt");
const pool = require("./config/db");

const createUsers = async () => {
    try {
        const hashedPassword = await bcrypt.hash("Test@123", 10);

        const users = [
            {
                name: "Test Admin",
                email: "admin@slotsync.com",
                role_id: 1
            },
            {
                name: "Test HOD",
                email: "hod@slotsync.com",
                role_id: 2
            },
            {
                name: "Test Faculty",
                email: "faculty@slotsync.com",
                role_id: 3
            }
        ];

        for (const user of users) {
            await pool.query(
                `INSERT INTO users (name, email, password, role_id)
                 VALUES ($1, $2, $3, $4)
                 ON CONFLICT (email) DO UPDATE
                 SET
                    name = EXCLUDED.name,
                    password = EXCLUDED.password,
                    role_id = EXCLUDED.role_id`,
                [
                    user.name,
                    user.email,
                    hashedPassword,
                    user.role_id
                ]
            );
        }

        console.log("All test users created successfully.");

        const result = await pool.query(`
            SELECT
                users.id,
                users.name,
                users.email,
                roles.role_name
            FROM users
            JOIN roles ON users.role_id = roles.id
            ORDER BY users.id
        `);

        console.table(result.rows);

    } catch (error) {
        console.error("Error:", error.message);
    } finally {
        await pool.end();
    }
};

createUsers();