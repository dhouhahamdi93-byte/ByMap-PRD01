const express = require("express");
const dotenv = require("dotenv");
const connectDB = require("./config/database");

dotenv.config({ quiet: true });

const app = express();

app.use(express.json({ limit: "64kb" }));

app.get("/", (req, res) => {
    res.json({ message: "ByMap moderation API" });
});

const allowedOrigins = (process.env.FRONTEND_ORIGIN || "http://localhost:4200")
    .split(",")
    .map((origin) => origin.trim());

app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin && allowedOrigins.includes(origin)) {
        res.setHeader("Access-Control-Allow-Origin", origin);
        res.setHeader("Vary", "Origin");
        res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type");
        res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    }
    if (req.method === "OPTIONS") {
        return res.sendStatus(204);
    }
    next();
});

app.use("/api/auth", require("./routes/auth"));
app.use("/api/reports", require("./routes/reports"));
app.use("/api/audit-logs", require("./routes/auditLogs"));
app.use("/api/stats", require("./routes/statistics"));
app.use("/api/cities", require("./routes/cities"));
app.use("/api/users", require("./routes/users"));

app.use((req, res) => {
    res.status(404).json({ message: "Route not found" });
});

app.use((error, req, res, next) => {
    if (res.headersSent) {
        return next(error);
    }

    if (error.name === "ValidationError" || error.name === "CastError") {
        return res.status(400).json({ message: "Invalid request data" });
    }
    if (error.code === 11000) {
        return res.status(409).json({ message: "A record with this value already exists" });
    }
    if (error.status === 400 || error.statusCode === 400) {
        return res.status(400).json({ message: "Malformed JSON request body" });
    }

    console.error(error);
    res.status(500).json({ message: "Internal server error" });
});

const startServer = async () => {
    await connectDB();

    const port = process.env.PORT || 5000;
    app.listen(port, () => {
        console.log(`Server running on port ${port}`);
    });
};

if (require.main === module) {
    startServer().catch((error) => {
        console.error("Server startup failed:", error.message);
        process.exit(1);
    });
}

module.exports = app;