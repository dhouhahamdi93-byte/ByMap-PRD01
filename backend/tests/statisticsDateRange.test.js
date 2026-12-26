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
const fixtureScript = path.join(__dirname, "statisticsBoundaryFixture.js");
const databaseName = "bymap_stats_range_test";

let mongo;
let apiProcess;
let apiUrl;
let processOutput = "";
let token;

const DAY_MS = 24 * 60 * 60 * 1000;
const pause = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));
const bearer = (value) => ({ Authorization: `Bearer ${value}` });
const utcDayKey = (iso) => new Date(iso).toISOString().slice(0, 10);
const inRange = (iso, range) => {
    const time = new Date(iso).getTime();
    return time >= Date.parse(range.startInclusive) && time < Date.parse(range.endExclusive);
};

function expectedBuckets(specs, timestampField, range) {
    const counts = new Map();
    for (const spec of specs) {
        const timestamp = spec[timestampField];
        if (timestamp && inRange(timestamp, range)) {
            const key = utcDayKey(timestamp);
            counts.set(key, (counts.get(key) || 0) + 1);
        }
    }
    return counts;
}

function expectedCityCounts(specs, timestampField, range, cityNames, activeCityName, status = null) {
    const counts = new Map(cityNames.map((name) => [name, 0]));
    for (const spec of specs) {
        if (status && spec.status !== status) continue;
        const timestamp = spec[timestampField];
        if (timestamp && inRange(timestamp, range)) {
            counts.set(activeCityName, (counts.get(activeCityName) || 0) + 1);
        }
    }
    return [...cityNames].sort().map((city) => ({ city, count: counts.get(city) || 0 }));
}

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

async function loadFixture(scenario) {
    const nowIso = new Date().toISOString();
    const result = await execFileAsync(process.execPath, [fixtureScript, scenario, nowIso], {
        cwd: backendRoot,
        env: { ...process.env, MONGO_URI: mongo.getUri(databaseName) },
        maxBuffer: 4 * 1024 * 1024
    });
    return JSON.parse(result.stdout.trim().split(/\r?\n/).at(-1));
}

beforeAll(async () => {
    mongo = await MongoMemoryServer.create({ binary: { version: "7.0.14" } });
    await loadFixture("boundary");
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
            if (response.ok) break;
        } catch {
            await pause(200);
        }
    }
    const auth = await request(apiUrl)
        .post("/api/auth/login")
        .send({ email: "admin@range-test.local", password: "Password123!" });
    expect(auth.status).toBe(200);
    token = auth.body.token;
}, 600000);

afterAll(async () => {
    if (apiProcess && apiProcess.exitCode === null) {
        apiProcess.kill();
        await once(apiProcess, "exit");
    }
    if (mongo) await mongo.stop();
});

jest.setTimeout(60000);

describe("Statistics UTC date range (30 trailing days plus current day)", () => {
    async function fetchStats(fixture) {
        const response = await request(apiUrl).get("/api/stats").set(bearer(token));
        expect(response.status).toBe(200);
        const { daily, resolvedCount, receivedByCity, resolvedByCity } = response.body.data;
        expect(daily).toHaveLength(fixture.dayCount);
        expect(daily[0].date).toBe(utcDayKey(fixture.startInclusive));
        expect(daily.at(-1).date).toBe(utcDayKey(Date.parse(fixture.endExclusive) - DAY_MS));
        for (let index = 1; index < daily.length; index += 1) {
            expect(Date.parse(`${daily[index].date}T00:00:00.000Z`) -
                Date.parse(`${daily[index - 1].date}T00:00:00.000Z`)).toBe(DAY_MS);
        }
        const expectedReceived = expectedBuckets(fixture.specs, "createdAt", fixture);
        const expectedResolved = expectedBuckets(
            fixture.specs.filter((spec) => spec.status === "RESOLVED"),
            "processedAt",
            fixture
        );
        for (const day of daily) {
            expect(day.received).toBe(expectedReceived.get(day.date) || 0);
            expect(day.resolved).toBe(expectedResolved.get(day.date) || 0);
        }
        expect(daily.reduce((sum, day) => sum + day.received, 0))
            .toBe([...expectedReceived.values()].reduce((sum, count) => sum + count, 0));
        expect(resolvedCount)
            .toBe(fixture.specs.filter((spec) => spec.status === "RESOLVED").length);
        const cityNames = [fixture.cityName, fixture.quietCityName];
        expect(receivedByCity).toEqual(
            expectedCityCounts(fixture.specs, "createdAt", fixture, cityNames, fixture.cityName)
        );
        expect(resolvedByCity).toEqual(
            expectedCityCounts(fixture.specs, "processedAt", fixture, cityNames, fixture.cityName, "RESOLVED")
        );
        return response.body.data;
    }

    it("applies explicit inclusive start and exclusive end boundaries for received and resolved reports", async () => {
        const fixture = await loadFixture("boundary");
        await fetchStats(fixture);

        const beforeStart = fixture.specs.find((spec) => spec.label === "received-before-start");
        const atStart = fixture.specs.find((spec) => spec.label === "received-at-start");
        const atEndMinus1 = fixture.specs.find((spec) => spec.label === "received-at-end-minus-1ms");
        const atEnd = fixture.specs.find((spec) => spec.label === "received-at-end");
        expect(Date.parse(atStart.createdAt) - Date.parse(beforeStart.createdAt)).toBe(1);
        expect(Date.parse(atEnd.createdAt) - Date.parse(atEndMinus1.createdAt)).toBe(1);
        expect(inRange(beforeStart.createdAt, fixture)).toBe(false);
        expect(inRange(atStart.createdAt, fixture)).toBe(true);
        expect(inRange(atEndMinus1.createdAt, fixture)).toBe(true);
        expect(inRange(atEnd.createdAt, fixture)).toBe(false);
    });

    it("covers every day of the full range and excludes out-of-range reports", async () => {
        const fixture = await loadFixture("full-range");
        const { daily } = await fetchStats(fixture);

        const receivedDays = daily.filter((day) => day.received > 0).map((day) => day.date);
        expect(receivedDays).toEqual(daily.map((day) => day.date));
        expect(fixture.specs.filter((spec) => !inRange(spec.createdAt, fixture)).length).toBeGreaterThan(0);
    });

    it("applies processedAt boundaries to resolvedByCity and reports zero for cities without resolutions", async () => {
        const fixture = await loadFixture("boundary");
        const { receivedByCity, resolvedByCity } = await fetchStats(fixture);
        const resolvedInRange = fixture.specs
            .filter((spec) => spec.status === "RESOLVED" && inRange(spec.processedAt, fixture))
            .map((spec) => spec.label);
        expect(resolvedInRange).toEqual(["resolved-at-start", "resolved-at-end-minus-1ms"]);

        expect(receivedByCity.find((item) => item.city === fixture.quietCityName)).toEqual({
            city: fixture.quietCityName,
            count: 0
        });
        expect(resolvedByCity.find((item) => item.city === fixture.quietCityName)).toEqual({
            city: fixture.quietCityName,
            count: 0
        });
        expect(resolvedByCity.find((item) => item.city === fixture.cityName)).toEqual({
            city: fixture.cityName,
            count: resolvedInRange.length
        });
        expect(resolvedByCity.reduce((sum, item) => sum + item.count, 0))
            .toBe(fixture.specs.filter((spec) => spec.status === "RESOLVED" && inRange(spec.processedAt, fixture)).length);
    });
});
