const express = require("express");

const { protect } = require("../middleware/authMiddleware");

const {
  runEndpointCheck,
} = require("../controllers/monitoringController");

const router = express.Router();

router.use(protect);

router.post("/:id/check", runEndpointCheck);

module.exports = router;