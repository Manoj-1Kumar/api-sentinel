const mongoose = require("mongoose");
const Endpoint = require("../models/Endpoint");
const Incident = require("../models/Incident");

// GET /api/incidents
const getIncidents = async (req, res, next) => {
  try {
    const { status, endpointId } = req.query;

    if (status && !["OPEN", "RESOLVED"].includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Invalid incident status",
      });
    }

    if (endpointId && !mongoose.Types.ObjectId.isValid(endpointId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid endpoint ID",
      });
    }

    // Get only endpoints owned by the logged-in user
    const endpoints = await Endpoint.find({
      userId: req.user.id,
    }).select("_id");

    const endpointIds = endpoints.map((endpoint) => endpoint._id);

    const filter = {
      endpointId: { $in: endpointIds },
    };

    if (status) {
      filter.status = status;
    }

    if (endpointId) {
      const ownsEndpoint = endpointIds.some(
        (id) => id.toString() === endpointId
      );

      if (!ownsEndpoint) {
        return res.status(404).json({
          success: false,
          message: "Endpoint not found",
        });
      }

      filter.endpointId = endpointId;
    }

    const incidents = await Incident.find(filter)
      .populate("endpointId", "name url method health")
      .sort({ startedAt: -1 });

    res.status(200).json({
      success: true,
      count: incidents.length,
      incidents,
    });
  } catch (error) {
    next(error);
  }
};

// GET /api/incidents/:id
const getIncidentById = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid incident ID",
      });
    }

    const incident = await Incident.findById(id).populate(
      "endpointId",
      "name url method health userId"
    );

    if (
      !incident ||
      !incident.endpointId ||
      incident.endpointId.userId.toString() !== req.user.id
    ) {
      return res.status(404).json({
        success: false,
        message: "Incident not found",
      });
    }

    res.status(200).json({
      success: true,
      incident,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = { getIncidents, getIncidentById };