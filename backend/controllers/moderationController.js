const mongoose = require("mongoose");
const AuditLog = require("../models/AuditLog");
const Publication = require("../models/Publication");
const Report = require("../models/Report");
const User = require("../models/User");
const { recordAudit } = require("../services/auditLogService");

const validObjectId = (value) => mongoose.Types.ObjectId.isValid(value);
const actions = ["DISMISS", "REMOVE_PUBLICATION", "WARN_AUTHOR", "SUSPEND_AUTHOR"];
const reasonIsValid = (reason) => typeof reason === "string" &&
    reason.trim().length >= 5 && reason.trim().length <= 1000;
const processedReportPopulation = [
    { path: "processedBy", select: "name role" },
    { path: "reporterId", select: "name role" },
    { path: "cityId", select: "name code" },
    {
        path: "publicationId",
        select: "title description status authorId cityId zoneId createdAt",
        populate: [
            { path: "authorId", select: "name role" },
            { path: "cityId", select: "name code" },
            { path: "zoneId", select: "name" }
        ]
    }
];

exports.decide = async (req, res) => {
    if (!validObjectId(req.params.id)) {
        return res.status(400).json({ message: "Invalid report ID" });
    }
    const { decision, reason } = req.body || {};
    if (!actions.includes(decision)) {
        return res.status(400).json({ message: "Invalid moderation decision" });
    }
    if (!reasonIsValid(reason)) {
        return res.status(400).json({ message: "A reason of 5 to 1000 characters is required" });
    }
    if (decision === "SUSPEND_AUTHOR" && req.user.role !== "ADMIN") {
        return res.status(403).json({ message: "Only administrators can suspend users" });
    }

    const report = await Report.findById(req.params.id);
    if (!report) {
        return res.status(404).json({ message: "Report not found" });
    }
    if (report.status !== "OPEN") {
        return res.status(409).json({ message: "Report has already been processed" });
    }

    const publication = await Publication.findById(report.publicationId);
    if (!publication) {
        return res.status(409).json({ message: "The reported publication no longer exists" });
    }
    const author = await User.findById(publication.authorId);
    if (!author) {
        return res.status(409).json({ message: "The publication author no longer exists" });
    }

    const processedAt = new Date();
    const cleanReason = reason.trim();
    let auditEntry;

    if (decision === "DISMISS") {
        report.status = "RESOLVED";
        report.decision = "DISMISSED";
        report.decisionReason = cleanReason;
        report.processedBy = req.user._id;
        report.processedAt = processedAt;
        await report.save();
        auditEntry = {
            actorId: req.user._id,
            action: "REPORT_DISMISSED",
            targetType: "REPORT",
            targetId: report._id,
            before: { status: "OPEN", decision: null },
            after: { status: "RESOLVED", decision: "DISMISSED" },
            reason: cleanReason
        };
    } else if (decision === "REMOVE_PUBLICATION") {
        const updatedPublication = await Publication.findOneAndUpdate(
            { _id: publication._id, status: "PUBLISHED" },
            { $set: { status: "REMOVED" } },
            { new: true, runValidators: true }
        );
        if (!updatedPublication) {
            return res.status(409).json({ message: "Publication has already been removed" });
        }
        await Report.updateMany(
            { publicationId: publication._id, status: "OPEN" },
            { $set: {
                status: "RESOLVED",
                decision: "PUBLICATION_REMOVED",
                decisionReason: cleanReason,
                processedBy: req.user._id,
                processedAt
            } }
        );
        auditEntry = {
            actorId: req.user._id,
            action: "PUBLICATION_REMOVED",
            targetType: "PUBLICATION",
            targetId: publication._id,
            before: { status: publication.status },
            after: { status: updatedPublication.status },
            reason: cleanReason
        };
    } else if (decision === "WARN_AUTHOR") {
        await User.updateOne(
            { _id: author._id },
            { $push: { warnings: {
                reason: cleanReason,
                warnedBy: req.user._id,
                reportId: report._id,
                warnedAt: processedAt
            } } }
        );
        report.status = "RESOLVED";
        report.decision = "AUTHOR_WARNED";
        report.decisionReason = cleanReason;
        report.processedBy = req.user._id;
        report.processedAt = processedAt;
        await report.save();
        auditEntry = {
            actorId: req.user._id,
            action: "AUTHOR_WARNED",
            targetType: "USER",
            targetId: author._id,
            before: { warningCount: author.warnings.length },
            after: { warningCount: author.warnings.length + 1 },
            reason: cleanReason
        };
    } else {
        if (author.isSuspended) {
            return res.status(409).json({ message: "Author is already suspended" });
        }
        author.isSuspended = true;
        await author.save();
        report.status = "RESOLVED";
        report.decision = "AUTHOR_SUSPENDED";
        report.decisionReason = cleanReason;
        report.processedBy = req.user._id;
        report.processedAt = processedAt;
        await report.save();
        auditEntry = {
            actorId: req.user._id,
            action: "AUTHOR_SUSPENDED",
            targetType: "USER",
            targetId: author._id,
            before: { isSuspended: false },
            after: { isSuspended: true },
            reason: cleanReason
        };
    }

    await recordAudit(auditEntry);
    const updatedReport = await Report.findById(report._id).populate(processedReportPopulation);
    res.json({ data: updatedReport });
};

exports.suspendUser = async (req, res) => {
    if (!validObjectId(req.params.id)) {
        return res.status(400).json({ message: "Invalid user ID" });
    }
    const { reason } = req.body || {};
    if (!reasonIsValid(reason)) {
        return res.status(400).json({ message: "A reason of 5 to 1000 characters is required" });
    }
    if (req.params.id === req.user._id.toString()) {
        return res.status(400).json({ message: "You cannot suspend your own account" });
    }

    const user = await User.findById(req.params.id);
    if (!user) {
        return res.status(404).json({ message: "User not found" });
    }
    if (user.isSuspended) {
        return res.status(409).json({ message: "User is already suspended" });
    }

    user.isSuspended = true;
    await user.save();
    await recordAudit({
        actorId: req.user._id,
        action: "AUTHOR_SUSPENDED",
        targetType: "USER",
        targetId: user._id,
        before: { isSuspended: false },
        after: { isSuspended: true },
        reason: reason.trim()
    });
    res.json({ data: { id: user._id, isSuspended: true } });
};
