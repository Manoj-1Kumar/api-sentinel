const mongoose = require("mongoose");
const {
  checkEndpoint,
} = require("../services/monitoring/monitoringService");

const runEndpointCheck = async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid endpoint ID",
      });
    }

    const result = await checkEndpoint(req.params.id, req.user.id);

    res.status(200).json({
      success: true,
      message: "Endpoint check completed",
      result,
    });
  } catch (error) {
    if (error.message === "Endpoint not found or monitoring is disabled") {
      return res.status(404).json({
        success: false,
        message: error.message,
      });
    }

    next(error);
  }
};

module.exports = { runEndpointCheck };