const mongoose = require("mongoose");

const reviewSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: true,
            trim: true
        },

        email: {
            type: String,
            required: true,
            unique: true,
            lowercase: true,
            trim: true
        },

        companyName: {
            type: String,
            trim: true,
            default: ""
        },

        profileImage: {
            type: String,
            trim: true,
            default: ""
        },

        rating: {
            type: Number,
            required: true,
            min: 1,
            max: 5
        },

        message: {
            type: String,
            required: true,
            trim: true
        }
    },
    {
        timestamps: true
    }
);

module.exports = mongoose.model("Review", reviewSchema);