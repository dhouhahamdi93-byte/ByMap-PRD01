const express = require("express");
const { list } = require("../controllers/auditLogsController");
const { authenticate, authorize } = require("../middleware/auth");

const router = express.Router();
router.get("/", authenticate, authorize("ADMIN"), list);
module.exports = router;
