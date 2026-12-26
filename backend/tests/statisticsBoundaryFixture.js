// Test-only fixture for UTC 30-day statistics boundary coverage.
// Inserts reports directly with explicit timestamps into an isolated test database.
require("dotenv").config({ quiet: true });
const mongoose = require("mongoose");
const connectDB = require("../config/database");
const City = require("../models/City");
const Publication = require("../models/Publication");
const Report = require("../models/Report");
const User = require("../models/User");
const Zone = require("../models/Zone");

const DAY_MS = 24 * 60 * 60 * 1000;
const RANGE_DAYS = 30; // trailing days plus the current UTC day
const utcDayKey = (time) => new Date(time).toISOString().slice(0, 10);

async function baseDocuments() {
    let city = await City.findOne({ code: "RNG" }).lean();
    if (city) {
        const [admin, publication, quietCity] = await Promise.all([
            User.findOne({ email: "admin@range-test.local" }).lean(),
            Publication.findOne({ cityId: city._id }).lean(),
            City.findOne({ code: "QCT" }).lean()
        ]);
        return { admin, city, publication, quietCity };
    }

    await Promise.all([
        User.deleteMany({}),
        City.deleteMany({}),
        Zone.deleteMany({}),
        Publication.deleteMany({}),
        Report.deleteMany({})
    ]);
    const admin = await User.create({
        name: "Range Admin",
        email: "admin@range-test.local",
        password: "Password123!",
        role: "ADMIN"
    });
    const member = await User.create({
        name: "Range Member",
        email: "member@range-test.local",
        password: "Password123!",
        role: "USER"
    });
    city = await City.create({ name: "Range City", code: "RNG" });
    const quietCity = await City.create({ name: "Quiet City", code: "QCT" });
    const zone = await Zone.create({ name: "Central", cityId: city._id });
    const publication = await Publication.create({
        title: "Range test publication",
        description: "A post for statistics date-range tests.",
        authorId: member._id,
        cityId: city._id,
        zoneId: zone._id
    });
    return { admin, city, publication, quietCity };
}

async function main() {
    const [scenario = "boundary", nowIso] = process.argv.slice(2);
    const now = nowIso ? new Date(nowIso) : new Date();
    const endExclusive = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
    const startInclusive = endExclusive - (RANGE_DAYS + 1) * DAY_MS;

    await connectDB();
    try {
        const { admin, city, publication, quietCity } = await baseDocuments();
        await Report.deleteMany({});

        const make = (label, createdAt, status = "OPEN", processedAt = null) => ({
            label,
            publicationId: publication._id,
            reporterId: admin._id,
            cityId: city._id,
            reason: "SPAM",
            status,
            createdAt: new Date(createdAt),
            processedAt: processedAt === null ? null : new Date(processedAt)
        });

        let specs;
        if (scenario === "boundary") {
            specs = [
                make("received-before-start", startInclusive - 1),
                make("received-at-start", startInclusive),
                make("received-at-end-minus-1ms", endExclusive - 1),
                make("received-at-end", endExclusive),
                make("resolved-before-start", startInclusive, "RESOLVED", startInclusive - 1),
                make("resolved-at-start", startInclusive, "RESOLVED", startInclusive),
                make("resolved-at-end-minus-1ms", startInclusive, "RESOLVED", endExclusive - 1),
                make("resolved-at-end", startInclusive, "RESOLVED", endExclusive)
            ];
        } else if (scenario === "full-range") {
            specs = [];
            for (let index = 0; index < RANGE_DAYS + 1; index += 1) {
                specs.push(make(
                    `received-day-${utcDayKey(startInclusive + index * DAY_MS)}`,
                    startInclusive + index * DAY_MS + 12 * 60 * 60 * 1000
                ));
            }
            specs.push(
                make("received-before-range", startInclusive - DAY_MS),
                make("received-after-range", endExclusive),
                make("resolved-first-day", startInclusive, "RESOLVED", startInclusive + 60 * 60 * 1000),
                make("resolved-last-day", endExclusive - DAY_MS, "RESOLVED", endExclusive - 1),
                make("resolved-before-range", startInclusive - DAY_MS, "RESOLVED", startInclusive - 1)
            );
        } else {
            throw new Error(`Unknown fixture scenario: ${scenario}`);
        }

        await Report.collection.insertMany(specs.map(({ label, ...doc }) => doc));
        console.log(JSON.stringify({
            startInclusive: new Date(startInclusive).toISOString(),
            endExclusive: new Date(endExclusive).toISOString(),
            dayCount: RANGE_DAYS + 1,
            cityName: city.name,
            quietCityName: quietCity.name,
            specs: specs.map((spec) => ({
                label: spec.label,
                createdAt: spec.createdAt.toISOString(),
                processedAt: spec.processedAt ? spec.processedAt.toISOString() : null,
                status: spec.status
            }))
        }));
    } finally {
        await mongoose.disconnect();
    }
}

main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
});
