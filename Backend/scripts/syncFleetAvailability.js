/* One-off: mark drivers/vehicles on active bookings as BUSY, others FREE */
require("dotenv").config({ path: require("path").join(__dirname, "..", ".env") });
const mongoose = require("mongoose");
const Driver = require("../models/Driver");
const Vehicle = require("../models/Vehicle");
const Booking = require("../models/Booking");

(async () => {
    await mongoose.connect(process.env.MONGOURL);
    const active = await Booking.find({
        assignmentStatus: "ASSIGNED",
        status: { $nin: ["COMPLETED", "CANCELLED"] },
        tripStatus: { $ne: "COMPLETED" },
    }).select("driver vehicle");

    const driverIds = [
        ...new Set(active.map((b) => String(b.driver || "")).filter(Boolean)),
    ];
    const vehicleIds = [
        ...new Set(active.map((b) => String(b.vehicle || "")).filter(Boolean)),
    ];

    const dBusy = driverIds.length
        ? await Driver.updateMany(
              { _id: { $in: driverIds } },
              { $set: { availability: "BUSY" } }
          )
        : { modifiedCount: 0 };
    const vBusy = vehicleIds.length
        ? await Vehicle.updateMany(
              { _id: { $in: vehicleIds } },
              { $set: { availability: "BUSY" } }
          )
        : { modifiedCount: 0 };
    const dFree = await Driver.updateMany(
        { _id: { $nin: driverIds }, availability: "BUSY" },
        { $set: { availability: "FREE" } }
    );
    const vFree = await Vehicle.updateMany(
        { _id: { $nin: vehicleIds }, availability: "BUSY" },
        { $set: { availability: "FREE" } }
    );

    console.log(
        JSON.stringify(
            {
                activeBookings: active.length,
                driversBusy: driverIds.length,
                vehiclesBusy: vehicleIds.length,
                dBusy: dBusy.modifiedCount,
                vBusy: vBusy.modifiedCount,
                dFree: dFree.modifiedCount,
                vFree: vFree.modifiedCount,
            },
            null,
            2
        )
    );
    await mongoose.disconnect();
})().catch((e) => {
    console.error(e);
    process.exit(1);
});
