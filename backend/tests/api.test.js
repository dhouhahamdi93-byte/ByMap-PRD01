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
const fixtureScript = path.join(__dirname, "fixtures.js");
const probeScript = path.join(__dirname, "seedProbe.js");
const seedScript = path.join(backendRoot, "seed", "seed.js");
let mongo;
let apiProcess;
let apiUrl;
let processOutput = "";
let ids;

const pause = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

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

async function runScript(script, databaseName, args = []) {
    const result = await execFileAsync(process.execPath, [script, ...args], {
        cwd: backendRoot,
        env: { ...process.env, MONGO_URI: mongo.getUri(databaseName) }
    });
    return result.stdout.trim().split(/\r?\n/).at(-1);
}

const login = async (email) => {
    const response = await request(apiUrl)
        .post("/api/auth/login")
        .send({ email, password: "Password123!" });
    return response.body.token;
};
const bearer = (token) => ({ Authorization: `Bearer ${token}` });

beforeAll(async () => {
    mongo = await MongoMemoryServer.create({ binary: { version: "7.0.14" } });
    const port = await freePort();
    apiUrl = `http://127.0.0.1:${port}`;
    apiProcess = spawn(process.execPath, [path.join(backendRoot, "server.js")], {
        cwd: backendRoot,
        env: {
            ...process.env,
            MONGO_URI: mongo.getUri("bymap_prd01_test"),
            JWT_SECRET: process.env.JWT_SECRET,
            PORT: String(port),
            FRONTEND_ORIGIN: "http://localhost:4200"
        },
        stdio: ["ignore", "pipe", "pipe"]
    });
    apiProcess.stdout.on("data", (chunk) => { processOutput += chunk.toString(); });
    apiProcess.stderr.on("data", (chunk) => { processOutput += chunk.toString(); });

    for (let attempt = 0; attempt < 100; attempt += 1) {
        if (apiProcess.exitCode !== null) {
            throw new Error(`Test API process exited unexpectedly: ${processOutput}`);
        }
        try {
            const response = await fetch(`${apiUrl}/`);
            if (response.ok) return;
        } catch {
            await pause(200);
        }
    }
    throw new Error(`Test API did not become ready: ${processOutput}`);
}, 600000);

beforeEach(async () => {
    ids = JSON.parse(await runScript(fixtureScript, "bymap_prd01_test"));
});

afterAll(async () => {
    if (apiProcess && apiProcess.exitCode === null) {
        apiProcess.kill();
        await once(apiProcess, "exit");
    }
    if (mongo) await mongo.stop();
});

jest.setTimeout(30000);

describe("authentication and authorization", () => {
    it("logs in with valid credentials without exposing password hashes", async () => {
        const response = await request(apiUrl)
            .post("/api/auth/login")
            .send({ email: "admin@test.local", password: "Password123!" });

        expect(response.status).toBe(200);
        expect(response.body.token).toEqual(expect.any(String));
        expect(response.body.user.role).toBe("ADMIN");
        expect(response.body.user.password).toBeUndefined();
    });

    it("rejects invalid login credentials", async () => {
        const response = await request(apiUrl)
            .post("/api/auth/login")
            .send({ email: "admin@test.local", password: "wrong-password" });
        expect(response.status).toBe(401);
    });

    it("denies protected routes without a token", async () => {
        expect((await request(apiUrl).get("/api/reports")).status).toBe(401);
    });

    it("does not allow moderators to suspend a user", async () => {
        const token = await login("moderator@test.local");
        const response = await request(apiUrl)
            .post(`/api/users/${ids.memberId}/suspend`)
            .set(bearer(token))
            .send({ reason: "Repeated harmful behavior" });
        expect(response.status).toBe(403);
    });

    it("does not allow regular users to access moderation reports", async () => {
        const token = await login("member@test.local");
        expect((await request(apiUrl).get("/api/reports").set(bearer(token))).status).toBe(403);
    });

    it("validates report filters and pagination", async () => {
        const token = await login("admin@test.local");
        const response = await request(apiUrl)
            .get(`/api/reports?status=OPEN&reason=SPAM&cityId=${ids.cityId}&page=1&limit=1&sort=oldest`)
            .set(bearer(token));
        expect(response.status).toBe(200);
        expect(response.body.data).toHaveLength(1);
        expect(response.body.pagination.total).toBe(1);
        expect((await request(apiUrl).get("/api/reports?page=0").set(bearer(token))).status).toBe(400);
    });

    it("requires a written reason for decisions", async () => {
        const token = await login("moderator@test.local");
        const response = await request(apiUrl)
            .post(`/api/reports/${ids.firstReportId}/decision`)
            .set(bearer(token))
            .send({ decision: "DISMISS", reason: "  " });
        expect(response.status).toBe(400);
        expect((await request(apiUrl).get(`/api/reports/${ids.firstReportId}`).set(bearer(token)))
            .body.data.status).toBe("OPEN");
    });
});

describe("moderation, audit, and statistics", () => {
    it("removes a publication and resolves all associated open reports", async () => {
        const token = await login("moderator@test.local");
        const response = await request(apiUrl)
            .post(`/api/reports/${ids.firstReportId}/decision`)
            .set(bearer(token))
            .send({ decision: "REMOVE_PUBLICATION", reason: "Violates the content policy" });
        expect(response.status).toBe(200);
        expect(response.body.data.publicationId.status).toBe("REMOVED");

        const relatedReports = await request(apiUrl)
            .get("/api/reports?status=RESOLVED&limit=100")
            .set(bearer(token));
        const affected = relatedReports.body.data.filter((report) =>
            report.publicationId._id === ids.publicationId
        );
        expect(affected).toHaveLength(2);
        expect(affected.every((report) =>
            report.decision === "PUBLICATION_REMOVED" &&
            report.processedBy._id === ids.moderatorId &&
            report.processedAt
        )).toBe(true);
    });

    it("allows only admins to read immutable audit logs", async () => {
        const moderatorToken = await login("moderator@test.local");
        const adminToken = await login("admin@test.local");
        await request(apiUrl)
            .post(`/api/reports/${ids.firstReportId}/decision`)
            .set(bearer(adminToken))
            .send({ decision: "DISMISS", reason: "No policy breach found" })
            .expect(200);

        expect((await request(apiUrl).get("/api/audit-logs").set(bearer(moderatorToken))).status).toBe(403);
        expect((await request(apiUrl).get("/api/audit-logs").set(bearer(adminToken))).body.data)
            .toHaveLength(1);
        expect((await request(apiUrl).patch("/api/audit-logs").set(bearer(adminToken))).status).toBe(404);
        expect((await request(apiUrl).delete("/api/audit-logs").set(bearer(adminToken))).status).toBe(404);

        const integrity = JSON.parse(await runScript(probeScript, "bymap_prd01_test", ["audit"]));
        expect(integrity.updateBlocked).toBe(true);
        expect(integrity.deleteBlocked).toBe(true);
    });

    it("allows admins to suspend publication authors with a reason", async () => {
        const token = await login("admin@test.local");
        const response = await request(apiUrl)
            .post(`/api/reports/${ids.firstReportId}/decision`)
            .set(bearer(token))
            .send({ decision: "SUSPEND_AUTHOR", reason: "Repeated severe policy violations" });
        expect(response.status).toBe(200);
        expect(response.body.data.decision).toBe("AUTHOR_SUSPENDED");
    });

    it("returns aggregated daily and city statistics to admins", async () => {
        const moderatorToken = await login("moderator@test.local");
        await request(apiUrl)
            .post(`/api/reports/${ids.firstReportId}/decision`)
            .set(bearer(moderatorToken))
            .send({ decision: "DISMISS", reason: "Reviewed and dismissed" })
            .expect(200);

        const adminToken = await login("admin@test.local");
        const response = await request(apiUrl).get("/api/stats").set(bearer(adminToken));
        expect(response.status).toBe(200);
        // 30 trailing UTC days plus the current UTC day, aligned to UTC midnight boundaries.
        const now = new Date();
        const dayMs = 24 * 60 * 60 * 1000;
        const endExclusive = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
        const startInclusive = endExclusive - 31 * dayMs;
        expect(response.body.data.daily).toHaveLength(31);
        expect(response.body.data.daily[0].date).toBe(new Date(startInclusive).toISOString().slice(0, 10));
        expect(response.body.data.daily.at(-1).date)
            .toBe(new Date(endExclusive - dayMs).toISOString().slice(0, 10));
        expect(response.body.data.daily.reduce((sum, day) => sum + day.received, 0)).toBe(2);
        expect(response.body.data.resolvedCount).toBe(1);
        expect(response.body.data.byCity).toEqual([{ city: "Test City", count: 2 }]);
        expect(response.body.data.receivedByCity).toEqual([{ city: "Test City", count: 2 }]);
        expect(response.body.data.resolvedByCity).toEqual([{ city: "Test City", count: 1 }]);
    });
});

describe("seed script", () => {
    it("creates the requested data without duplicates or overwriting decisions on rerun", async () => {
        const seedDatabase = "bymap_db";
        const runSeed = async () => {
            await execFileAsync(process.execPath, [seedScript], {
                cwd: backendRoot,
                env: { ...process.env, MONGO_URI: mongo.getUri(seedDatabase) }
            });
        };
        await runSeed();
        const first = JSON.parse(await runScript(probeScript, seedDatabase));
        expect(first.counts).toEqual([3, 10, 50, 200, 60]);
        expect(first.passwordHashed).toBe(true);

        const modified = await execFileAsync(process.execPath, [probeScript, "modify"], {
            cwd: backendRoot,
            env: { ...process.env, MONGO_URI: mongo.getUri(seedDatabase) }
        });
        expect(JSON.parse(modified.stdout.trim().split(/\r?\n/).at(-1)).changed).toBe(true);

        await runSeed();
        const second = JSON.parse(await runScript(probeScript, seedDatabase));
        expect(second.counts).toEqual([3, 10, 50, 200, 60]);
        expect(second.removedPublications).toBe(1);
        expect(second.resolvedReports).toBe(1);
    });
});
