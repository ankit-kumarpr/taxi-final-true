require("dotenv").config();
const crypto = require("crypto");
const mongoose = require("mongoose");
const Vendor = require("../models/Vendor");

const makeVendorCode = () => `vnd_${crypto.randomBytes(10).toString("hex")}`;

(async () => {
    await mongoose.connect(process.env.MONGOURL);
    const missing = await Vendor.find({
        $or: [{ code: { $exists: false } }, { code: null }, { code: "" }],
    }).select("_id name");

    console.log(`Found ${missing.length} vendors without code`);
    for (const row of missing) {
        const code = makeVendorCode();
        await Vendor.collection.updateOne({ _id: row._id }, { $set: { code } });
        console.log(`✓ ${row.name} → ${code}`);
    }

    const rows = await Vendor.find({}).select("name code").lean();
    console.log(JSON.stringify(rows, null, 2));
    await mongoose.disconnect();
})().catch((e) => {
    console.error(e);
    process.exit(1);
});
