const express = require("express");
const { summary } = require("../controllers/statisticsController");
const { authenticate, authorize } = require("../middleware/auth");

const router = express.Router();
router.get("/", authenticate, authorize("ADMIN"), summary);
module.exports = router;
