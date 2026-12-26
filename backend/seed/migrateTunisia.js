require("dotenv").config({ quiet: true });
const mongoose = require("mongoose");
const connectDB = require("../config/database");
const AuditLog = require("../models/AuditLog");
const City = require("../models/City");
const Publication = require("../models/Publication");
const Report = require("../models/Report");
const User = require("../models/User");
const Zone = require("../models/Zone");
const {
    citiesData,
    zonesData,
    legacyCitiesData,
    legacyZonesData,
    makeUsers,
    stableId,
    cityIndexForPublication,
    cityIndexForReport
} = require("./seedData");

async function migrate() {
    if (!process.env.MONGO_URI) {
        throw new Error("MONGO_URI must be configured before migrating");
    }
    const databaseUrl = new URL(process.env.MONGO_URI);
    if (!["localhost", "127.0.0.1", "::1"].includes(databaseUrl.hostname) &&
        process.env.SEED_ALLOW_REMOTE !== "true") {
        throw new Error("Refusing to migrate a remote MongoDB; set SEED_ALLOW_REMOTE=true to opt in");
    }

    await connectDB({ dbName: "bymap_db" });
    try {
        const legacyCodes = legacyCitiesData.map((city) => city.code);
        const legacyCityDocs = await City.find({ code: { $in: legacyCodes } }).lean();
        const legacyCityByCode = new Map(legacyCityDocs.map((city) => [city.code, city]));
        const legacyCityIds = legacyCitiesData.map((city) => legacyCityByCode.get(city.code)?._id);
        const tunisianPresent = await City.countDocuments({
            code: { $in: citiesData.map((city) => city.code) }
        });
        if (tunisianPresent === citiesData.length && legacyCityDocs.length === 0) {
            console.log("Tunisian seed data is already present; nothing to migrate.");
            return;
        }
        if (legacyCityDocs.length !== legacyCitiesData.length || tunisianPresent !== 0) {
            throw new Error("Unexpected city dataset; migration aborted without changes");
        }

        const [zoneCount, publicationCount, reportCount, userCount, auditCount,
            decisionCount, removedCount] = await Promise.all([
            Zone.countDocuments(),
            Publication.countDocuments(),
            Report.countDocuments(),
            User.countDocuments(),
            AuditLog.countDocuments(),
            Report.countDocuments({ status: { $ne: "OPEN" } }),
            Publication.countDocuments({ status: { $ne: "PUBLISHED" } })
        ]);
        if (zoneCount !== 10 || publicationCount !== 200 || reportCount !== 60 ||
            userCount !== 50 || auditCount !== 0 || decisionCount !== 0 || removedCount !== 0) {
            throw new Error("Existing data includes moderation history or unexpected counts; " +
                "migration aborted to preserve it");
        }

        const cityBySlot = [...legacyCityIds];

        // Rename the three seeded city documents in place, preserving their _id values so all
        // existing Zone, Publication and Report references remain valid.
        for (let slot = 0; slot < citiesData.length; slot += 1) {
            await City.updateOne(
                { _id: legacyCityIds[slot] },
                { $set: { name: citiesData[slot].name, code: citiesData[slot].code } }
            );
        }

        // Rename the ten seeded zone documents in place using the same slot order.
        for (let slot = 0; slot < zonesData.length; slot += 1) {
            const [legacyName, legacyCode] = legacyZonesData[slot];
            const [newName, newCode] = zonesData[slot];
            const newCitySlot = citiesData.findIndex((city) => city.code === newCode);
            const legacyCityId = legacyCityByCode.get(legacyCode)._id;
            await Zone.updateOne(
                { name: legacyName, cityId: legacyCityId },
                { $set: { name: newName, cityId: cityBySlot[newCitySlot] } }
            );
        }

        // Reassign seeded publications to the Tunisian cities/zones with the 70/70/60 split.
        const cityZones = await Zone.find().select("name cityId");
        const zonesByCity = cityBySlot.map((cityId) =>
            cityZones.filter((zone) => zone.cityId.equals(cityId))
        );
        const zoneCursors = [0, 0, 0];
        for (let index = 0; index < 200; index += 1) {
            const citySlot = cityIndexForPublication(index);
            const cityId = cityBySlot[citySlot];
            const zone = zonesByCity[citySlot][zoneCursors[citySlot] % zonesByCity[citySlot].length];
            zoneCursors[citySlot] += 1;
            await Publication.updateOne(
                { _id: stableId(`publication:${index + 1}`) },
                { $set: {
                    cityId,
                    zoneId: zone._id,
                    description: `A local community publication in ${citiesData[citySlot].name}.`
                } }
            );
        }

        // Reassign the 60 open reports with the 20/20/20 split and matching publications.
        const publications = await Publication.find({
            _id: { $in: Array.from({ length: 200 }, (_, index) => stableId(`publication:${index + 1}`)) }
        }).sort({ title: 1 });
        const publicationsByCity = cityBySlot.map((cityId) =>
            publications.filter((item) => item.cityId.equals(cityId))
        );
        const userRecords = [];
        for (const user of makeUsers()) {
            userRecords.push(await User.findOne({ email: user.email }).select("_id"));
        }
        const reportCursors = [0, 0, 0];
        for (let index = 0; index < 60; index += 1) {
            const citySlot = cityIndexForReport(index);
            const cityPublications = publicationsByCity[citySlot];
            const publication = cityPublications[reportCursors[citySlot] % cityPublications.length];
            reportCursors[citySlot] += 1;
            const authorIndex = userRecords.findIndex((user) => user._id.equals(publication.authorId));
            const reporter = userRecords[
                (authorIndex + 1 + (index % (userRecords.length - 1))) % userRecords.length
            ];
            await Report.updateOne(
                { _id: stableId(`report:${index + 1}`) },
                { $set: {
                    publicationId: publication._id,
                    reporterId: reporter._id,
                    cityId: publication.cityId
                } }
            );
        }

        console.log("Migration complete: 3 Tunisian cities, 10 zones, 200 publications, 60 reports. " +
            "Users, passwords, dates and audit records were left unchanged.");
    } finally {
        await mongoose.disconnect();
    }
}

migrate().catch((error) => {
    console.error("Migration failed:", error.message);
    process.exitCode = 1;
});
