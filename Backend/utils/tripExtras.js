require("../models/Zone");

const TRIP_EXTRAS_FIELDS = "zone stoppages passengers luggage bookingReference";

const cleanStoppages = (raw) =>
    (Array.isArray(raw) ? raw : [])
        .map((s) => String(s ?? "").trim())
        .filter(Boolean);

const pickTripExtras = (lead) => ({
    passengers: lead?.passengers ?? null,
    luggage: lead?.luggage ?? null,
    bookingReference: lead?.bookingReference || "",
    stoppages: cleanStoppages(lead?.stoppages),
    zoneName: lead?.zoneName || (lead?.zone && typeof lead.zone === "object" ? lead.zone.name || "" : ""),
});

/** Load trip details from the lead so documents always match the latest edit. */
const loadTripExtras = async (leadRef) => {
    const id = leadRef?._id || leadRef?.id || leadRef;
    if (!id) return pickTripExtras(null);
    const Lead = require("../models/Lead");
    const lead = await Lead.findById(String(id))
        .select(TRIP_EXTRAS_FIELDS)
        .populate("zone", "name")
        .lean();
    return pickTripExtras(lead);
};

/** Customer-facing rows; only filled values. */
const tripExtraRows = (lead) => {
    const t = pickTripExtras(lead);
    const rows = [];
    if (t.bookingReference) rows.push(["Booking Ref", t.bookingReference]);
    if (t.passengers != null) rows.push(["Passengers", String(t.passengers)]);
    if (t.luggage != null) rows.push(["Luggage", String(t.luggage)]);
    return rows;
};

const routeWithStops = (pickup, drop, lead, sep = " → ") =>
    [pickup, ...cleanStoppages(lead?.stoppages), drop].filter(Boolean).join(sep);

module.exports = {
    TRIP_EXTRAS_FIELDS,
    cleanStoppages,
    pickTripExtras,
    loadTripExtras,
    tripExtraRows,
    routeWithStops,
};
