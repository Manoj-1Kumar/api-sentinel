const express = require("express");
const { rateLimit } = require("express-rate-limit");

const { protect } = require("../middleware/authMiddleware");
const { executePlaygroundRequest } = require("../controllers/playgroundController");

const router = express.Router();

const playgroundLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 60,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many playground requests. Please try again later.",
  },
});

router.use(protect);
router.post("/execute", playgroundLimiter, executePlaygroundRequest);

module.exports = router;
