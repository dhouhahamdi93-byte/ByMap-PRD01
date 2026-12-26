process.env.JWT_SECRET = "test-only-secret-not-used-outside-this-suite";

const path = require("node:path");
const net = require("node:net");
const { spawn, execFile } = require("node:child_process");
const { promisify } = require("node:util");
const { once } = require("node:events");
const request = require("supertest");
const { MongoMemoryServer } = require("mongodb-memory-server");

const execFileAsync = promisify(execFile);
const backendRoot = path.join(__dirname, "..");
const seedScript = path.join(backendRoot, "seed", "seed.js");
const migrateScript = path.join(backendRoot, "seed", "migrateTunisia.js");
const probeScript = path.join(__dirname, "tunisiaProbe.js");
const demoPassword = "SeedTestPass2027!";

let mongo;
let apiProcess;
let apiUrl;
let processOutput = "";
let snapshot;
let tokens = {};

const pause = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));
const bearer = (token) => ({ Authorization: `Bearer ${token}` });

async function freePort() {
    const server = net.createServer();
    await new Promise((resolve, reject) => {
        server.once("error", reject);
        server.listen(0, "127.0.0.1", resolve);
    });
    const { port } = server.address();
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    return port;
}

async function runScript(script, uri, args = []) {
    const result = await execFileAsync(process.execPath, [script, ...args], {
        cwd: backendRoot,
        env: { ...process.env, MONGO_URI: uri, SEED_DEMO_PASSWORD: demoPassword },
        maxBuffer: 4 * 1024 * 1024
    });
    return result.stdout.trim().split(/\r?\n/).at(-1);
}

const probe = async (uri, mode) => JSON.parse(await runScript(probeScript, uri, mode ? [mode] : []));

async function login(email, url = apiUrl) {
    const response = await request(url)
        .post("/api/auth/login")
        .send({ email, password: demoPassword });
    expect(response.status).toBe(200);
    return response.body.token;
}

async function startApi(uri) {
    const port = await freePort();
    const url = `http://127.0.0.1:${port}`;
    const child = spawn(process.execPath, [path.join(backendRoot, "server.js")], {
        cwd: backendRoot,
        env: {
            ...process.env,
            MONGO_URI: uri,
            JWT_SECRET: process.env.JWT_SECRET,
            PORT: String(port),
            FRONTEND_ORIGIN: "http://localhost:4200"
        },
        stdio: ["ignore", "pipe", "pipe"]
    });
    let output = "";
    child.stdout.on("data", (chunk) => { output += chunk.toString(); processOutput += chunk.toString(); });
    child.stderr.on("data", (chunk) => { output += chunk.toString(); processOutput += chunk.toString(); });
    for (let attempt = 0; attempt < 100; attempt += 1) {
        if (child.exitCode !== null) throw new Error(`Test API exited: ${output}`);
        try {
            const response = await fetch(`${url}/`);
            if (response.ok) return { child, url };
        } catch {
            await pause(200);
        }
    }
    throw new Error(`Test API did not become ready: ${output}`);
}

async function stopApi(child) {
    if (child && child.exitCode === null) {
        child.kill();
        await once(child, "exit");
    }
}

beforeAll(async () => {
    mongo = await MongoMemoryServer.create({ binary: { version: "7.0.14" } });
    const uri = mongo.getUri("bymap_db");
    await runScript(seedScript, uri);
    const started = await startApi(uri);
    apiProcess = started.child;
    apiUrl = started.url;
    snapshot = await probe(uri);
    tokens = {
        admin: await login("admin@bymap.local"),
        moderator: await login("moderator@bymap.local"),
        user: await login("user@bymap.local")
    };
}, 600000);

afterAll(async () => {
    await stopApi(apiProcess);
    if (mongo) await mongo.stop();
});

jest.setTimeout(60000);

describe("Tunisian seed dataset", () => {
    it("seeds exactly three Tunisian cities with unique IDs", async () => {
        expect(snapshot.cities).toHaveLength(3);
        expect(snapshot.cities.map((city) => city.name)).toEqual(["Sfax", "Sidi Bouzid", "Tunis"]);
        expect(snapshot.cities.map((city) => city.code)).toEqual(["SFA", "SBZ", "TUN"]);
        expect(new Set(snapshot.cities.map((city) => city._id)).size).toBe(3);

        const apiCities = await request(apiUrl).get("/api/cities").set(bearer(tokens.admin));
        expect(apiCities.status).toBe(200);
        expect(apiCities.body.data.map((city) => city.name)).toEqual(["Sfax", "Sidi Bouzid", "Tunis"]);
    });

    it("seeds 10 zones referencing the correct cities", () => {
        expect(snapshot.zones).toHaveLength(10);
        const cityById = new Map(snapshot.cities.map((city) => [city._id, city.name]));
        const byCity = new Map(snapshot.cities.map((city) => [city.name, []]));
        for (const zone of snapshot.zones) {
            const cityName = cityById.get(zone.cityId);
            expect(cityName).toBeDefined();
            byCity.get(cityName).push(zone.name);
        }
        expect(byCity.get("Tunis").sort()).toEqual(["Centre Ville", "El Menzah", "La Marsa", "Le Bardo"]);
        expect(byCity.get("Sfax").sort()).toEqual(["Centre Ville", "Sakiet Eddaier", "Sakiet Ezzit"]);
        expect(byCity.get("Sidi Bouzid").sort()).toEqual(["Centre Ville", "Jelma", "Regueb"]);
    });

    it("seeds 200 publications with valid city-zone-author relationships (70/70/60)", () => {
        expect(snapshot.publications).toHaveLength(200);
        const cityById = new Map(snapshot.cities.map((city) => [city._id, city.name]));
        const zoneById = new Map(snapshot.zones.map((zone) => [zone._id, zone]));
        const userIds = new Set(snapshot.userIds);
        const counts = { Tunis: 0, Sfax: 0, "Sidi Bouzid": 0 };

        for (const publication of snapshot.publications) {
            const cityName = cityById.get(publication.cityId);
            expect(cityName).toBeDefined();
            counts[cityName] += 1;
            const zone = zoneById.get(publication.zoneId);
            expect(zone).toBeDefined();
            expect(zone.cityId).toBe(publication.cityId);
            expect(userIds.has(publication.authorId)).toBe(true);
            expect(["PUBLISHED", "REMOVED"]).toContain(publication.status);
        }
        expect(counts).toEqual({ Tunis: 70, Sfax: 70, "Sidi Bouzid": 60 });
    });

    it("seeds 60 reports distributed equally with valid references and 30-day dates", () => {
        expect(snapshot.reports).toHaveLength(60);
        const cityById = new Map(snapshot.cities.map((city) => [city._id, city.name]));
        const publicationById = new Map(snapshot.publications.map((p) => [p._id, p]));
        const userIds = new Set(snapshot.userIds);
        const counts = { Tunis: 0, Sfax: 0, "Sidi Bouzid": 0 };
        const reasons = {};

        for (const report of snapshot.reports) {
            const publication = publicationById.get(report.publicationId);
            expect(publication).toBeDefined();
            expect(report.cityId).toBe(publication.cityId);
            expect(userIds.has(report.reporterId)).toBe(true);
            expect(["SPAM", "SCAM", "HATE_SPEECH", "OTHER"]).toContain(report.reason);
            expect(["OPEN", "RESOLVED"]).toContain(report.status);
            counts[cityById.get(report.cityId)] += 1;
            reasons[report.reason] = (reasons[report.reason] || 0) + 1;
        }
        expect(counts).toEqual({ Tunis: 20, Sfax: 20, "Sidi Bouzid": 20 });
        expect(reasons).toEqual({ SPAM: 15, SCAM: 15, HATE_SPEECH: 15, OTHER: 15 });
        const days = new Set(snapshot.reports.map((report) => report.createdAt.slice(0, 10)));
        expect(days.size).toBeGreaterThanOrEqual(28);
    });

    it("seeds the Admin account with display name Dhouha Hamdi", async () => {
        const response = await request(apiUrl).get("/api/auth/me").set(bearer(tokens.admin));
        expect(response.status).toBe(200);
        expect(response.body.user).toMatchObject({
            name: "Dhouha Hamdi",
            email: "admin@bymap.local",
            role: "ADMIN"
        });
    });

    it("is repeatable without duplicates or changing demo account password hashes", async () => {
        const uri = mongo.getUri("bymap_db");
        await runScript(seedScript, uri);
        const after = await probe(uri);
        expect([
            after.cities.length, after.zones.length, after.userIds.length,
            after.publications.length, after.reports.length
        ]).toEqual([3, 10, 50, 200, 60]);
        expect(after.adminPasswordHash).toBe(snapshot.adminPasswordHash);
    });
});

describe("Reports API city filtering", () => {
    it.each([
        ["Tunis", "TUN"],
        ["Sfax", "SFA"],
        ["Sidi Bouzid", "SBZ"]
    ])("filters reports by %s using its actual cityId", async (name, code) => {
        const city = snapshot.cities.find((item) => item.code === code);
        const response = await request(apiUrl)
            .get(`/api/reports?cityId=${city._id}&limit=100`)
            .set(bearer(tokens.admin));
        expect(response.status).toBe(200);
        expect(response.body.pagination.total).toBe(20);
        expect(response.body.data).toHaveLength(20);
        expect(response.body.data.every((report) =>
            report.cityId._id === city._id &&
            report.cityId.name === name &&
            report.publicationId.cityId._id === city._id
        )).toBe(true);
        const alias = await request(apiUrl)
            .get(`/api/reports?city=${city._id}&limit=100`)
            .set(bearer(tokens.moderator));
        expect(alias.body.pagination.total).toBe(20);
    });

    it("combines city, status and reason filters with pagination and sorting", async () => {
        const tunis = snapshot.cities.find((city) => city.code === "TUN");
        const base = `/api/reports?cityId=${tunis._id}&status=OPEN&reason=SPAM`;
        const all = await request(apiUrl).get(`${base}&limit=100`).set(bearer(tokens.admin));
        expect(all.status).toBe(200);
        expect(all.body.pagination.total).toBe(5);
        expect(all.body.data.every((report) =>
            report.cityId._id === tunis._id &&
            report.status === "OPEN" &&
            report.reason === "SPAM"
        )).toBe(true);

        const paged = await request(apiUrl).get(`${base}&page=1&limit=2&sort=oldest`)
            .set(bearer(tokens.admin));
        expect(paged.body.data).toHaveLength(2);
        expect(paged.body.pagination.pages).toBe(3);
        const dates = paged.body.data.map((report) => new Date(report.createdAt).getTime());
        expect(dates).toEqual([...dates].sort((a, b) => a - b));

        const newest = await request(apiUrl).get(`${base}&page=1&limit=2&sort=newest`)
            .set(bearer(tokens.admin));
        const newestDates = newest.body.data.map((report) => new Date(report.createdAt).getTime());
        expect(newestDates).toEqual([...newestDates].sort((a, b) => b - a));
    });

    it("displays all reports in the default queue", async () => {
        const response = await request(apiUrl).get("/api/reports?limit=100").set(bearer(tokens.admin));
        expect(response.status).toBe(200);
        expect(response.body.pagination.total).toBe(60);
        expect(response.body.data).toHaveLength(60);
    });
});

describe("Statistics", () => {
    it("returns 20 reports for each Tunisian city from database records", async () => {
        const response = await request(apiUrl).get("/api/stats").set(bearer(tokens.admin));
        expect(response.status).toBe(200);
        expect(response.body.data.byCity).toEqual([
            { city: "Sfax", count: 20 },
            { city: "Sidi Bouzid", count: 20 },
            { city: "Tunis", count: 20 }
        ]);
        expect(response.body.data.receivedByCity).toEqual([
            { city: "Sfax", count: 20 },
            { city: "Sidi Bouzid", count: 20 },
            { city: "Tunis", count: 20 }
        ]);
        expect(response.body.data.resolvedByCity).toEqual([
            { city: "Sfax", count: 0 },
            { city: "Sidi Bouzid", count: 0 },
            { city: "Tunis", count: 0 }
        ]);
        // The "Reports received" KPI is the sum of the daily buckets, so both must
        // cover the same explicit UTC range (30 trailing days plus the current day).
        const now = new Date();
        const dayMs = 24 * 60 * 60 * 1000;
        const endExclusive = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
        const startInclusive = endExclusive - 31 * dayMs;
        expect(response.body.data.daily).toHaveLength(31);
        expect(response.body.data.daily[0].date).toBe(new Date(startInclusive).toISOString().slice(0, 10));
        expect(response.body.data.daily.at(-1).date)
            .toBe(new Date(endExclusive - dayMs).toISOString().slice(0, 10));
        expect(response.body.data.resolvedCount).toBe(0);
        expect(response.body.data.averageProcessingTimeMs).toBe(0);

        const expectedReceived = snapshot.reports.filter((report) => {
            const time = new Date(report.createdAt).getTime();
            return time >= startInclusive && time < endExclusive;
        }).length;
        expect(response.body.data.daily.reduce((sum, day) => sum + day.received, 0))
            .toBe(expectedReceived);
        expect(expectedReceived).toBe(snapshot.reports.length);
    });

    it("updates resolved and average processing time statistics after a real decision", async () => {
        const report = snapshot.reports[0];
        const decision = await request(apiUrl)
            .post(`/api/reports/${report._id}/decision`)
            .set(bearer(tokens.moderator))
            .send({ decision: "DISMISS", reason: "Checked the post and found no violation" });
        expect(decision.status).toBe(200);

        const response = await request(apiUrl).get("/api/stats").set(bearer(tokens.admin));
        expect(response.status).toBe(200);
        expect(response.body.data.resolvedCount).toBe(1);
        expect(response.body.data.daily.reduce((sum, day) => sum + day.resolved, 0)).toBe(1);
        const expectedMs = new Date(decision.body.data.processedAt).getTime() -
            new Date(report.createdAt).getTime();
        expect(response.body.data.averageProcessingTimeMs).toBeGreaterThan(0);
        expect(Math.abs(response.body.data.averageProcessingTimeMs - expectedMs)).toBeLessThan(2000);
        expect(response.body.data.byCity).toEqual([
            { city: "Sfax", count: 20 },
            { city: "Sidi Bouzid", count: 20 },
            { city: "Tunis", count: 20 }
        ]);
        expect(response.body.data.receivedByCity).toEqual([
            { city: "Sfax", count: 20 },
            { city: "Sidi Bouzid", count: 20 },
            { city: "Tunis", count: 20 }
        ]);
        const resolvedCityName = snapshot.cities.find((city) => city._id === report.cityId).name;
        expect(response.body.data.resolvedByCity).toEqual(
            ["Sfax", "Sidi Bouzid", "Tunis"].sort().map((city) => ({
                city,
                count: city === resolvedCityName ? 1 : 0
            }))
        );
        expect(response.body.data.resolvedByCity.reduce((sum, city) => sum + city.count, 0))
            .toBe(response.body.data.resolvedCount);
    });
});

describe("Audit log and authorization", () => {
    it("records real audit entries for each moderation decision with actor, target, reason and timestamp", async () => {
        const before = await probe(mongo.getUri("bymap_db"));
        const reports = snapshot.reports.slice(1, 5);

        const dismiss = await request(apiUrl)
            .post(`/api/reports/${reports[0]._id}/decision`)
            .set(bearer(tokens.moderator))
            .send({ decision: "DISMISS", reason: "No policy breach found" });
        expect(dismiss.status).toBe(200);

        const remove = await request(apiUrl)
            .post(`/api/reports/${reports[1]._id}/decision`)
            .set(bearer(tokens.moderator))
            .send({ decision: "REMOVE_PUBLICATION", reason: "Publication violates community rules" });
        expect(remove.status).toBe(200);

        const warn = await request(apiUrl)
            .post(`/api/reports/${reports[2]._id}/decision`)
            .set(bearer(tokens.moderator))
            .send({ decision: "WARN_AUTHOR", reason: "Formal warning for misleading content" });
        expect(warn.status).toBe(200);

        const suspend = await request(apiUrl)
            .post(`/api/reports/${reports[3]._id}/decision`)
            .set(bearer(tokens.admin))
            .send({ decision: "SUSPEND_AUTHOR", reason: "Repeated severe policy violations" });
        expect(suspend.status).toBe(200);

        const targetUser = await request(apiUrl).get("/api/auth/me").set(bearer(tokens.user));
        expect(targetUser.status).toBe(200);
        const directSuspend = await request(apiUrl)
            .post(`/api/users/${targetUser.body.user.id}/suspend`)
            .set(bearer(tokens.admin))
            .send({ reason: "Account used for coordinated spam" });
        expect(directSuspend.status).toBe(200);

        const logs = await request(apiUrl).get("/api/audit-logs?limit=100").set(bearer(tokens.admin));
        expect(logs.status).toBe(200);
        expect(logs.body.pagination.total).toBe(before.auditCount + 5);
        const entries = logs.body.data;
        expect(entries.map((entry) => entry.action)).toEqual(expect.arrayContaining([
            "REPORT_DISMISSED", "PUBLICATION_REMOVED", "AUTHOR_WARNED", "AUTHOR_SUSPENDED"
        ]));
        expect(entries.every((entry) =>
            entry.reason && entry.reason.length >= 5 &&
            entry.actorId?.name && entry.actorId?.role &&
            entry.targetType && entry.targetId && entry.createdAt
        )).toBe(true);

        const dismissed = entries.find((entry) => entry.action === "REPORT_DISMISSED");
        expect(dismissed.targetType).toBe("REPORT");
        expect(dismissed.targetId).toBe(reports[0]._id);
        expect(dismissed.reason).toBe("No policy breach found");
        expect(dismissed.actorId.role).toBe("MODERATOR");

        const removed = entries.find((entry) => entry.action === "PUBLICATION_REMOVED");
        expect(removed.targetType).toBe("PUBLICATION");
        expect(removed.targetId).toBe(reports[1].publicationId);

        const warned = entries.find((entry) => entry.action === "AUTHOR_WARNED");
        expect(warned.targetType).toBe("USER");
        expect(warned.reason).toBe("Formal warning for misleading content");

        const suspended = entries.filter((entry) => entry.action === "AUTHOR_SUSPENDED");
        expect(suspended).toHaveLength(2);
        expect(suspended.some((entry) => entry.targetId === targetUser.body.user.id)).toBe(true);
        expect(suspended.every((entry) => entry.actorId.role === "ADMIN")).toBe(true);

        const integrity = await probe(mongo.getUri("bymap_db"), "audit");
        expect(integrity.updateBlocked).toBe(true);
        expect(integrity.deleteBlocked).toBe(true);
    });

    it("denies unauthorized users access to admin-only endpoints", async () => {
        const openReport = snapshot.reports[10];
        const targetUser = snapshot.userIds[10];

        expect((await request(apiUrl).get("/api/stats")).status).toBe(401);
        expect((await request(apiUrl).get("/api/audit-logs")).status).toBe(401);
        expect((await request(apiUrl).get("/api/stats").set(bearer(tokens.user))).status).toBe(403);
        expect((await request(apiUrl).get("/api/audit-logs").set(bearer(tokens.user))).status).toBe(403);
        expect((await request(apiUrl)
            .post(`/api/users/${targetUser}/suspend`)
            .set(bearer(tokens.user))
            .send({ reason: "Unauthorized suspension attempt" })).status).toBe(403);

        expect((await request(apiUrl).get("/api/stats").set(bearer(tokens.moderator))).status).toBe(403);
        expect((await request(apiUrl).get("/api/audit-logs").set(bearer(tokens.moderator))).status).toBe(403);
        expect((await request(apiUrl)
            .post(`/api/users/${targetUser}/suspend`)
            .set(bearer(tokens.moderator))
            .send({ reason: "Unauthorized suspension attempt" })).status).toBe(403);
        expect((await request(apiUrl)
            .post(`/api/reports/${openReport._id}/decision`)
            .set(bearer(tokens.moderator))
            .send({ decision: "SUSPEND_AUTHOR", reason: "Moderators cannot suspend authors" })).status).toBe(403);
    });
});

describe("Safe in-place migration of a legacy Moroccan dataset", () => {
    it("converts legacy cities, zones, publications and reports without deleting records or changing passwords", async () => {
        const legacyMongo = await MongoMemoryServer.create({ binary: { version: "7.0.14" } });
        const legacyUri = legacyMongo.getUri("bymap_db");
        try {
            await runScript(seedScript, legacyUri);
            const before = await probe(legacyUri);
            expect(await runScript(probeScript, legacyUri, ["make-legacy"]))
                .toBe(JSON.stringify({ converted: true }));

            await runScript(migrateScript, legacyUri);
            const after = await probe(legacyUri);

            expect(after.cities.map((city) => city.name)).toEqual(["Sfax", "Sidi Bouzid", "Tunis"]);
            expect(after.zones).toHaveLength(10);
            expect(after.userIds).toHaveLength(50);
            expect(after.publications).toHaveLength(200);
            expect(after.reports).toHaveLength(60);
            expect(after.auditCount).toBe(0);
            expect(after.adminPasswordHash).toBe(before.adminPasswordHash);

            const cityById = new Map(after.cities.map((city) => [city._id, city.name]));
            const zoneById = new Map(after.zones.map((zone) => [zone._id, zone]));
            const publicationById = new Map(after.publications.map((p) => [p._id, p]));
            const pubCounts = { Tunis: 0, Sfax: 0, "Sidi Bouzid": 0 };
            const reportCounts = { Tunis: 0, Sfax: 0, "Sidi Bouzid": 0 };
            for (const p of after.publications) {
                pubCounts[cityById.get(p.cityId)] += 1;
                expect(zoneById.get(p.zoneId).cityId).toBe(p.cityId);
            }
            for (const report of after.reports) {
                reportCounts[cityById.get(report.cityId)] += 1;
                expect(report.cityId).toBe(publicationById.get(report.publicationId).cityId);
                expect(after.userIds).toContain(report.reporterId);
            }
            expect(pubCounts).toEqual({ Tunis: 70, Sfax: 70, "Sidi Bouzid": 60 });
            expect(reportCounts).toEqual({ Tunis: 20, Sfax: 20, "Sidi Bouzid": 20 });
        } finally {
            await legacyMongo.stop();
        }
    });
});
