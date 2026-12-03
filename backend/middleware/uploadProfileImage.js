const multer = require("multer");

const MAX_IMAGE_SIZE = 2 * 1024 * 1024; // 2 MB

const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"];

// Files are kept in memory until the review is validated,
// so nothing is written to disk for a rejected review.
const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
        fileSize: MAX_IMAGE_SIZE,
        files: 1,
        fields: 10
    },
    fileFilter: (req, file, cb) => {
        if (!ALLOWED_TYPES.includes(file.mimetype)) {
            const error = new Error("Profile image must be a JPG, PNG or WebP file.");
            error.code = "INVALID_IMAGE_TYPE";
            return cb(error);
        }

        cb(null, true);
    }
});

const single = upload.single("profileImage");

// Multipart requests may include an optional "profileImage" file.
// Normal JSON requests pass through untouched.
const uploadProfileImage = (req, res, next) => {
    single(req, res, (error) => {
        if (!error) {
            return next();
        }

        if (error.code === "LIMIT_FILE_SIZE") {
            return res.status(400).json({
                success: false,
                message: "Profile image must be 2 MB or smaller."
            });
        }

        if (error.code === "INVALID_IMAGE_TYPE") {
            return res.status(400).json({
                success: false,
                message: error.message
            });
        }

        if (error instanceof multer.MulterError) {
            return res.status(400).json({
                success: false,
                message: "Invalid profile image upload."
            });
        }

        if (
            typeof error.message === "string" &&
            (error.message.includes("Boundary not found") ||
                error.message.includes("Unexpected end of form") ||
                error.message.includes("Malformed part header"))
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid multipart form data."
            });
        }

        console.log("Profile Image Upload Error:", error.message);

        res.status(500).json({
            success: false,
            message: "Failed to submit review."
        });
    });
};

module.exports = uploadProfileImage;
