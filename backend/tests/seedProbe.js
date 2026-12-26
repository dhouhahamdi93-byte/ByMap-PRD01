require("dotenv").config({ quiet: true });
const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");
const connectDB = require("../config/database");
const AuditLog = require("../models/AuditLog");
const City = require("../models/City");
const Zone = require("../models/Zone");
const Publication = require("../models/Publication");
const Report = require("../models/Report");
const User = require("../models/User");

async function inspectSeed() {
    await connectDB();
    try {
        const counts = await Promise.all([
            City.countDocuments(),
            Zone.countDocuments(),
            User.countDocuments(),
            Publication.countDocuments(),
            Report.countDocuments()
        ]);
        const admin = await User.findOne({ email: "admin@bymap.local" }).select("+password");
        const passwordHashed = Boolean(admin?.password) &&
            admin.password !== "ByMapDemo2027!" &&
            await bcrypt.compare("ByMapDemo2027!", admin.password);
        const result = {
            counts,
            passwordHashed,
            removedPublications: await Publication.countDocuments({ status: "REMOVED" }),
            resolvedReports: await Report.countDocuments({ status: "RESOLVED" })
        };
        console.log(JSON.stringify(result));
    } finally {
        await mongoose.disconnect();
    }
}

async function modifySeedRecords() {
    await connectDB();
    try {
        await Publication.updateOne({}, { $set: { status: "REMOVED" } });
        await Report.updateOne({}, {
            $set: {
                status: "RESOLVED",
                decision: "DISMISSED",
                decisionReason: "Retain moderation history"
            }
        });
        console.log(JSON.stringify({ changed: true }));
    } finally {
        await mongoose.disconnect();
    }
}

async function verifyAuditImmutability() {
    await connectDB();
    try {
        let updateBlocked = false;
        let deleteBlocked = false;
        try {
            await AuditLog.updateOne({}, { $set: { reason: "changed" } });
        } catch (error) {
            updateBlocked = error.message.includes("immutable");
        }
        try {
            await AuditLog.deleteMany({});
        } catch (error) {
            deleteBlocked = error.message.includes("immutable");
        }
        console.log(JSON.stringify({ updateBlocked, deleteBlocked }));
    } finally {
        await mongoose.disconnect();
    }
}

const mode = process.argv[2];
const run = mode === "modify" ? modifySeedRecords :
    mode === "audit" ? verifyAuditImmutability : inspectSeed;

run().catch((error) => {
    console.error(error);
    process.exitCode = 1;
});
