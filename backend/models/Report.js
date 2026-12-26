
const mongoose = require("mongoose");

const reportSchema = new mongoose.Schema(
    {
        publicationId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Publication",
            required: true
        },

        reporterId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },

        cityId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "City",
            required: true
        },

        reason: {
            type: String,
            enum: ["SPAM", "SCAM", "HATE_SPEECH", "OTHER"],
            required: true
        },

        status: {
            type: String,
            enum: ["OPEN", "RESOLVED"],
            default: "OPEN"
        },

        decision: {
            type: String,
            enum: [
                "DISMISSED",
                "PUBLICATION_REMOVED",
                "AUTHOR_WARNED",
                "AUTHOR_SUSPENDED"
            ],
            default: null
        },

        decisionReason: {
            type: String,
            trim: true,
            default: null
        },

        processedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            default: null
        },

        processedAt: {
            type: Date,
            default: null
        }
    },
    {
        timestamps: true
    }
);

reportSchema.index({ status: 1, reason: 1, cityId: 1, createdAt: -1 });

reportSchema.index({ publicationId: 1, status: 1 });
reportSchema.index({ createdAt: -1 });

module.exports = mongoose.model("Report", reportSchema);
