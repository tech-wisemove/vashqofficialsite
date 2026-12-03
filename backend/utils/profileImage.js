const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

// Uploaded profile images live in backend/uploads/reviews
// and are served publicly from /uploads/reviews/<file>
const UPLOAD_DIR = path.join(__dirname, "..", "uploads", "reviews");

const PUBLIC_PATH = "/uploads/reviews/";

// The real file type is read from the file's first bytes.
// The browser-supplied mimetype or filename is never trusted.
const detectImageExtension = (buffer) => {
    if (!buffer || buffer.length < 12) {
        return null;
    }

    // JPEG
    if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
        return ".jpg";
    }

    // PNG
    if (
        buffer.subarray(0, 8).equals(
            Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
        )
    ) {
        return ".png";
    }

    // WebP: "RIFF" .... "WEBP"
    if (
        buffer.toString("ascii", 0, 4) === "RIFF" &&
        buffer.toString("ascii", 8, 12) === "WEBP"
    ) {
        return ".webp";
    }

    return null;
};

// Saves a validated upload and returns its public path
const saveProfileImage = async (file) => {
    const extension = detectImageExtension(file.buffer);

    if (!extension) {
        return null;
    }

    await fs.promises.mkdir(UPLOAD_DIR, { recursive: true });

    const fileName = crypto.randomUUID() + extension;

    await fs.promises.writeFile(path.join(UPLOAD_DIR, fileName), file.buffer);

    return PUBLIC_PATH + fileName;
};

// Removes a saved image (used when the review could not be created)
const deleteProfileImage = async (publicPath) => {
    if (!publicPath || !publicPath.startsWith(PUBLIC_PATH)) {
        return;
    }

    const fileName = path.basename(publicPath);

    try {
        await fs.promises.unlink(path.join(UPLOAD_DIR, fileName));
    } catch (error) {
        // Already removed, nothing to do
    }
};

module.exports = {
    UPLOAD_DIR,
    detectImageExtension,
    saveProfileImage,
    deleteProfileImage
};
