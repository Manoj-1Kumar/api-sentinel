const express = require("express");
const router = express.Router();

const {
  getIncidents,
  getIncidentById,
} = require("../controllers/incidentController");
const { protect } = require("../middleware/authMiddleware");

router.use(protect);

router.get("/", getIncidents);
router.get("/:id", getIncidentById);

module.exports = router;