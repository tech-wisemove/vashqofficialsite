const Review = require("../models/Review");

const isString = (value) => typeof value === "string";

// Submit Review
const createReview = async (req, res) => {
    try {
        const {
            name,
            email,
            companyName,
            profileImage,
            rating,
            message
        } = req.body || {};

        // Wrong data types are an invalid request (400), not a server error
        if (
            !isString(name) ||
            !isString(email) ||
            !isString(message) ||
            (companyName !== undefined && companyName !== null && !isString(companyName)) ||
            (profileImage !== undefined && profileImage !== null && !isString(profileImage))
        ) {
            return res.status(400).json({
                success: false,
                message: "All fields are required."
            });
        }

        if (
            !name.trim() ||
            !email.trim() ||
            rating === undefined ||
            rating === null ||
            !message.trim()
        ) {
            return res.status(400).json({
                success: false,
                message: "All fields are required."
            });
        }

        if (!Number.isFinite(Number(rating)) || Number(rating) < 1 || Number(rating) > 5) {
            return res.status(400).json({
                success: false,
                message: "Rating must be between 1 and 5."
            });
        }

        const normalizedEmail = email.toLowerCase().trim();

        const existingReview = await Review.findOne({
            email: normalizedEmail
        });

        if (existingReview) {
            return res.status(409).json({
                success: false,
                message: "You have already submitted a review."
            });
        }

        const review = await Review.create({
            name: name.trim(),
            email: normalizedEmail,
            companyName: companyName?.trim() || "",
            profileImage: profileImage?.trim() || "",
            rating,
            message: message.trim()
        });

        // Never send the reviewer's email address back to the browser
        const { email: _email, ...publicReview } = review.toObject();

        res.status(201).json({
            success: true,
            message: "Review submitted successfully!",
            review: publicReview
        });

    } catch (error) {

        if (error.code === 11000) {
            return res.status(409).json({
                success: false,
                message: "You have already submitted a review."
            });
        }

        if (error.name === "ValidationError" || error.name === "CastError") {
            return res.status(400).json({
                success: false,
                message: "Invalid review data."
            });
        }

        console.log("Review Submission Error:", error.message);

        res.status(500).json({
            success: false,
            message: "Failed to submit review."
        });
    }
};


// Get All Reviews
const getReviews = async (req, res) => {
    try {
        // Email addresses are private and must not be exposed publicly
        const reviews = await Review.find()
            .select("-email")
            .sort({ createdAt: -1 });

        res.status(200).json({
            success: true,
            count: reviews.length,
            reviews
        });

    } catch (error) {

        console.log("Fetch Reviews Error:", error.message);

        res.status(500).json({
            success: false,
            message: "Failed to fetch reviews."
        });
    }
};


module.exports = {
    createReview,
    getReviews
};
