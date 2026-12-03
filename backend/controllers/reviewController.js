const Review = require("../models/Review");
const {
    detectImageExtension,
    saveProfileImage,
    deleteProfileImage
} = require("../utils/profileImage");

const isString = (value) => typeof value === "string";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const parseRating = (value) => {
    if (typeof value === "number") {
        return value;
    }

    if (typeof value === "string" && value.trim() !== "") {
        return Number(value.trim());
    }

    return NaN;
};

// Submit Review
// Accepts JSON, or multipart/form-data with an optional "profileImage" file.
// profileImage is only ever set from an uploaded file; a client-supplied
// value in the body is ignored.
const createReview = async (req, res) => {
    let savedImage = "";

    try {
        if (!req.body || typeof req.body !== "object" || Array.isArray(req.body)) {
            return res.status(400).json({
                success: false,
                message: "Invalid request body."
            });
        }

        const {
            name,
            email,
            companyName,
            rating,
            message
        } = req.body;

        if (
            name === undefined ||
            name === null ||
            email === undefined ||
            email === null ||
            companyName === undefined ||
            companyName === null ||
            rating === undefined ||
            rating === null ||
            message === undefined ||
            message === null
        ) {
            return res.status(400).json({
                success: false,
                message: "All fields are required."
            });
        }

        // Wrong data types are an invalid request (400), not a server error
        if (
            !isString(name) ||
            !isString(email) ||
            !isString(companyName) ||
            !isString(message)
        ) {
            return res.status(400).json({
                success: false,
                message: "Name, email, company name, and review message must be valid text."
            });
        }

        if (
            !name.trim() ||
            !email.trim() ||
            !companyName.trim() ||
            !message.trim()
        ) {
            return res.status(400).json({
                success: false,
                message: "All fields are required."
            });
        }

        if (!EMAIL_PATTERN.test(email.trim())) {
            return res.status(400).json({
                success: false,
                message: "Please enter a valid email address."
            });
        }

        const parsedRating = parseRating(rating);

        if (!Number.isInteger(parsedRating) || parsedRating < 1 || parsedRating > 5) {
            return res.status(400).json({
                success: false,
                message: "Rating must be an integer between 1 and 5."
            });
        }

        // Optional profile image: the real file type must be JPG, PNG or WebP
        if (req.file && !detectImageExtension(req.file.buffer)) {
            return res.status(400).json({
                success: false,
                message: "Profile image must be a JPG, PNG or WebP file."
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

        // The image is only written to disk once the review is valid
        if (req.file) {
            savedImage = (await saveProfileImage(req.file)) || "";
        }

        const review = await Review.create({
            name: name.trim(),
            email: normalizedEmail,
            companyName: companyName.trim(),
            profileImage: savedImage,
            rating: parsedRating,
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

        // The review was not created, so do not keep its image
        await deleteProfileImage(savedImage);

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
