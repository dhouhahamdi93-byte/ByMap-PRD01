require("dotenv").config({ quiet: true });
const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");
const connectDB = require("../config/database");
const City = require("../models/City");
const Zone = require("../models/Zone");
const User = require("../models/User");
const Publication = require("../models/Publication");
const Report = require("../models/Report");
const {
    citiesData,
    zonesData,
    makeUsers,
    reportReasons,
    stableId,
    dateDaysAgo,
    cityIndexForPublication,
    cityIndexForReport
} = require("./seedData");

const demoPassword = process.env.SEED_DEMO_PASSWORD || "ByMapDemo2027!";

async function seed() {
    if (!process.env.MONGO_URI) {
        throw new Error("MONGO_URI must be configured before seeding");
    }
    const databaseUrl = new URL(process.env.MONGO_URI);
    if (!["localhost", "127.0.0.1", "::1"].includes(databaseUrl.hostname) &&
        process.env.SEED_ALLOW_REMOTE !== "true") {
        throw new Error("Refusing to seed a remote MongoDB; set SEED_ALLOW_REMOTE=true to opt in");
    }

    await connectDB({ dbName: "bymap_db" });
    try {
        const cities = [];
        for (const city of citiesData) {
            cities.push(await City.findOneAndUpdate(
                { code: city.code },
                { $setOnInsert: { _id: stableId(`city:${city.code}`), name: city.name } },
                { upsert: true, new: true, runValidators: true }
            ));
        }
        const cityByCode = new Map(cities.map((city) => [city.code, city]));

        const zones = [];
        for (const [name, code] of zonesData) {
            zones.push(await Zone.findOneAndUpdate(
                { name, cityId: cityByCode.get(code)._id },
                { $setOnInsert: { _id: stableId(`zone:${code}:${name}`) } },
                { upsert: true, new: true, runValidators: true }
            ));
        }

        const passwordHash = await bcrypt.hash(demoPassword, 12);
        const userRecords = [];
        for (const user of makeUsers()) {
            userRecords.push(await User.findOneAndUpdate(
                { email: user.email },
                {
                    $setOnInsert: {
                        _id: stableId(`user:${user.email}`),
                        name: user.name,
                        role: user.role,
                        isSuspended: false,
                        password: passwordHash
                    }
                },
                { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true }
            ));
        }

        const cityZoneCursors = new Map();
        const publicationOperations = Array.from({ length: 200 }, (_, index) => {
            const author = userRecords[3 + (index % (userRecords.length - 3))];
            const cityIndex = cityIndexForPublication(index);
            const city = cities[cityIndex];
            const cityZones = zones.filter((item) => item.cityId.equals(city._id));
            const zoneCursor = cityZoneCursors.get(cityIndex) || 0;
            const zone = cityZones[zoneCursor % cityZones.length];
            cityZoneCursors.set(cityIndex, zoneCursor + 1);
            const createdAt = dateDaysAgo(90 - (index % 90), index * 7);
            return {
                updateOne: {
                    filter: { _id: stableId(`publication:${index + 1}`) },
                    update: {
                        $setOnInsert: {
                            _id: stableId(`publication:${index + 1}`),
                            title: `Community post ${String(index + 1).padStart(3, "0")}`,
                            description: `A local community publication in ${city.name}.`,
                            authorId: author._id,
                            cityId: city._id,
                            zoneId: zone._id,
                            status: "PUBLISHED",
                            createdAt
                        }
                    },
                    upsert: true
                }
            };
        });
        await Publication.bulkWrite(publicationOperations, { timestamps: false });

        const publications = await Publication.find({
            _id: { $in: Array.from({ length: 200 }, (_, index) => stableId(`publication:${index + 1}`)) }
        }).sort({ title: 1 });
        const publicationsByCity = cities.map((city) =>
            publications.filter((item) => item.cityId.equals(city._id))
        );
        if (publicationsByCity.some((items) => items.length === 0)) {
            throw new Error("Existing publications reference legacy cities; run migrateTunisia.js first");
        }
        const reportCityCursors = cities.map(() => 0);
        const reportOperations = Array.from({ length: 60 }, (_, index) => {
            const cityIndex = cityIndexForReport(index);
            const cityPublications = publicationsByCity[cityIndex];
            const publication = cityPublications[reportCityCursors[cityIndex] % cityPublications.length];
            reportCityCursors[cityIndex] += 1;
            const authorIndex = userRecords.findIndex((user) => user._id.equals(publication.authorId));
            const reporter = userRecords[
                (authorIndex + 1 + (index % (userRecords.length - 1))) % userRecords.length
            ];
            const createdAt = dateDaysAgo(index % 30, index * 11);
            return {
                updateOne: {
                    filter: { _id: stableId(`report:${index + 1}`) },
                    update: {
                        $setOnInsert: {
                            _id: stableId(`report:${index + 1}`),
                            publicationId: publication._id,
                            reporterId: reporter._id,
                            cityId: publication.cityId,
                            reason: reportReasons[index % reportReasons.length],
                            status: "OPEN",
                            decision: null,
                            decisionReason: null,
                            processedBy: null,
                            processedAt: null,
                            createdAt
                        }
                    },
                    upsert: true
                }
            };
        });
        await Report.bulkWrite(reportOperations, { timestamps: false });

        console.log("Seed complete: 3 cities, 10 zones, 50 users, 200 publications, 60 reports.");
        console.log("Demo accounts: admin@bymap.local, moderator@bymap.local, user@bymap.local");
    } finally {
        await mongoose.disconnect();
    }
}

seed().catch((error) => {
    console.error("Seed failed:", error.message);
    process.exitCode = 1;
});
