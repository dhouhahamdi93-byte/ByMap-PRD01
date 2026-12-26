require("dotenv").config({ quiet: true });
const mongoose = require("mongoose");
const connectDB = require("../config/database");
const AuditLog = require("../models/AuditLog");
const City = require("../models/City");
const Publication = require("../models/Publication");
const Report = require("../models/Report");
const User = require("../models/User");
const Zone = require("../models/Zone");

async function createFixtures() {
    await connectDB();
    try {
        await Promise.all([
            User.deleteMany({}),
            City.deleteMany({}),
            Zone.deleteMany({}),
            Publication.deleteMany({}),
            Report.deleteMany({})
        ]);
        await AuditLog.collection.deleteMany({});

        const [admin, moderator, member] = await User.create([
            { name: "Admin", email: "admin@test.local", password: "Password123!", role: "ADMIN" },
            { name: "Moderator", email: "moderator@test.local", password: "Password123!", role: "MODERATOR" },
            { name: "Member", email: "member@test.local", password: "Password123!", role: "USER" }
        ]);
        const city = await City.create({ name: "Test City", code: "TST" });
        const zone = await Zone.create({ name: "Central", cityId: city._id });
        const publication = await Publication.create({
            title: "Community update",
            description: "A post for moderation tests.",
            authorId: member._id,
            cityId: city._id,
            zoneId: zone._id
        });
        const reports = await Report.create([
            { publicationId: publication._id, reporterId: admin._id, cityId: city._id, reason: "SPAM" },
            { publicationId: publication._id, reporterId: moderator._id, cityId: city._id, reason: "SCAM" }
        ]);
        console.log(JSON.stringify({
            adminId: admin._id.toString(),
            moderatorId: moderator._id.toString(),
            memberId: member._id.toString(),
            cityId: city._id.toString(),
            publicationId: publication._id.toString(),
            firstReportId: reports[0]._id.toString()
        }));
    } finally {
        await mongoose.disconnect();
    }
}

createFixtures().catch((error) => {
    console.error(error);
    process.exitCode = 1;
});
