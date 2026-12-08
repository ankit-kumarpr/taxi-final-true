const mongoose = require("mongoose");

const connectDB = async () => {
    try {
        await mongoose.connect(process.env.MONGOURL);
        console.log("✅ MongoDB database connected successfully.");
        try {
            const { seedFromDefaults } = require("../controllers/permission.controller");
            const upserted = await seedFromDefaults(null);
            if (upserted) {
                console.log(`✅ Permission catalog synced (${upserted} upserted/updated).`);
            }
        } catch (seedErr) {
            console.warn("Permission catalog sync skipped:", seedErr.message);
        }
    } catch (error) {
        console.error("❌ MongoDB connection error:", error.message);
        process.exit(1);
    }
};

module.exports = { connectDB };