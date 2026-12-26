
const mongoose = require("mongoose");

const publicationSchema = new mongoose.Schema(
    {
        title: {
            type: String,
            required: true,
            trim: true
        },

        description: {
            type: String,
            required: true,
            trim: true
        },

        authorId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },

        cityId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "City",
            required: true
        },

        zoneId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Zone",
            required: true
        },

        status: {
            type: String,
            enum: ["PUBLISHED", "REMOVED"],
            default: "PUBLISHED"
        }
    },
    {
        timestamps: true
    }
);

publicationSchema.index({ status: 1, createdAt: -1 });
publicationSchema.index({ authorId: 1, createdAt: -1 });

module.exports = mongoose.model("Publication", publicationSchema);
