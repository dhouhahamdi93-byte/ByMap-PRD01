require("dotenv").config({ quiet: true });
const mongoose = require("mongoose");
const connectDB = require("../config/database");
const AuditLog = require("../models/AuditLog");
const City = require("../models/City");
const Publication = require("../models/Publication");
const Report = require("../models/Report");
const User = require("../models/User");
const Zone = require("../models/Zone");

async function inspect() {
    await connectDB();
    try {
        const [cities, zones, publications, reports, users, admin, auditCount] = await Promise.all([
            City.find().select("_id name code").sort({ name: 1 }).lean(),
            Zone.find().select("_id name cityId").lean(),
            Publication.find().select("_id title description authorId cityId zoneId status").lean(),
            Report.find().select("_id publicationId reporterId cityId reason status decision createdAt").lean(),
            User.find().select("_id").lean(),
            User.findOne({ email: "admin@bymap.local" }).select("+password").lean(),
            AuditLog.countDocuments()
        ]);
        console.log(JSON.stringify({
            cities,
            zones,
            publications,
            reports,
            userIds: users.map((user) => user._id.toString()),
            adminPasswordHash: admin?.password || null,
            auditCount
        }));
    } finally {
        await mongoose.disconnect();
    }
}

async function makeLegacy() {
    await connectDB();
    try {
        const legacyCities = [
            { name: "Casablanca", code: "CAS" },
            { name: "Rabat", code: "RBA" },
            { name: "Marrakech", code: "MAR" }
        ];
        const legacyZoneNames = [
            ["Maarif", "CAS"], ["Anfa", "CAS"], ["Sidi Maarouf", "CAS"], ["Ain Sebaa", "CAS"],
            ["Agdal", "RBA"], ["Hassan", "RBA"], ["Hay Riad", "RBA"],
            ["Gueliz", "MAR"], ["Medina", "MAR"], ["Menara", "MAR"]
        ];
        const [allCities, allZones] = await Promise.all([City.find().lean(), Zone.find().lean()]);
        const byCode = new Map(allCities.map((city) => [city.code, city]));
        const orderedCities = ["TUN", "SFA", "SBZ"].map((code) => byCode.get(code));
        for (let slot = 0; slot < 3; slot += 1) {
            await City.updateOne({ _id: orderedCities[slot]._id }, { $set: legacyCities[slot] });
        }
        const orderedZones = orderedCities.flatMap((city) =>
            allZones.filter((zone) => zone.cityId.equals(city._id))
        );
        for (let slot = 0; slot < 10; slot += 1) {
            const [name, code] = legacyZoneNames[slot];
            const cityCode = code === "CAS" ? "TUN" : code === "RBA" ? "SFA" : "SBZ";
            await Zone.updateOne(
                { _id: orderedZones[slot]._id },
                { $set: { name, cityId: byCode.get(cityCode)._id } }
            );
        }
        // Reproduce the original defect: all reports point at publications from the first city.
        const casPublications = await Publication
            .find({ cityId: orderedCities[0]._id }).sort({ title: 1 }).lean();
        const allReports = await Report.find().sort({ _id: 1 }).lean();
        for (let index = 0; index < allReports.length; index += 1) {
            await Report.updateOne(
                { _id: allReports[index]._id },
                { $set: {
                    cityId: orderedCities[0]._id,
                    publicationId: casPublications[index % casPublications.length]._id
                } }
            );
        }
        console.log(JSON.stringify({ converted: true }));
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
            await AuditLog.updateOne({}, { $set: { reason: "tampered" } });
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
const run = mode === "make-legacy" ? makeLegacy :
    mode === "audit" ? verifyAuditImmutability : inspect;

run().catch((error) => {
    console.error(error);
    process.exitCode = 1;
});
