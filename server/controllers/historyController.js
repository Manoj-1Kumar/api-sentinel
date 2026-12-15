const mongoose = require("mongoose");
const Endpoint = require("../models/Endpoint");
const CheckResult = require("../models/CheckResult");

// GET /api/endpoints/:id/history
const getEndpointHistory = async (req, res, next) => {
  try {
    const { id } = req.params;

    // Validate endpoint ID
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid endpoint ID",
      });
    }

    // Verify endpoint ownership
    const endpoint = await Endpoint.findOne({
      _id: id,
      userId: req.user.id,
    });

    if (!endpoint) {
      return res.status(404).json({
        success: false,
        message: "Endpoint not found",
      });
    }

    // Pagination
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(
      100,
      Math.max(1, parseInt(req.query.limit, 10) || 20)
    );

    const skip = (page - 1) * limit;

    // Retrieve monitoring history
    const [history, total] = await Promise.all([
      CheckResult.find({ endpointId: id })
        .sort({ checkedAt: -1 })
        .skip(skip)
        .limit(limit),

      CheckResult.countDocuments({ endpointId: id }),
    ]);

    res.status(200).json({
      success: true,
      endpoint: {
        id: endpoint._id,
        name: endpoint.name,
        url: endpoint.url,
        health: endpoint.health,
      },
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
      history,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = { getEndpointHistory };