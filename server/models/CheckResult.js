const mongoose = require("mongoose");

const checkResultSchema = new mongoose.Schema(
  {
    endpointId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Endpoint",
      required: true,
    },

    statusCode: {
      type: Number,
      default: null,
    },

    responseTime: {
      type: Number,
      default: null,
    },

    outcome: {
      type: String,
      enum: ["SUCCESS", "FAILURE", "TIMEOUT"],
      required: true,
    },

    errorMessage: {
      type: String,
      default: null,
    },

    checkedAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
  }
);

// Efficient historical queries
checkResultSchema.index({
  endpointId: 1,
  checkedAt: -1,
});

module.exports = mongoose.model("CheckResult", checkResultSchema);