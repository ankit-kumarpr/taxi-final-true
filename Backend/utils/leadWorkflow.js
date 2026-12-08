const LeadActivityLog = require("../models/LeadActivityLog");
const {
    LEAD_STATUSES,
    LEAD_STATUS_TRANSITIONS,
    TERMINAL_STATUSES,
} = require("../models/Lead");

const assertTransition = (
    from,
    to,
    {
        allowBooking = false,
        allowAssign = false,
        allowTripStart = false,
        allowTripComplete = false,
    } = {}
) => {
    const prev = String(from || "").toUpperCase();
    const next = String(to || "").toUpperCase();
    if (!LEAD_STATUSES.includes(next) && next !== "CONFIRMED") {
        const err = new Error(`Invalid lead status: ${next}`);
        err.status = 400;
        throw err;
    }
    if (prev === next) return;

    if (TERMINAL_STATUSES.includes(prev) && next !== prev) {
        const err = new Error(`Cannot change status from terminal state ${prev}`);
        err.status = 400;
        throw err;
    }

    if (next === "UNASSIGNED" && !allowBooking) {
        const err = new Error(
            "UNASSIGNED is only set via successful booking confirmation — cannot set manually"
        );
        err.status = 400;
        throw err;
    }

    if (next === "ASSIGNED" && !allowAssign) {
        const err = new Error(
            "ASSIGNED is only set via vendor/driver/vehicle assignment — cannot set manually"
        );
        err.status = 400;
        throw err;
    }

    if (next === "TRIP_STARTED" && !allowTripStart) {
        const err = new Error("TRIP_STARTED is only set via Start Trip (admin)");
        err.status = 400;
        throw err;
    }

    if (next === "COMPLETED" && !allowTripComplete) {
        const err = new Error(
            "COMPLETED is only set via Trip Complete after full payment (admin)"
        );
        err.status = 400;
        throw err;
    }

    const allowed = LEAD_STATUS_TRANSITIONS[prev] || [];
    if (!allowed.includes(next)) {
        const err = new Error(`Invalid status transition: ${prev} → ${next}`);
        err.status = 400;
        throw err;
    }
};

/**
 * Apply status change with optional special flags.
 * viaSend / viaBooking / viaAssign / viaTripStart / viaTripComplete
 */
const buildActorSnapshot = (actor, userId) => {
    if (!actor && !userId) return null;
    const designation =
        typeof actor?.designation === "object"
            ? actor.designation?.name || ""
            : "";
    const department =
        typeof actor?.department === "object" ? actor.department?.name || "" : "";
    return {
        userId: actor?._id || userId || null,
        name: String(actor?.name || "").trim(),
        email: String(actor?.email || "").trim().toLowerCase(),
        designation: String(designation || "").trim(),
        department: String(department || "").trim(),
    };
};

const changeLeadStatus = async (
    lead,
    newStatus,
    {
        userId = null,
        actor = null,
        reason = "",
        notes = "",
        viaSend = false,
        viaBooking = false,
        viaAssign = false,
        viaTripStart = false,
        viaTripComplete = false,
        meta = {},
    } = {}
) => {
    const prev = lead.status;
    const next = String(newStatus || "").toUpperCase();
    if (prev === next) return lead;

    if (next === "QUOTATION_SENT" && !viaSend) {
        const err = new Error(
            "Lead becomes QUOTATION_SENT only after a quotation is successfully sent"
        );
        err.status = 400;
        throw err;
    }

    assertTransition(prev, next, {
        allowBooking: viaBooking,
        allowAssign: viaAssign,
        allowTripStart: viaTripStart,
        allowTripComplete: viaTripComplete,
    });

    lead.status = next;

    if (next === "LOST") {
        lead.lostReason = reason || lead.lostReason || "";
        lead.lostNotes = notes != null && notes !== "" ? notes : lead.lostNotes || "";
        lead.lostAt = new Date();
        lead.lostBy = userId || actor?._id || null;
    }
    if (next === "CANCELLED") {
        lead.cancelReason = reason || lead.cancelReason || "";
        lead.cancelNotes = notes != null && notes !== "" ? notes : lead.cancelNotes || "";
        lead.cancelledAt = new Date();
        lead.cancelledBy = userId || actor?._id || null;
        const snap = buildActorSnapshot(actor, userId || actor?._id);
        if (snap) lead.cancelledBySnapshot = snap;
    }

    await lead.save();

    const actorSnap = buildActorSnapshot(actor, userId);
    await LeadActivityLog.create({
        lead: lead._id,
        type: "STATUS_CHANGE",
        title: `Status: ${prev} → ${next}`,
        message: reason || `Lead status changed from ${prev} to ${next}`,
        previousStatus: prev,
        newStatus: next,
        reason: reason || "",
        meta: {
            ...meta,
            ...(next === "CANCELLED" && actorSnap
                ? {
                      cancelledByName: actorSnap.name,
                      cancelledByDesignation: actorSnap.designation,
                      cancelledByDepartment: actorSnap.department,
                  }
                : {}),
        },
        createdBy: userId || actor?._id || null,
    });

    return lead;
};

const logLeadActivity = async ({
    leadId,
    type = "SYSTEM",
    title = "",
    message = "",
    reason = "",
    meta = {},
    userId = null,
    previousStatus = null,
    newStatus = null,
}) => {
    return LeadActivityLog.create({
        lead: leadId,
        type,
        title,
        message,
        reason,
        meta,
        previousStatus,
        newStatus,
        createdBy: userId || null,
    });
};

const calcQuotationTotals = ({
    baseFare = 0,
    gstPercent = 18,
    discount = 0,
    additionalCharges = 0,
}) => {
    const base = Math.max(0, Number(baseFare) || 0);
    const gstP = Math.min(100, Math.max(0, Number(gstPercent) || 0));
    const disc = Math.max(0, Number(discount) || 0);
    const add = Math.max(0, Number(additionalCharges) || 0);
    const taxable = Math.max(0, base);
    const gstAmount = Math.round(((taxable * gstP) / 100) * 100) / 100;
    const grandTotal = Math.round((taxable + gstAmount - disc + add) * 100) / 100;
    return {
        baseFare: taxable,
        gstPercent: gstP,
        gstAmount,
        discount: disc,
        additionalCharges: add,
        grandTotal: Math.max(0, grandTotal),
    };
};

const formatInr = (n) => {
    const num = Number(n) || 0;
    return `₹${num.toLocaleString("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    })}`;
};

module.exports = {
    assertTransition,
    changeLeadStatus,
    logLeadActivity,
    calcQuotationTotals,
    formatInr,
};
