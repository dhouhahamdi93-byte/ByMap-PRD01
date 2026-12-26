const mongoose = require("mongoose");
const Report = require("../models/Report");
require("../models/Zone");

const reasons = ["SPAM", "SCAM", "HATE_SPEECH", "OTHER"];
const statuses = ["OPEN", "RESOLVED"];
const invalid = (res, message) => res.status(400).json({ message });
const isObjectId = (value) => mongoose.Types.ObjectId.isValid(value);

const reportPopulation = [
    { path: "publicationId", select: "title description status authorId cityId zoneId createdAt",
        populate: [
            { path: "authorId", select: "name role" },
            { path: "cityId", select: "name code" },
            { path: "zoneId", select: "name" }
        ] },
    { path: "reporterId", select: "name role" },
    { path: "cityId", select: "name code" },
    { path: "processedBy", select: "name role" }
];

exports.list = async (req, res) => {
    const { status, reason, city, cityId, sort = "newest" } = req.query;
    const page = Number(req.query.page || 1);
    const limit = Number(req.query.limit || 20);
    if (!Number.isInteger(page) || page < 1 || !Number.isInteger(limit) ||
        limit < 1 || limit > 100) {
        return invalid(res, "page must be positive and limit must be between 1 and 100");
    }
    if (status && !statuses.includes(status)) {
        return invalid(res, "Invalid report status");
    }
    if (reason && !reasons.includes(reason)) {
        return invalid(res, "Invalid report reason");
    }
    if (!["newest", "oldest"].includes(sort)) {
        return invalid(res, "sort must be newest or oldest");
    }
    const selectedCity = cityId || city;
    if (selectedCity && !isObjectId(selectedCity)) {
        return invalid(res, "Invalid city ID");
    }

    const filter = {};
    if (status) filter.status = status;
    if (reason) filter.reason = reason;
    if (selectedCity) filter.cityId = selectedCity;

    const [total, reports] = await Promise.all([
        Report.countDocuments(filter),
        Report.find(filter)
            .sort({ createdAt: sort === "oldest" ? 1 : -1, _id: 1 })
            .skip((page - 1) * limit)
            .limit(limit)
            .populate(reportPopulation)
    ]);

    res.json({
        data: reports,
        pagination: { page, limit, total, pages: Math.ceil(total / limit) }
    });
};

exports.details = async (req, res) => {
    if (!isObjectId(req.params.id)) {
        return invalid(res, "Invalid report ID");
    }
    const report = await Report.findById(req.params.id).populate(reportPopulation);
    if (!report) {
        return res.status(404).json({ message: "Report not found" });
    }
    res.json({ data: report });
};
