const express = require("express");
const reports = require("../controllers/reportsController");
const moderation = require("../controllers/moderationController");
const { authenticate, authorize } = require("../middleware/auth");

const router = express.Router();
router.use(authenticate, authorize("ADMIN", "MODERATOR"));
router.get("/", reports.list);
router.get("/:id", reports.details);
router.post("/:id/decision", moderation.decide);
module.exports = router;
