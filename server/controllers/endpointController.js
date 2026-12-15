const mongoose = require("mongoose");
const Endpoint = require("../models/Endpoint");
const CheckResult = require("../models/CheckResult");
const Incident = require("../models/Incident");

const { validatePublicUrl } = require("../services/safeUrlService");

const {
  createEndpointSchema,
  updateEndpointSchema,
} = require("../validators/endpointValidator");

// CREATE ENDPOINT
const createEndpoint = async (req, res, next) => {
  try {
    const validation = createEndpointSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Validation failed",
        errors: validation.error.issues.map((issue) => ({
          field: issue.path.join("."),
          message: issue.message,
        })),
      });
    }

    try {
      await validatePublicUrl(validation.data.url);
    } catch (error) {
      return res.status(400).json({
        success: false,
        message: error.message,
      });
    }

    const endpoint = await Endpoint.create({
      ...validation.data,
      userId: req.user.id,
    });

    res.status(201).json({
      success: true,
      message: "Endpoint registered successfully",
      endpoint,
    });
  } catch (error) {
    next(error);
  }
};

// GET ALL ENDPOINTS
const getEndpoints = async (req, res, next) => {
  try {
    const endpoints = await Endpoint.find({
      userId: req.user.id,
    }).sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      count: endpoints.length,
      endpoints,
    });
  } catch (error) {
    next(error);
  }
};

// GET SINGLE ENDPOINT
const getEndpointById = async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid endpoint ID",
      });
    }

    const endpoint = await Endpoint.findOne({
      _id: req.params.id,
      userId: req.user.id,
    });

    if (!endpoint) {
      return res.status(404).json({
        success: false,
        message: "Endpoint not found",
      });
    }

    res.status(200).json({
      success: true,
      endpoint,
    });
  } catch (error) {
    next(error);
  }
};

// UPDATE ENDPOINT
const updateEndpoint = async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid endpoint ID",
      });
    }

    const validation = updateEndpointSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Validation failed",
        errors: validation.error.issues.map((issue) => ({
          field: issue.path.join("."),
          message: issue.message,
        })),
      });
    }

    if (Object.keys(validation.data).length === 0) {
      return res.status(400).json({
        success: false,
        message: "Provide at least one field to update",
      });
    }

    if (validation.data.url) {
      try {
        await validatePublicUrl(validation.data.url);
      } catch (error) {
        return res.status(400).json({
          success: false,
          message: error.message,
        });
      }
    }

    const endpoint = await Endpoint.findOneAndUpdate(
      {
        _id: req.params.id,
        userId: req.user.id,
      },
      validation.data,
      {
        returnDocument: "after",
        runValidators: true,
      }
    );

    if (!endpoint) {
      return res.status(404).json({
        success: false,
        message: "Endpoint not found",
      });
    }

    res.status(200).json({
      success: true,
      message: "Endpoint updated successfully",
      endpoint,
    });
  } catch (error) {
    next(error);
  }
};

// DELETE ENDPOINT
const deleteEndpoint = async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid endpoint ID",
      });
    }

    const endpoint = await Endpoint.findOneAndDelete({
      _id: req.params.id,
      userId: req.user.id,
    });

    if (!endpoint) {
      return res.status(404).json({
        success: false,
        message: "Endpoint not found",
      });
    }

    await Promise.all([
      CheckResult.deleteMany({ endpointId: endpoint._id }),
      Incident.deleteMany({ endpointId: endpoint._id }),
    ]);

    res.status(200).json({
      success: true,
      message: "Endpoint deleted successfully",
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createEndpoint,
  getEndpoints,
  getEndpointById,
  updateEndpoint,
  deleteEndpoint,
};