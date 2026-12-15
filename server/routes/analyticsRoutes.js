const express = require("express");
const router = express.Router();

const {
  getOverview,
  getEndpointAnalytics,
} = require("../controllers/analyticsController");

const { protect } = require("../middleware/authMiddleware");

router.use(protect);

router.get("/overview", getOverview);
router.get("/:id", getEndpointAnalytics);

module.exports = router;