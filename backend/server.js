const path = require("path");
const express = require("express");
const dotenv = require("dotenv");
const cors = require("cors");
const connectDB = require("./config/db");

dotenv.config();

const app = express();

const PRODUCTION_ORIGIN = "https://home.vashq.com";

const isLocalDevOrigin = (origin) => {
    try {
        const url = new URL(origin);

        if (url.protocol !== "http:") {
            return false;
        }

        if (url.hostname === "localhost" || url.hostname === "127.0.0.1") {
            return true;
        }

        // Vite is started with host: true, so local testing also uses LAN IPs
        return (
            /^192\.168\.\d{1,3}\.\d{1,3}$/.test(url.hostname) ||
            /^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(url.hostname) ||
            /^172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3}$/.test(url.hostname)
        );
    } catch (error) {
        return false;
    }
};

// Middleware
app.use(cors({
    origin(origin, callback) {
        // Requests without an Origin header (curl, server-to-server) stay allowed
        if (!origin || origin === PRODUCTION_ORIGIN || isLocalDevOrigin(origin)) {
            callback(null, true);
            return;
        }

        callback(null, false);
    }
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Uploaded profile images (public, read-only)
app.use(
    "/uploads",
    express.static(path.join(__dirname, "uploads"), {
        index: false,
        setHeaders: (res) => {
            res.setHeader("X-Content-Type-Options", "nosniff");
        }
    })
);

// Review Routes
const reviewRoutes = require("./routes/reviewRoutes");
app.use("/api/reviews", reviewRoutes);

// Handle malformed JSON payloads with a 400 JSON response
app.use((err, req, res, next) => {
    if (err && err.type === "entity.parse.failed") {
        return res.status(400).json({
            success: false,
            message: "Invalid JSON request body."
        });
    }

    next(err);
});

const PORT = process.env.PORT || 5000;

// Start Server
const startServer = async () => {
    try {
        await connectDB();

        app.listen(PORT, () => {
            console.log(`Server running on port ${PORT}`);
        });
    } catch (error) {
        console.log("Server startup failed:", error.message);
        process.exit(1);
    }
};

startServer();