const AuditLog = require("../models/AuditLog");

const recordAudit = (entry) => AuditLog.create(entry);

module.exports = { recordAudit };
