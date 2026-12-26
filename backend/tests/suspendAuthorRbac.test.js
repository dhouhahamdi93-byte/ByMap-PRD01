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
const fixturesScript = path.join(__dirname, "fixtures.js");
const probeScript = path.join(__dirname, "rbacProbe.js");
const databaseName = "bymap_rbac_test";
const fixturePassword = "Password123!";

let mongo;
let apiProcess;
let apiUrl;
let processOutput = "";
let ids;

const pause = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));
const bearer = (token) => ({ Authorization: `Bearer ${token}` });
const reason = "Repeated severe policy violations";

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

async function runScript(script, args = []) {
    const result = await execFileAsync(process.execPath, [script, ...args], {
        cwd: backendRoot,
        env: { ...process.env, MONGO_URI: mongo.getUri(databaseName) }
    });
    return result.stdout.trim().split(/\r?\n/).at(-1);
}

const inspectUser = async (userId) => JSON.parse(await runScript(probeScript, [userId]));

const login = async (email) => {
    const response = await request(apiUrl)
        .post("/api/auth/login")
        .send({ email, password: fixturePassword });
    expect(response.status).toBe(200);
    return response.body.token;
};

beforeAll(async () => {
    mongo = await MongoMemoryServer.create({ binary: { version: "7.0.14" } });
    await runScript(fixturesScript);
    const port = await freePort();
    apiUrl = `http://127.0.0.1:${port}`;
    apiProcess = spawn(process.execPath, [path.join(backendRoot, "server.js")], {
        cwd: backendRoot,
        env: {
            ...process.env,
            MONGO_URI: mongo.getUri(databaseName),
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
    ids = JSON.parse(await runScript(fixturesScript));
});

afterAll(async () => {
    if (apiProcess && apiProcess.exitCode === null) {
        apiProcess.kill();
        await once(apiProcess, "exit");
    }
    if (mongo) await mongo.stop();
});

jest.setTimeout(30000);

describe("RBAC: Suspend Author", () => {
    it("ADMIN : autorise la suspension directe via POST /api/users/:id/suspend", async () => {
        const token = await login("admin@test.local");
        const response = await request(apiUrl)
            .post(`/api/users/${ids.memberId}/suspend`)
            .set(bearer(token))
            .send({ reason });
        expect(response.status).toBe(200);
        expect(response.body.data).toMatchObject({ id: ids.memberId, isSuspended: true });
        expect((await inspectUser(ids.memberId)).isSuspended).toBe(true);
    });

    it("ADMIN : autorise la décision SUSPEND_AUTHOR sur un signalement", async () => {
        const token = await login("admin@test.local");
        const response = await request(apiUrl)
            .post(`/api/reports/${ids.firstReportId}/decision`)
            .set(bearer(token))
            .send({ decision: "SUSPEND_AUTHOR", reason });
        expect(response.status).toBe(200);
        expect(response.body.data.decision).toBe("AUTHOR_SUSPENDED");
        expect((await inspectUser(ids.memberId)).isSuspended).toBe(true);
    });

    it("MODERATOR : reçoit 403 Forbidden sur POST /api/users/:id/suspend et le compte reste actif", async () => {
        const token = await login("moderator@test.local");
        const response = await request(apiUrl)
            .post(`/api/users/${ids.memberId}/suspend`)
            .set(bearer(token))
            .send({ reason });
        expect(response.status).toBe(403);
        expect(response.body.message).toBe("Insufficient permissions");
        expect((await inspectUser(ids.memberId)).isSuspended).toBe(false);
        const memberToken = await login("member@test.local");
        expect((await request(apiUrl).get("/api/auth/me").set(bearer(memberToken))).status).toBe(200);
    });

    it("MODERATOR : reçoit 403 Forbidden sur la décision SUSPEND_AUTHOR sans suspendre l'auteur", async () => {
        const token = await login("moderator@test.local");
        const response = await request(apiUrl)
            .post(`/api/reports/${ids.firstReportId}/decision`)
            .set(bearer(token))
            .send({ decision: "SUSPEND_AUTHOR", reason });
        expect(response.status).toBe(403);
        expect(response.body.message).toBe("Only administrators can suspend users");
        expect((await inspectUser(ids.memberId)).isSuspended).toBe(false);
        expect((await request(apiUrl)
            .get(`/api/reports/${ids.firstReportId}`)
            .set(bearer(token))).body.data.status).toBe("OPEN");
    });

    it("Non authentifié : reçoit 401 Unauthorized sur les deux voies de suspension", async () => {
        const direct = await request(apiUrl)
            .post(`/api/users/${ids.memberId}/suspend`)
            .send({ reason });
        expect(direct.status).toBe(401);
        expect(direct.body.message).toBe("Authentication required");

        const invalidToken = await request(apiUrl)
            .post(`/api/users/${ids.memberId}/suspend`)
            .set(bearer("invalid.jwt.token"))
            .send({ reason });
        expect(invalidToken.status).toBe(401);

        const decision = await request(apiUrl)
            .post(`/api/reports/${ids.firstReportId}/decision`)
            .send({ decision: "SUSPEND_AUTHOR", reason });
        expect(decision.status).toBe(401);

        expect((await inspectUser(ids.memberId)).isSuspended).toBe(false);
    });

    it("MODERATOR : conserve l'action DISMISS", async () => {
        const token = await login("moderator@test.local");
        const response = await request(apiUrl)
            .post(`/api/reports/${ids.firstReportId}/decision`)
            .set(bearer(token))
            .send({ decision: "DISMISS", reason: "Checked the post and found no violation" });
        expect(response.status).toBe(200);
        expect(response.body.data.decision).toBe("DISMISSED");
        expect(response.body.data.status).toBe("RESOLVED");
        expect((await inspectUser(ids.memberId)).isSuspended).toBe(false);
    });

    it("MODERATOR : conserve l'action REMOVE_PUBLICATION", async () => {
        const token = await login("moderator@test.local");
        const response = await request(apiUrl)
            .post(`/api/reports/${ids.firstReportId}/decision`)
            .set(bearer(token))
            .send({ decision: "REMOVE_PUBLICATION", reason: "Publication violates community rules" });
        expect(response.status).toBe(200);
        expect(response.body.data.publicationId.status).toBe("REMOVED");
        expect(response.body.data.decision).toBe("PUBLICATION_REMOVED");
        expect((await inspectUser(ids.memberId)).isSuspended).toBe(false);
    });

    it("MODERATOR : conserve l'action WARN_AUTHOR", async () => {
        const token = await login("moderator@test.local");
        const response = await request(apiUrl)
            .post(`/api/reports/${ids.firstReportId}/decision`)
            .set(bearer(token))
            .send({ decision: "WARN_AUTHOR", reason: "Formal warning for misleading content" });
        expect(response.status).toBe(200);
        expect(response.body.data.decision).toBe("AUTHOR_WARNED");
        expect((await inspectUser(ids.memberId)).warningCount).toBe(1);
        expect((await inspectUser(ids.memberId)).isSuspended).toBe(false);
    });
});
