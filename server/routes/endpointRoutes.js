const express = require("express");

const router = express.Router();

const { protect } = require("../middleware/authMiddleware");

const {
  getEndpointHistory,
} = require("../controllers/historyController");

const {
  createEndpoint,
  getEndpoints,
  getEndpointById,
  updateEndpoint,
  deleteEndpoint,
} = require("../controllers/endpointController");

// All endpoint routes require authentication
router.use(protect);
router.get("/:id/history", getEndpointHistory);

router.route("/")
  .get(getEndpoints)
  .post(createEndpoint);

router.route("/:id")
  .get(getEndpointById)
  .patch(updateEndpoint)
  .delete(deleteEndpoint);

module.exports = router;