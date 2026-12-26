const crypto = require("node:crypto");
const mongoose = require("mongoose");

const citiesData = [
    { name: "Tunis", code: "TUN" },
    { name: "Sfax", code: "SFA" },
    { name: "Sidi Bouzid", code: "SBZ" }
];

const zonesData = [
    ["Centre Ville", "TUN"], ["El Menzah", "TUN"], ["Le Bardo", "TUN"], ["La Marsa", "TUN"],
    ["Centre Ville", "SFA"], ["Sakiet Ezzit", "SFA"], ["Sakiet Eddaier", "SFA"],
    ["Centre Ville", "SBZ"], ["Regueb", "SBZ"], ["Jelma", "SBZ"]
];

// One-time migration mapping for the legacy Moroccan seed dataset (same city slots/order).
const legacyCitiesData = [
    { name: "Casablanca", code: "CAS" },
    { name: "Rabat", code: "RBA" },
    { name: "Marrakech", code: "MAR" }
];
const legacyZonesData = [
    ["Maarif", "CAS"], ["Anfa", "CAS"], ["Sidi Maarouf", "CAS"], ["Ain Sebaa", "CAS"],
    ["Agdal", "RBA"], ["Hassan", "RBA"], ["Hay Riad", "RBA"],
    ["Gueliz", "MAR"], ["Medina", "MAR"], ["Menara", "MAR"]
];

const demoUsers = [
    { name: "Dhouha Hamdi", email: "admin@bymap.local", role: "ADMIN" },
    { name: "Nama Moderator", email: "moderator@bymap.local", role: "MODERATOR" },
    { name: "Sara Member", email: "user@bymap.local", role: "USER" }
];

const makeUsers = () => [
    ...demoUsers,
    ...Array.from({ length: 47 }, (_, index) => ({
        name: `ByMap Member ${String(index + 1).padStart(2, "0")}`,
        email: `member${String(index + 1).padStart(2, "0")}@bymap.local`,
        role: "USER"
    }))
];

const publicationCityCounts = [70, 70, 60];
const reportCityCounts = [20, 20, 20];
const reportReasons = ["SPAM", "SCAM", "HATE_SPEECH", "OTHER"];

const stableId = (key) =>
    new mongoose.Types.ObjectId(crypto.createHash("sha256").update(key).digest("hex").slice(0, 24));

const dateDaysAgo = (days, offsetMinutes = 0) =>
    new Date(Date.now() - days * 24 * 60 * 60 * 1000 - offsetMinutes * 60 * 1000);

const indexForCount = (index, counts) => {
    let offset = 0;
    for (let slot = 0; slot < counts.length; slot += 1) {
        offset += counts[slot];
        if (index < offset) return slot;
    }
    throw new Error(`Index ${index} exceeds the configured total`);
};

const cityIndexForPublication = (index) => indexForCount(index, publicationCityCounts);
const cityIndexForReport = (index) => indexForCount(index, reportCityCounts);

module.exports = {
    citiesData,
    zonesData,
    legacyCitiesData,
    legacyZonesData,
    makeUsers,
    publicationCityCounts,
    reportCityCounts,
    reportReasons,
    stableId,
    dateDaysAgo,
    cityIndexForPublication,
    cityIndexForReport
};
