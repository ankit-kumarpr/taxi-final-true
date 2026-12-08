require("dotenv").config();
const mongoose = require("mongoose");
const Lead = require("../models/Lead");

(async () => {
    const uri = process.env.MONGOURL || process.env.MONGODB_URI || process.env.MONGO_URI;
    if (!uri) throw new Error("Missing MONGOURL");
    await mongoose.connect(uri);
    const r = await Lead.updateMany({ status: "CONVERTED" }, { $set: { status: "NEW" } });
    console.log("Updated leads:", r.modifiedCount ?? r.nModified ?? r);
    await mongoose.disconnect();
})().catch((e) => {
    console.error(e);
    process.exit(1);
});
