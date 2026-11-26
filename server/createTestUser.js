const bcrypt = require("bcrypt");
const pool = require("./config/db");

const createTestUser = async () => {
    try {
        const hashedPassword = await bcrypt.hash("Test@123", 10);

        const result = await pool.query(
            `INSERT INTO users (name, email, password, role_id)
             VALUES ($1, $2, $3, $4)
             RETURNING id, name, email, role_id`,
            [
                "Test HOD",
                "hod@slotsync.com",
                hashedPassword,
                2
            ]
        );

        console.log("Test user created:");
        console.log(result.rows[0]);

    } catch (error) {
        console.error("Error creating test user:", error.message);
    } finally {
        await pool.end();
    }
};

createTestUser();