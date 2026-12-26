const City = require("../models/City");
const Report = require("../models/Report");

const DAY_MS = 24 * 60 * 60 * 1000;
const RANGE_DAYS = 30;
const utcDayKey = (date) => date.toISOString().slice(0, 10);

// Last 30 days plus the current UTC day: [startInclusive, endExclusive).
// Explicit UTC boundaries keep the aggregation $match and the generated daily buckets identical,
// regardless of the server's local timezone or DST transitions.
const dateRange = (now = new Date()) => {
    const endExclusive = new Date(Date.UTC(
        now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1
    ));
    const startInclusive = new Date(endExclusive.getTime() - (RANGE_DAYS + 1) * DAY_MS);
    return { startInclusive, endExclusive };
};

const cityCountsPipeline = (match = null) => [
    ...(match ? [{ $match: match }] : []),
    { $group: { _id: "$cityId", count: { $sum: 1 } } },
    { $lookup: {
        from: "cities",
        localField: "_id",
        foreignField: "_id",
        as: "city"
    } },
    { $unwind: { path: "$city", preserveNullAndEmptyArrays: true } },
    { $project: { _id: 0, cityId: "$_id", city: "$city.name", count: 1 } },
    { $sort: { count: -1 } }
];

const countsForCityList = (cityList, counts) => {
    const countByCity = new Map(counts.map((item) => [item.cityId.toString(), item.count]));
    return cityList.map((city) => ({
        city: city.name,
        count: countByCity.get(city._id.toString()) || 0
    }));
};

exports.summary = async (req, res) => {
    const { startInclusive, endExclusive } = dateRange();
    const rangeMatch = { $gte: startInclusive, $lt: endExclusive };

    const [received, resolved, cityCounts, receivedByCityCounts, resolvedByCityCounts, processing] =
        await Promise.all([
            Report.aggregate([
                { $match: { createdAt: rangeMatch } },
                { $group: {
                    _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt", timezone: "UTC" } },
                    count: { $sum: 1 }
                } },
                { $sort: { _id: 1 } }
            ]),
            Report.aggregate([
                { $match: { status: "RESOLVED", processedAt: rangeMatch } },
                { $group: {
                    _id: { $dateToString: { format: "%Y-%m-%d", date: "$processedAt", timezone: "UTC" } },
                    count: { $sum: 1 }
                } },
                { $sort: { _id: 1 } }
            ]),
            Report.aggregate(cityCountsPipeline()),
            Report.aggregate(cityCountsPipeline({ createdAt: rangeMatch })),
            Report.aggregate(cityCountsPipeline({ status: "RESOLVED", processedAt: rangeMatch })),
            Report.aggregate([
                { $match: { status: "RESOLVED", processedAt: { $ne: null } } },
                { $group: {
                    _id: null,
                    averageMs: { $avg: { $subtract: ["$processedAt", "$createdAt"] } },
                    resolvedCount: { $sum: 1 }
                } }
            ])
        ]);

    const cityList = await City.find().select("_id name").sort({ name: 1 }).lean();
    const receivedByDate = new Map(received.map((item) => [item._id, item.count]));
    const resolvedByDate = new Map(resolved.map((item) => [item._id, item.count]));
    const daily = [];
    for (let time = startInclusive.getTime(); time < endExclusive.getTime(); time += DAY_MS) {
        const date = utcDayKey(new Date(time));
        daily.push({
            date,
            received: receivedByDate.get(date) || 0,
            resolved: resolvedByDate.get(date) || 0
        });
    }
    const averageMs = processing[0]?.averageMs || 0;
    res.json({
        data: {
            daily,
            byCity: countsForCityList(cityList, cityCounts),
            receivedByCity: countsForCityList(cityList, receivedByCityCounts),
            resolvedByCity: countsForCityList(cityList, resolvedByCityCounts),
            averageProcessingTimeMs: Math.round(averageMs),
            averageProcessingTimeHours: Math.round(averageMs / 3600000 * 10) / 10,
            resolvedCount: processing[0]?.resolvedCount || 0
        }
    });
};
