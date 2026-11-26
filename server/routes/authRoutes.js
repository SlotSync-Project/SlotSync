const express = require("express");
const { login } = require("../controllers/authController");
const {
    authMiddleware,
    requireRole
} = require("../middleware/authMiddleware");

const router = express.Router();

router.post("/login", login);

router.get(
    "/hod-test",
    authMiddleware,
    requireRole("HOD"),
    (req, res) => {
        res.json({
            message: "HOD access granted",
            user: req.user
        });
    }
);

module.exports = router;