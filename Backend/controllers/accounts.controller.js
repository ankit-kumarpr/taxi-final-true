const mongoose = require("mongoose");
const PaymentRecord = require("../models/PaymentRecord");
const { PAID_TO, PAYMENT_METHODS } = require("../models/PaymentRecord");
const Booking = require("../models/Booking");
const Lead = require("../models/Lead");
const Invoice = require("../models/Invoice");
const { logLeadActivity } = require("../utils/leadWorkflow");
const {
    getPaymentSummaryData,
    syncBookingPayments,
} = require("./bookingWorkflow.controller");
const { voidByPayment } = require("../services/ledger.service");

const escapeRegex = (str) => String(str || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const parsePagination = (page, limit) => {
    const pageNum = Math.max(parseInt(page, 10) || 1, 1);
    const limitNum = Math.min(Math.max(parseInt(limit, 10) || 10, 1), 100);
    const skip = (pageNum - 1) * limitNum;
    return { pageNum, limitNum, skip };
};

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

const parseDateRange = (from, to, field = "paymentDate") => {
    if (!from && !to) return null;
    const range = {};
    if (from) range.$gte = new Date(`${from}T00:00:00.000Z`);
    if (to) range.$lte = new Date(`${to}T23:59:59.999Z`);
    return { [field]: range };
};

const toPublicPayment = (doc) => {
    if (!doc) return null;
    const o = doc.toObject ? doc.toObject() : { ...doc };
    o.id = String(o._id);
    delete o.__v;
    if (o.paymentDate) o.paymentDate = new Date(o.paymentDate).toISOString().slice(0, 10);
    if (o.lead && typeof o.lead === "object") {
        o.lead = {
            id: String(o.lead._id || ""),
            code: o.lead.code || "",
            uniqueId: o.lead.uniqueId || "",
            name: o.lead.name || "",
            phone: o.lead.phone || "",
            status: o.lead.status || "",
        };
    }
    if (o.booking && typeof o.booking === "object") {
        const bDriver = o.booking.driver;
        o.booking = {
            id: String(o.booking._id || ""),
            code: o.booking.code || "",
            uniqueId: o.booking.uniqueId || "",
            totalAmount: o.booking.totalAmount || 0,
            paymentStatus: o.booking.paymentStatus || "",
            paymentMode: o.booking.paymentMode || "",
            driver:
                bDriver && typeof bDriver === "object"
                    ? {
                          id: String(bDriver._id || ""),
                          name: bDriver.name || "",
                          phone: bDriver.phone || "",
                      }
                    : null,
        };
    }
    // Prefer payment snapshot; fall back to booking assigned driver
    if (o.driver && typeof o.driver === "object") {
        o.driver = {
            id: String(o.driver._id || ""),
            name: o.driver.name || o.driverName || "",
            phone: o.driver.phone || o.driverPhone || "",
            code: o.driver.code || "",
        };
        if (!o.driverName) o.driverName = o.driver.name || "";
        if (!o.driverPhone) o.driverPhone = o.driver.phone || "";
    } else if (!o.driverName && o.booking?.driver) {
        o.driverName = o.booking.driver.name || "";
        o.driverPhone = o.booking.driver.phone || "";
        o.driver = o.booking.driver;
    } else if (o.driver) {
        o.driver = { id: String(o.driver), name: o.driverName || "", phone: o.driverPhone || "" };
    } else {
        o.driver = o.driverName
            ? { id: "", name: o.driverName, phone: o.driverPhone || "" }
            : null;
    }
    if (o.vendor && typeof o.vendor === "object") {
        o.vendor = {
            id: String(o.vendor._id || ""),
            name: o.vendor.name || o.vendorName || "",
            code: o.vendor.code || "",
        };
        if (!o.vendorName) o.vendorName = o.vendor.name || "";
    } else if (o.vendorName) {
        o.vendor = { id: o.vendor ? String(o.vendor) : "", name: o.vendorName, code: "" };
    } else {
        o.vendor = null;
    }
    if (o.recordedBy && typeof o.recordedBy === "object") {
        o.recordedBy = {
            id: String(o.recordedBy._id || ""),
            name: o.recordedBy.name || "",
            email: o.recordedBy.email || "",
        };
    }
    if (o.voidedBy && typeof o.voidedBy === "object") {
        o.voidedBy = {
            id: String(o.voidedBy._id || ""),
            name: o.voidedBy.name || "",
        };
    }
    return o;
};

const toPublicOutstanding = (booking) => {
    const o = booking.toObject ? booking.toObject() : { ...booking };
    const pending = Math.max(0, round2((o.totalAmount || 0) - (o.totalReceived || 0)));
    const companyPending = Math.max(0, round2((o.companyShare || 0) - (o.companyReceived || 0)));
    const driverPending = Math.max(0, round2((o.driverShare || 0) - (o.driverReceived || 0)));
    return {
        id: String(o._id),
        code: o.code || "",
        uniqueId: o.uniqueId || "",
        customerName: o.customerName || "",
        customerPhone: o.customerPhone || "",
        travelDate: o.travelDate
            ? new Date(o.travelDate).toISOString().slice(0, 10)
            : "",
        pickupAddress: o.pickupAddress || "",
        dropAddress: o.dropAddress || "",
        paymentMode: o.paymentMode || "",
        paymentStatus: o.paymentStatus || "",
        tripStatus: o.tripStatus || "",
        assignmentStatus: o.assignmentStatus || "",
        totalAmount: round2(o.totalAmount),
        totalReceived: round2(o.totalReceived),
        totalPending: pending,
        companyShare: round2(o.companyShare),
        companyReceived: round2(o.companyReceived),
        companyPending,
        driverShare: round2(o.driverShare),
        driverReceived: round2(o.driverReceived),
        driverPending,
        lead: o.lead
            ? {
                  id: String(o.lead._id || ""),
                  code: o.lead.code || "",
                  uniqueId: o.lead.uniqueId || "",
                  name: o.lead.name || "",
                  status: o.lead.status || "",
              }
            : null,
        vendor: o.vendor
            ? { id: String(o.vendor._id || ""), name: o.vendor.name || "", code: o.vendor.code || "" }
            : null,
        driver: o.driver
            ? {
                  id: String(o.driver._id || ""),
                  name: o.driver.name || "",
                  phone: o.driver.phone || "",
                  code: o.driver.code || "",
              }
            : null,
    };
};

/** GET /admin/payments */
const listAllPayments = async (req, res, next) => {
    try {
        const {
            search,
            paidTo,
            paymentMethod,
            voided,
            driver,
            dateFrom,
            dateTo,
            sort = "paymentDate",
            order = "desc",
            page = 1,
            limit = 10,
        } = req.query;
        const { pageNum, limitNum, skip } = parsePagination(page, limit);
        const filter = {};

        if (paidTo) {
            const pt = String(paidTo).toUpperCase();
            if (!PAID_TO.includes(pt)) {
                return res.status(400).json({ success: false, message: "Invalid paidTo" });
            }
            filter.paidTo = pt;
        }
        if (driver) {
            if (mongoose.Types.ObjectId.isValid(driver)) {
                filter.driver = driver;
            } else {
                filter.driverName = { $regex: escapeRegex(driver), $options: "i" };
            }
        }
        if (paymentMethod) {
            const m = String(paymentMethod).toUpperCase();
            if (!PAYMENT_METHODS.includes(m)) {
                return res.status(400).json({ success: false, message: "Invalid paymentMethod" });
            }
            filter.paymentMethod = m;
        }
        if (voided === "true" || voided === "1") filter.isVoid = true;
        else if (voided === "false" || voided === "0") filter.isVoid = false;

        const dateFilter = parseDateRange(dateFrom, dateTo, "paymentDate");
        if (dateFilter) Object.assign(filter, dateFilter);

        if (search) {
            const q = String(search).trim();
            const rx = { $regex: escapeRegex(q), $options: "i" };
            const digits = q.replace(/\D/g, "").slice(0, 15);
            const leadOr = [{ uniqueId: rx }, { code: rx }, { name: rx }];
            if (digits) leadOr.push({ phone: { $regex: escapeRegex(digits) } });
            const [leads, bookings] = await Promise.all([
                Lead.find({ $or: leadOr }).select("_id").limit(200).lean(),
                Booking.find({
                    $or: [{ uniqueId: rx }, { code: rx }, { customerName: rx }],
                })
                    .select("_id")
                    .limit(200)
                    .lean(),
            ]);
            filter.$or = [
                { transactionReference: rx },
                { notes: rx },
                { driverName: rx },
                { driverPhone: rx },
                { vendorName: rx },
                { lead: { $in: leads.map((l) => l._id) } },
                { booking: { $in: bookings.map((b) => b._id) } },
            ];
        }

        const sortField = ["paymentDate", "amount", "createdAt", "paidTo"].includes(String(sort))
            ? String(sort)
            : "paymentDate";
        const sortDir = String(order).toLowerCase() === "asc" ? 1 : -1;

        const [total, rows] = await Promise.all([
            PaymentRecord.countDocuments(filter),
            PaymentRecord.find(filter)
                .populate("lead", "code uniqueId name phone status")
                .populate({
                    path: "booking",
                    select: "code uniqueId totalAmount paymentStatus paymentMode driver",
                    populate: { path: "driver", select: "name phone code" },
                })
                .populate("driver", "name phone code")
                .populate("vendor", "name code")
                .populate("recordedBy", "name email")
                .populate("voidedBy", "name")
                .sort({ [sortField]: sortDir })
                .skip(skip)
                .limit(limitNum),
        ]);

        res.status(200).json({
            success: true,
            data: rows.map(toPublicPayment),
            pagination: {
                total,
                page: pageNum,
                limit: limitNum,
                pages: Math.max(1, Math.ceil(total / limitNum)),
            },
        });
    } catch (error) {
        next(error);
    }
};

/** POST /admin/payments/:id/void */
const voidPayment = async (req, res, next) => {
    try {
        const id = req.params.id;
        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({ success: false, message: "Invalid payment id" });
        }
        const reason = String(req.body?.reason || req.body?.voidReason || "").trim();
        if (reason.length < 3) {
            return res.status(400).json({
                success: false,
                message: "Void reason is required (min 3 chars)",
            });
        }

        const record = await PaymentRecord.findById(id);
        if (!record) {
            return res.status(404).json({ success: false, message: "Payment not found" });
        }
        if (record.isVoid) {
            return res.status(400).json({ success: false, message: "Payment already voided" });
        }

        record.isVoid = true;
        record.voidReason = reason;
        record.voidedAt = new Date();
        record.voidedBy = req.user?._id || null;
        await record.save();

        await voidByPayment(record._id, {
            reason,
            userId: req.user?._id || null,
        });

        const lead = await Lead.findById(record.lead);
        if (lead) {
            const summary = await getPaymentSummaryData(lead);
            await syncBookingPayments(lead, summary);
            await logLeadActivity({
                leadId: lead._id,
                type: "PAYMENT",
                title: "Payment voided",
                message: `Voided ₹${round2(record.amount)} (${record.paymentMethod}) — ${reason}`,
                reason,
                meta: {
                    paymentId: record._id,
                    amount: record.amount,
                    paidTo: record.paidTo,
                },
                userId: req.user?._id,
            });
        }

        const populated = await PaymentRecord.findById(record._id)
            .populate("lead", "code uniqueId name phone status")
            .populate({
                path: "booking",
                select: "code uniqueId totalAmount paymentStatus paymentMode driver",
                populate: { path: "driver", select: "name phone code" },
            })
            .populate("driver", "name phone code")
            .populate("vendor", "name code")
            .populate("recordedBy", "name email")
            .populate("voidedBy", "name");

        res.status(200).json({
            success: true,
            data: toPublicPayment(populated),
            message: "Payment voided",
        });
    } catch (error) {
        next(error);
    }
};

/** GET /admin/accounts/outstanding */
const listOutstanding = async (req, res, next) => {
    try {
        const {
            search,
            paymentMode,
            paymentStatus,
            sort = "pending",
            order = "desc",
            page = 1,
            limit = 10,
        } = req.query;
        const { pageNum, limitNum, skip } = parsePagination(page, limit);

        const filter = {
            $expr: { $gt: [{ $subtract: ["$totalAmount", "$totalReceived"] }, 0.001] },
            status: { $ne: "CANCELLED" },
        };

        if (paymentMode) {
            const mode = String(paymentMode).toUpperCase();
            if (!["COMPANY", "DRIVER", "BOTH"].includes(mode)) {
                return res.status(400).json({ success: false, message: "Invalid paymentMode" });
            }
            filter.paymentMode = mode;
        }
        if (paymentStatus) {
            const st = String(paymentStatus).toUpperCase();
            if (!["UNPAID", "PARTIALLY_PAID", "PAID"].includes(st)) {
                return res.status(400).json({ success: false, message: "Invalid paymentStatus" });
            }
            filter.paymentStatus = st;
        }

        if (search) {
            const rx = { $regex: escapeRegex(search), $options: "i" };
            const digits = String(search).replace(/\D/g, "").slice(0, 15);
            filter.$and = [
                {
                    $or: [
                        { uniqueId: rx },
                        { code: rx },
                        { customerName: rx },
                        { customerPhone: digits ? { $regex: escapeRegex(digits) } : rx },
                        { pickupAddress: rx },
                        { dropAddress: rx },
                    ],
                },
            ];
        }

        let sortSpec = { createdAt: -1 };
        if (sort === "pending") {
            // Will sort in memory after compute — for large sets use aggregation
            sortSpec = { totalAmount: String(order).toLowerCase() === "asc" ? 1 : -1 };
        } else if (sort === "travelDate") {
            sortSpec = { travelDate: String(order).toLowerCase() === "asc" ? 1 : -1 };
        } else if (sort === "totalAmount") {
            sortSpec = { totalAmount: String(order).toLowerCase() === "asc" ? 1 : -1 };
        }

        const [total, rows] = await Promise.all([
            Booking.countDocuments(filter),
            Booking.find(filter)
                .populate("lead", "code uniqueId name status")
                .populate("vendor", "code name")
                .populate("driver", "code name phone")
                .sort(sortSpec)
                .skip(skip)
                .limit(limitNum),
        ]);

        let data = rows.map(toPublicOutstanding);
        if (sort === "pending") {
            data.sort((a, b) =>
                String(order).toLowerCase() === "asc"
                    ? a.totalPending - b.totalPending
                    : b.totalPending - a.totalPending
            );
        }

        res.status(200).json({
            success: true,
            data,
            pagination: {
                total,
                page: pageNum,
                limit: limitNum,
                pages: Math.max(1, Math.ceil(total / limitNum)),
            },
        });
    } catch (error) {
        next(error);
    }
};

/** GET /admin/accounts/dashboard */
const getAccountsDashboard = async (req, res, next) => {
    try {
        const { dateFrom, dateTo } = req.query;
        const from = dateFrom
            ? new Date(`${dateFrom}T00:00:00.000Z`)
            : new Date(new Date().toISOString().slice(0, 10) + "T00:00:00.000Z");
        const to = dateTo
            ? new Date(`${dateTo}T23:59:59.999Z`)
            : new Date(new Date().toISOString().slice(0, 10) + "T23:59:59.999Z");

        const payMatch = {
            isVoid: false,
            paymentDate: { $gte: from, $lte: to },
        };

        const [payAgg, outstandingAgg, bookingStatusAgg, invoiceStatusAgg, methodAgg] =
            await Promise.all([
                PaymentRecord.aggregate([
                    { $match: payMatch },
                    {
                        $group: {
                            _id: "$paidTo",
                            total: { $sum: "$amount" },
                            count: { $sum: 1 },
                        },
                    },
                ]),
                Booking.aggregate([
                    {
                        $match: {
                            status: { $ne: "CANCELLED" },
                            $expr: {
                                $gt: [{ $subtract: ["$totalAmount", "$totalReceived"] }, 0.001],
                            },
                        },
                    },
                    {
                        $group: {
                            _id: null,
                            pendingAmount: {
                                $sum: { $subtract: ["$totalAmount", "$totalReceived"] },
                            },
                            count: { $sum: 1 },
                            companyPending: {
                                $sum: {
                                    $max: [
                                        0,
                                        { $subtract: ["$companyShare", "$companyReceived"] },
                                    ],
                                },
                            },
                            driverPending: {
                                $sum: {
                                    $max: [0, { $subtract: ["$driverShare", "$driverReceived"] }],
                                },
                            },
                        },
                    },
                ]),
                Booking.aggregate([
                    { $match: { status: { $ne: "CANCELLED" } } },
                    { $group: { _id: "$paymentStatus", count: { $sum: 1 } } },
                ]),
                Invoice.aggregate([
                    { $match: { isDeleted: false } },
                    { $group: { _id: "$status", count: { $sum: 1 } } },
                ]),
                PaymentRecord.aggregate([
                    { $match: payMatch },
                    {
                        $group: {
                            _id: "$paymentMethod",
                            total: { $sum: "$amount" },
                            count: { $sum: 1 },
                        },
                    },
                ]),
            ]);

        let companyCollected = 0;
        let driverCollected = 0;
        let paymentCount = 0;
        for (const row of payAgg) {
            paymentCount += row.count;
            if (row._id === "COMPANY") companyCollected = round2(row.total);
            if (row._id === "DRIVER") driverCollected = round2(row.total);
        }

        const outstanding = outstandingAgg[0] || {
            pendingAmount: 0,
            count: 0,
            companyPending: 0,
            driverPending: 0,
        };

        const paymentStatusCounts = { UNPAID: 0, PARTIALLY_PAID: 0, PAID: 0 };
        for (const row of bookingStatusAgg) {
            if (row._id && paymentStatusCounts[row._id] != null) {
                paymentStatusCounts[row._id] = row.count;
            }
        }

        const invoiceCounts = { DRAFT: 0, FINALIZED: 0, SENT: 0, VOID: 0 };
        for (const row of invoiceStatusAgg) {
            if (row._id && invoiceCounts[row._id] != null) invoiceCounts[row._id] = row.count;
        }

        res.status(200).json({
            success: true,
            data: {
                range: {
                    dateFrom: from.toISOString().slice(0, 10),
                    dateTo: to.toISOString().slice(0, 10),
                },
                collected: {
                    total: round2(companyCollected + driverCollected),
                    company: companyCollected,
                    driver: driverCollected,
                    paymentCount,
                },
                outstanding: {
                    count: outstanding.count || 0,
                    pendingAmount: round2(outstanding.pendingAmount || 0),
                    companyPending: round2(outstanding.companyPending || 0),
                    driverPending: round2(outstanding.driverPending || 0),
                },
                bookingPaymentStatus: paymentStatusCounts,
                invoiceStatus: invoiceCounts,
                byMethod: methodAgg.map((m) => ({
                    method: m._id,
                    total: round2(m.total),
                    count: m.count,
                })),
            },
        });
    } catch (error) {
        next(error);
    }
};

/** GET /admin/accounts/split-summary */
const getSplitSummary = async (req, res, next) => {
    try {
        const { search, vendor, driver, page = 1, limit = 10 } = req.query;
        const { pageNum, limitNum, skip } = parsePagination(page, limit);

        const filter = {
            paymentMode: "BOTH",
            status: { $ne: "CANCELLED" },
        };

        if (vendor && mongoose.Types.ObjectId.isValid(vendor)) {
            filter.vendor = vendor;
        }
        if (driver && mongoose.Types.ObjectId.isValid(driver)) {
            filter.driver = driver;
        }
        if (search) {
            const rx = { $regex: escapeRegex(search), $options: "i" };
            filter.$or = [
                { uniqueId: rx },
                { customerName: rx },
                { customerPhone: rx },
            ];
        }

        const [total, rows, totalsAgg] = await Promise.all([
            Booking.countDocuments(filter),
            Booking.find(filter)
                .populate("lead", "code uniqueId name status")
                .populate("vendor", "code name")
                .populate("driver", "code name phone")
                .sort({ createdAt: -1 })
                .skip(skip)
                .limit(limitNum),
            Booking.aggregate([
                { $match: filter },
                {
                    $group: {
                        _id: null,
                        companyShare: { $sum: "$companyShare" },
                        companyReceived: { $sum: "$companyReceived" },
                        driverShare: { $sum: "$driverShare" },
                        driverReceived: { $sum: "$driverReceived" },
                        totalAmount: { $sum: "$totalAmount" },
                        totalReceived: { $sum: "$totalReceived" },
                    },
                },
            ]),
        ]);

        const t = totalsAgg[0] || {};
        res.status(200).json({
            success: true,
            data: {
                rows: rows.map(toPublicOutstanding),
                totals: {
                    companyShare: round2(t.companyShare),
                    companyReceived: round2(t.companyReceived),
                    companyPending: round2(
                        Math.max(0, (t.companyShare || 0) - (t.companyReceived || 0))
                    ),
                    driverShare: round2(t.driverShare),
                    driverReceived: round2(t.driverReceived),
                    driverPending: round2(
                        Math.max(0, (t.driverShare || 0) - (t.driverReceived || 0))
                    ),
                    totalAmount: round2(t.totalAmount),
                    totalReceived: round2(t.totalReceived),
                },
            },
            pagination: {
                total,
                page: pageNum,
                limit: limitNum,
                pages: Math.max(1, Math.ceil(total / limitNum)),
            },
        });
    } catch (error) {
        next(error);
    }
};

/** GET /admin/accounts/reports */
const getAccountsReports = async (req, res, next) => {
    try {
        const { dateFrom, dateTo } = req.query;
        const from = dateFrom
            ? new Date(`${dateFrom}T00:00:00.000Z`)
            : new Date(new Date(new Date().setDate(1)).toISOString().slice(0, 10) + "T00:00:00.000Z");
        const to = dateTo
            ? new Date(`${dateTo}T23:59:59.999Z`)
            : new Date();

        const payMatch = {
            isVoid: false,
            paymentDate: { $gte: from, $lte: to },
        };

        const [daily, byMethod, byPaidTo, aging] = await Promise.all([
            PaymentRecord.aggregate([
                { $match: payMatch },
                {
                    $group: {
                        _id: {
                            $dateToString: { format: "%Y-%m-%d", date: "$paymentDate" },
                        },
                        total: { $sum: "$amount" },
                        count: { $sum: 1 },
                        company: {
                            $sum: {
                                $cond: [{ $eq: ["$paidTo", "COMPANY"] }, "$amount", 0],
                            },
                        },
                        driver: {
                            $sum: {
                                $cond: [{ $eq: ["$paidTo", "DRIVER"] }, "$amount", 0],
                            },
                        },
                    },
                },
                { $sort: { _id: 1 } },
            ]),
            PaymentRecord.aggregate([
                { $match: payMatch },
                {
                    $group: {
                        _id: "$paymentMethod",
                        total: { $sum: "$amount" },
                        count: { $sum: 1 },
                    },
                },
                { $sort: { total: -1 } },
            ]),
            PaymentRecord.aggregate([
                { $match: payMatch },
                {
                    $group: {
                        _id: "$paidTo",
                        total: { $sum: "$amount" },
                        count: { $sum: 1 },
                    },
                },
            ]),
            Booking.aggregate([
                {
                    $match: {
                        status: { $ne: "CANCELLED" },
                        $expr: {
                            $gt: [{ $subtract: ["$totalAmount", "$totalReceived"] }, 0.001],
                        },
                    },
                },
                {
                    $project: {
                        pending: { $subtract: ["$totalAmount", "$totalReceived"] },
                        days: {
                            $floor: {
                                $divide: [
                                    {
                                        $subtract: [
                                            "$$NOW",
                                            { $ifNull: ["$travelDate", "$createdAt"] },
                                        ],
                                    },
                                    1000 * 60 * 60 * 24,
                                ],
                            },
                        },
                    },
                },
                {
                    $bucket: {
                        groupBy: "$days",
                        boundaries: [0, 8, 16, 100000],
                        default: "other",
                        output: {
                            count: { $sum: 1 },
                            pendingAmount: { $sum: "$pending" },
                        },
                    },
                },
            ]),
        ]);

        const agingMap = {
            "0-7": { count: 0, pendingAmount: 0 },
            "8-15": { count: 0, pendingAmount: 0 },
            "16+": { count: 0, pendingAmount: 0 },
        };
        for (const b of aging) {
            const bucket =
                b._id === 0 ? "0-7" : b._id === 8 ? "8-15" : "16+";
            agingMap[bucket].count += b.count;
            agingMap[bucket].pendingAmount = round2(
                agingMap[bucket].pendingAmount + (b.pendingAmount || 0)
            );
        }

        const totalCollected = daily.reduce((s, d) => s + d.total, 0);

        res.status(200).json({
            success: true,
            data: {
                range: {
                    dateFrom: from.toISOString().slice(0, 10),
                    dateTo: to.toISOString().slice(0, 10),
                },
                totalCollected: round2(totalCollected),
                daily: daily.map((d) => ({
                    date: d._id,
                    total: round2(d.total),
                    count: d.count,
                    company: round2(d.company),
                    driver: round2(d.driver),
                })),
                byMethod: byMethod.map((m) => ({
                    method: m._id,
                    total: round2(m.total),
                    count: m.count,
                })),
                byPaidTo: byPaidTo.map((m) => ({
                    paidTo: m._id,
                    total: round2(m.total),
                    count: m.count,
                })),
                aging: agingMap,
            },
        });
    } catch (error) {
        next(error);
    }
};

/** GET /admin/accounts/export/payments.csv */
const exportPaymentsCsv = async (req, res, next) => {
    try {
        const { dateFrom, dateTo, paidTo, paymentMethod, voided, driver } = req.query;
        const filter = {};
        if (paidTo && PAID_TO.includes(String(paidTo).toUpperCase())) {
            filter.paidTo = String(paidTo).toUpperCase();
        }
        if (paymentMethod && PAYMENT_METHODS.includes(String(paymentMethod).toUpperCase())) {
            filter.paymentMethod = String(paymentMethod).toUpperCase();
        }
        if (driver) {
            if (mongoose.Types.ObjectId.isValid(driver)) {
                filter.driver = driver;
            } else {
                filter.driverName = { $regex: escapeRegex(driver), $options: "i" };
            }
        }
        if (voided === "true" || voided === "1") filter.isVoid = true;
        else if (voided === "false" || voided === "0") filter.isVoid = false;
        else filter.isVoid = false;

        const dateFilter = parseDateRange(dateFrom, dateTo, "paymentDate");
        if (dateFilter) Object.assign(filter, dateFilter);

        const rows = await PaymentRecord.find(filter)
            .populate("lead", "uniqueId name phone")
            .populate({
                path: "booking",
                select: "uniqueId driver",
                populate: { path: "driver", select: "name phone" },
            })
            .populate("driver", "name phone")
            .populate("vendor", "name")
            .populate("recordedBy", "name")
            .sort({ paymentDate: -1 })
            .limit(5000);

        const header = [
            "paymentDate",
            "amount",
            "paidTo",
            "driverName",
            "driverPhone",
            "vendorName",
            "paymentMethod",
            "transactionReference",
            "leadId",
            "customerName",
            "customerPhone",
            "bookingId",
            "isVoid",
            "voidReason",
            "recordedBy",
            "notes",
        ];
        const lines = [header.join(",")];
        const esc = (v) => {
            const s = String(v ?? "");
            if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
            return s;
        };
        for (const r of rows) {
            const driverName = r.driverName || r.driver?.name || r.booking?.driver?.name || "";
            const driverPhone =
                r.driverPhone || r.driver?.phone || r.booking?.driver?.phone || "";
            lines.push(
                [
                    r.paymentDate ? new Date(r.paymentDate).toISOString().slice(0, 10) : "",
                    r.amount,
                    r.paidTo,
                    driverName,
                    driverPhone,
                    r.vendorName || r.vendor?.name || "",
                    r.paymentMethod,
                    r.transactionReference || "",
                    r.lead?.uniqueId || "",
                    r.lead?.name || "",
                    r.lead?.phone || "",
                    r.booking?.uniqueId || "",
                    r.isVoid ? "YES" : "NO",
                    r.voidReason || "",
                    r.recordedBy?.name || "",
                    r.notes || "",
                ]
                    .map(esc)
                    .join(",")
            );
        }

        res.setHeader("Content-Type", "text/csv; charset=utf-8");
        res.setHeader(
            "Content-Disposition",
            `attachment; filename="payments-export-${Date.now()}.csv"`
        );
        res.status(200).send(lines.join("\n"));
    } catch (error) {
        next(error);
    }
};

module.exports = {
    listAllPayments,
    voidPayment,
    listOutstanding,
    getAccountsDashboard,
    getSplitSummary,
    getAccountsReports,
    exportPaymentsCsv,
};
