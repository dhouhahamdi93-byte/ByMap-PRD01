
const mongoose = require("mongoose");

const auditLogSchema = new mongoose.Schema(
    {
        actorId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },

        action: {
            type: String,
            enum: [
                "REPORT_DISMISSED",
                "PUBLICATION_REMOVED",
                "AUTHOR_WARNED",
                "AUTHOR_SUSPENDED"
            ],
            required: true
        },

        targetType: {
            type: String,
            enum: ["REPORT", "PUBLICATION", "USER"],
            required: true
        },

        targetId: {
            type: mongoose.Schema.Types.ObjectId,
            required: true
        },

        before: {
            type: mongoose.Schema.Types.Mixed,
            default: null
        },

        after: {
            type: mongoose.Schema.Types.Mixed,
            default: null
        },

        reason: {
            type: String,
            required: true,
            trim: true
        }
    },
    {
        timestamps: true,
        versionKey: false
    }
);

auditLogSchema.index({ createdAt: -1 });

auditLogSchema.pre("save", function () {
    if (!this.isNew) {
        throw new Error("Audit logs cannot be modified");
    }
});

auditLogSchema.pre("findOneAndUpdate", function () {
    throw new Error("Audit logs cannot be modified");
});

auditLogSchema.pre("findOneAndDelete", function () {
    throw new Error("Audit logs cannot be deleted");
});

for (const operation of [
    "updateOne",
    "updateMany",
    "replaceOne",
    "findOneAndReplace",
    "deleteOne",
    "deleteMany",
    "bulkWrite"
]) {
    auditLogSchema.pre(operation, function () {
        throw new Error("Audit logs are immutable");
    });
}

auditLogSchema.pre("deleteOne", { document: true, query: false }, function () {
    throw new Error("Audit logs cannot be deleted");
});

module.exports = mongoose.model("AuditLog", auditLogSchema);
