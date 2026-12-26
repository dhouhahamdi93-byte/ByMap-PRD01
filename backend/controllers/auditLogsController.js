const AuditLog = require("../models/AuditLog");
const actions = [
    "REPORT_DISMISSED",
    "PUBLICATION_REMOVED",
    "AUTHOR_WARNED",
    "AUTHOR_SUSPENDED"
];
const targetTypes = ["REPORT", "PUBLICATION", "USER"];

exports.list = async (req, res) => {
    const page = Number(req.query.page || 1);
    const limit = Number(req.query.limit || 25);
    if (!Number.isInteger(page) || page < 1 || !Number.isInteger(limit) ||
        limit < 1 || limit > 100) {
        return res.status(400).json({ message: "page must be positive and limit must be between 1 and 100" });
    }
    if (req.query.action && !actions.includes(req.query.action)) {
        return res.status(400).json({ message: "Invalid audit action" });
    }
    if (req.query.targetType && !targetTypes.includes(req.query.targetType)) {
        return res.status(400).json({ message: "Invalid audit target type" });
    }

    const filter = {};
    if (req.query.action) filter.action = req.query.action;
    if (req.query.targetType) filter.targetType = req.query.targetType;

    const [total, entries] = await Promise.all([
        AuditLog.countDocuments(filter),
        AuditLog.find(filter)
            .sort({ createdAt: -1 })
            .skip((page - 1) * limit)
            .limit(limit)
            .populate("actorId", "name role")
    ]);
    res.json({
        data: entries,
        pagination: { page, limit, total, pages: Math.ceil(total / limit) }
    });
};
