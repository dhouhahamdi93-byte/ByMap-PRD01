const jwt = require("jsonwebtoken");
const User = require("../models/User");

const publicUser = (user) => ({
    id: user._id,
    name: user.name,
    email: user.email,
    role: user.role
});

exports.login = async (req, res) => {
    const { email, password } = req.body || {};
    if (typeof email !== "string" || typeof password !== "string" ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length === 0) {
        return res.status(400).json({ message: "A valid email and password are required" });
    }
    if (!process.env.JWT_SECRET) {
        return res.status(503).json({ message: "Authentication is not configured" });
    }

    const user = await User.findOne({ email: email.trim().toLowerCase() }).select("+password");
    if (!user || user.isSuspended || !(await user.comparePassword(password))) {
        return res.status(401).json({ message: "Invalid email or password" });
    }

    const token = jwt.sign(
        { sub: user._id.toString(), role: user.role },
        process.env.JWT_SECRET,
        { expiresIn: process.env.JWT_EXPIRES_IN || "8h" }
    );
    res.json({ token, user: publicUser(user) });
};

exports.currentUser = (req, res) => {
    res.json({ user: publicUser(req.user) });
};
