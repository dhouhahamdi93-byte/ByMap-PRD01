
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");

const userSchema = new mongoose.Schema(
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

        password: {
            type: String,
            required: true,
            minlength: 8,
            select: false
        },

        role: {
            type: String,
            enum: ["ADMIN", "MODERATOR", "USER"],
            default: "USER"
        },

        isSuspended: {
            type: Boolean,
            default: false
        },

        warnings: {
            type: [{
                reason: { type: String, required: true },
                warnedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
                reportId: { type: mongoose.Schema.Types.ObjectId, ref: "Report", required: true },
                warnedAt: { type: Date, required: true }
            }],
            default: []
        }
    },
    {
        timestamps: true,
        toJSON: {
            transform(doc, ret) {
                delete ret.password;
                delete ret.__v;
                return ret;
            }
        }
    }
);

userSchema.index({ role: 1, isSuspended: 1 });

userSchema.pre("save", async function () {
    if (!this.isModified("password")) {
        return;
    }

    this.password = await bcrypt.hash(this.password, 12);
});

userSchema.methods.comparePassword = async function (candidatePassword) {
    return bcrypt.compare(candidatePassword, this.password);
};

module.exports = mongoose.model("User", userSchema);
