const express = require("express");
const { list } = require("../controllers/citiesController");
const { authenticate } = require("../middleware/auth");

const router = express.Router();
router.get("/", authenticate, list);
module.exports = router;
