const express = require("express");
const { suspendUser } = require("../controllers/moderationController");
const { authenticate, authorize } = require("../middleware/auth");

const router = express.Router();
router.post("/:id/suspend", authenticate, authorize("ADMIN"), suspendUser);
module.exports = router;
