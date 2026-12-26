
const mongoose = require("mongoose");

const zoneSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: true,
            trim: true
        },

        cityId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "City",
            required: true
        }
    },
    {
        timestamps: true
    }
);

zoneSchema.index({ name: 1, cityId: 1 }, { unique: true });

module.exports = mongoose.model("Zone", zoneSchema);
