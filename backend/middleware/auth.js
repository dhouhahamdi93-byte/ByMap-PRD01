const jwt = require("jsonwebtoken");
const User = require("../models/User");

const authenticate = async (req, res, next) => {
    const header = req.headers.authorization;
    const token = header?.startsWith("Bearer ") ? header.slice(7) : null;

    if (!token) {
        return res.status(401).json({ message: "Authentication required" });
    }
    if (!process.env.JWT_SECRET) {
        return res.status(503).json({ message: "Authentication is not configured" });
    }

    try {
        const payload = jwt.verify(token, process.env.JWT_SECRET);
        if (!payload || typeof payload !== "object" || typeof payload.sub !== "string") {
            return res.status(401).json({ message: "Invalid or expired token" });
        }
        const user = await User.findById(payload.sub).select("_id name email role isSuspended");
        if (!user) {
            return res.status(401).json({ message: "Invalid or expired token" });
        }
        if (user.isSuspended) {
            return res.status(403).json({ message: "This account is suspended" });
        }
        req.user = user;
        next();
    } catch (error) {
        if (error.name === "JsonWebTokenError" || error.name === "TokenExpiredError") {
            return res.status(401).json({ message: "Invalid or expired token" });
        }
        next(error);
    }
};

const authorize = (...roles) => (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
        return res.status(403).json({ message: "Insufficient permissions" });
    }
    next();
};

module.exports = { authenticate, authorize };
