require("dotenv").config({ quiet: true });
const mongoose = require("mongoose");
const connectDB = require("../config/database");
const User = require("../models/User");

async function inspectUser() {
    const userId = process.argv[2];
    await connectDB();
    try {
        const user = await User.findById(userId).lean();
        if (!user) throw new Error("User not found");
        console.log(JSON.stringify({
            role: user.role,
            isSuspended: user.isSuspended,
            warningCount: user.warnings.length
        }));
    } finally {
        await mongoose.disconnect();
    }
}

inspectUser().catch((error) => {
    console.error(error);
    process.exitCode = 1;
});
