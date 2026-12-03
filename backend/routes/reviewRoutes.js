const express = require("express");
const router = express.Router();

const { createReview, getReviews } = require("../controllers/reviewController");
const uploadProfileImage = require("../middleware/uploadProfileImage");

// JSON or multipart (with an optional profileImage file)
router.post("/", uploadProfileImage, createReview);

router.get("/", getReviews);

module.exports = router;