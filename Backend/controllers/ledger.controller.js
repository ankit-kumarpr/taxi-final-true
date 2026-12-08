const mongoose = require("mongoose");
const LedgerEntry = require("../models/LedgerEntry");
const {
    EXPENSE_CATEGORIES,
    PARTY_TYPES,
} = require("../models/LedgerEntry");
const CashBookOpening = require("../models/CashBookOpening");
const {
    round2,
    startOfDay,
    dateKey,
    getDayBook,
    syncMissingFromPayments,
    toPublicEntry,
    PAYMENT_METHODS,
} = require("../services/ledger.service");

/** GET /admin/accounts/day-book?date=YYYY-MM-DD&method= */
const getDayBookHandler = async (req, res, next) => {
    try {
        const date = String(req.query.date || new Date().toISOString().slice(0, 10)).slice(
            0,
            10
        );
        const method = String(req.query.method || "").toUpperCase();
        if (method && !PAYMENT_METHODS.includes(method)) {
            return res.status(400).json({ success: false, message: "Invalid method" });
        }
        const data = await getDayBook(date, { method: method || "" });
        res.status(200).json({ success: true, data });
    } catch (error) {
        next(error);
    }
};

/** POST /admin/accounts/day-book/opening { date, method, amount, notes } */
const setOpeningBalance = async (req, res, next) => {
    try {
        const date = String(req.body?.date || "").slice(0, 10);
        const method = String(req.body?.method || "").toUpperCase();
        const amount = round2(req.body?.amount);
        const notes = String(req.body?.notes || "").trim();

        if (!date) {
            return res.status(400).json({ success: false, message: "date is required" });
        }
        if (!PAYMENT_METHODS.includes(method)) {
            return res.status(400).json({
                success: false,
                message: `method must be one of: ${PAYMENT_METHODS.join(", ")}`,
            });
        }
        if (!Number.isFinite(amount) || amount < 0) {
            return res.status(400).json({ success: false, message: "amount must be >= 0" });
        }

        const asOfDate = startOfDay(date);
        const row = await CashBookOpening.findOneAndUpdate(
            { asOfDate, method },
            {
                $set: {
                    amount,
                    notes,
                    setBy: req.user?._id || null,
                },
            },
            { upsert: true, new: true, setDefaultsOnInsert: true }
        ).populate("setBy", "name");

        res.status(200).json({
            success: true,
            data: {
                id: String(row._id),
                asOfDate: dateKey(row.asOfDate),
                method: row.method,
                amount: row.amount,
                notes: row.notes || "",
                setBy: row.setBy
                    ? { id: String(row.setBy._id), name: row.setBy.name || "" }
                    : null,
            },
            message: "Opening balance saved",
        });
    } catch (error) {
        next(error);
    }
};

const RECEIPT_CATEGORIES = [
    "DRIVER_DEPOSIT",
    "CUSTOMER_RECEIPT",
    "OTHER",
];

/** POST /admin/accounts/day-book/receipt — manual IN (e.g. driver brought cash) */
const createReceipt = async (req, res, next) => {
    try {
        const amount = round2(req.body?.amount);
        const method = String(req.body?.method || "").toUpperCase();
        const category = String(req.body?.category || "DRIVER_DEPOSIT").toUpperCase();
        const partyType = String(req.body?.partyType || "DRIVER").toUpperCase();
        const partyName = String(req.body?.partyName || "").trim();
        const description = String(req.body?.description || req.body?.notes || "").trim();
        const transactionReference = String(req.body?.transactionReference || "").trim();
        const dateRaw = req.body?.date || req.body?.entryDate;

        if (!Number.isFinite(amount) || amount < 0.01) {
            return res.status(400).json({ success: false, message: "Valid amount required" });
        }
        if (!PAYMENT_METHODS.includes(method)) {
            return res.status(400).json({
                success: false,
                message: `method must be one of: ${PAYMENT_METHODS.join(", ")}`,
            });
        }
        if (!RECEIPT_CATEGORIES.includes(category)) {
            return res.status(400).json({
                success: false,
                message: `category must be one of: ${RECEIPT_CATEGORIES.join(", ")}`,
            });
        }
        if (!PARTY_TYPES.includes(partyType)) {
            return res.status(400).json({ success: false, message: "Invalid partyType" });
        }
        if (!partyName) {
            return res.status(400).json({
                success: false,
                message: "partyName required (e.g. driver name)",
            });
        }

        const entry = await LedgerEntry.create({
            entryDate: startOfDay(dateRaw || new Date()),
            direction: "IN",
            amount,
            method,
            source: "ADJUSTMENT",
            category,
            partyType,
            partyName,
            description:
                description ||
                (category === "DRIVER_DEPOSIT"
                    ? `Cash/deposit from ${partyName}`
                    : `Receipt — ${partyName}`),
            transactionReference,
            recordedBy: req.user?._id || null,
        });

        const populated = await LedgerEntry.findById(entry._id).populate(
            "recordedBy",
            "name"
        );

        res.status(201).json({
            success: true,
            data: toPublicEntry(populated),
            message: "Receipt recorded",
        });
    } catch (error) {
        next(error);
    }
};

/** POST /admin/accounts/day-book/expense */
const createExpense = async (req, res, next) => {
    try {
        const amount = round2(req.body?.amount);
        const method = String(req.body?.method || "").toUpperCase();
        const category = String(req.body?.category || "OTHER").toUpperCase();
        const partyType = String(req.body?.partyType || "OTHER").toUpperCase();
        const partyName = String(req.body?.partyName || "").trim();
        const description = String(req.body?.description || req.body?.notes || "").trim();
        const transactionReference = String(req.body?.transactionReference || "").trim();
        const dateRaw = req.body?.date || req.body?.entryDate;

        if (!Number.isFinite(amount) || amount < 0.01) {
            return res.status(400).json({ success: false, message: "Valid amount required" });
        }
        if (!PAYMENT_METHODS.includes(method)) {
            return res.status(400).json({
                success: false,
                message: `method must be one of: ${PAYMENT_METHODS.join(", ")}`,
            });
        }
        if (!EXPENSE_CATEGORIES.includes(category)) {
            return res.status(400).json({
                success: false,
                message: `category must be one of: ${EXPENSE_CATEGORIES.join(", ")}`,
            });
        }
        if (!PARTY_TYPES.includes(partyType)) {
            return res.status(400).json({ success: false, message: "Invalid partyType" });
        }

        const entry = await LedgerEntry.create({
            entryDate: startOfDay(dateRaw || new Date()),
            direction: "OUT",
            amount,
            method,
            source: "EXPENSE",
            category,
            partyType,
            partyName,
            description: description || `${category} expense`,
            transactionReference,
            recordedBy: req.user?._id || null,
        });

        const populated = await LedgerEntry.findById(entry._id).populate(
            "recordedBy",
            "name"
        );

        res.status(201).json({
            success: true,
            data: toPublicEntry(populated),
            message: "Expense recorded",
        });
    } catch (error) {
        next(error);
    }
};

const assertManualEntry = (entry) => {
    if (!entry) {
        const err = new Error("Entry not found");
        err.status = 404;
        throw err;
    }
    if (entry.isVoid) {
        const err = new Error("Entry already voided/deleted");
        err.status = 400;
        throw err;
    }
    if (entry.source === "PAYMENT") {
        const err = new Error(
            "Linked payment entry — edit/delete from Payments (void payment); ledger auto-syncs"
        );
        err.status = 400;
        throw err;
    }
};

/** PATCH /admin/accounts/day-book/entries/:id */
const updateLedgerEntry = async (req, res, next) => {
    try {
        const id = req.params.id;
        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({ success: false, message: "Invalid id" });
        }

        const entry = await LedgerEntry.findById(id);
        try {
            assertManualEntry(entry);
        } catch (e) {
            return res.status(e.status || 400).json({ success: false, message: e.message });
        }

        if (req.body?.amount != null && req.body.amount !== "") {
            const amount = round2(req.body.amount);
            if (!Number.isFinite(amount) || amount < 0.01) {
                return res.status(400).json({ success: false, message: "Valid amount required" });
            }
            entry.amount = amount;
        }

        if (req.body?.method) {
            const method = String(req.body.method).toUpperCase();
            if (!PAYMENT_METHODS.includes(method)) {
                return res.status(400).json({ success: false, message: "Invalid method" });
            }
            entry.method = method;
        }

        if (req.body?.date || req.body?.entryDate) {
            entry.entryDate = startOfDay(req.body.date || req.body.entryDate);
        }

        if (req.body?.category != null) {
            const category = String(req.body.category || "").toUpperCase();
            if (entry.direction === "OUT") {
                if (!EXPENSE_CATEGORIES.includes(category)) {
                    return res.status(400).json({
                        success: false,
                        message: `category must be one of: ${EXPENSE_CATEGORIES.join(", ")}`,
                    });
                }
            } else if (!RECEIPT_CATEGORIES.includes(category)) {
                return res.status(400).json({
                    success: false,
                    message: `category must be one of: ${RECEIPT_CATEGORIES.join(", ")}`,
                });
            }
            entry.category = category;
        }

        if (req.body?.partyType) {
            const partyType = String(req.body.partyType).toUpperCase();
            if (!PARTY_TYPES.includes(partyType)) {
                return res.status(400).json({ success: false, message: "Invalid partyType" });
            }
            entry.partyType = partyType;
        }

        if (req.body?.partyName != null) {
            entry.partyName = String(req.body.partyName).trim();
            if (entry.direction === "IN" && !entry.partyName) {
                return res.status(400).json({
                    success: false,
                    message: "partyName required for receipts",
                });
            }
        }

        if (req.body?.description != null || req.body?.notes != null) {
            entry.description = String(req.body.description || req.body.notes || "").trim();
        }

        if (req.body?.transactionReference != null) {
            entry.transactionReference = String(req.body.transactionReference || "").trim();
        }

        await entry.save();

        const populated = await LedgerEntry.findById(entry._id)
            .populate("lead", "code uniqueId name phone")
            .populate("recordedBy", "name");

        res.status(200).json({
            success: true,
            data: toPublicEntry(populated),
            message: "Entry updated — day book amounts will refresh",
        });
    } catch (error) {
        next(error);
    }
};

/** DELETE /admin/accounts/day-book/entries/:id — remove manual IN/OUT; totals recalc */
const deleteLedgerEntry = async (req, res, next) => {
    try {
        const id = req.params.id;
        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({ success: false, message: "Invalid id" });
        }

        const entry = await LedgerEntry.findById(id);
        try {
            assertManualEntry(entry);
        } catch (e) {
            return res.status(e.status || 400).json({ success: false, message: e.message });
        }

        await LedgerEntry.deleteOne({ _id: entry._id });

        res.status(200).json({
            success: true,
            data: { id: String(entry._id), direction: entry.direction, amount: entry.amount },
            message: "Entry deleted — opening/closing will sync on reload",
        });
    } catch (error) {
        next(error);
    }
};

/** POST /admin/accounts/day-book/entries/:id/void */
const voidLedgerEntry = async (req, res, next) => {
    try {
        const id = req.params.id;
        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({ success: false, message: "Invalid id" });
        }
        const reason = String(req.body?.reason || req.body?.voidReason || "").trim();
        if (reason.length < 3) {
            return res.status(400).json({
                success: false,
                message: "Void reason required (min 3 chars)",
            });
        }

        const entry = await LedgerEntry.findById(id);
        try {
            assertManualEntry(entry);
        } catch (e) {
            return res.status(e.status || 400).json({ success: false, message: e.message });
        }

        entry.isVoid = true;
        entry.voidReason = reason;
        entry.voidedAt = new Date();
        entry.voidedBy = req.user?._id || null;
        await entry.save();

        res.status(200).json({
            success: true,
            data: toPublicEntry(entry),
            message: "Entry voided",
        });
    } catch (error) {
        next(error);
    }
};

/** POST /admin/accounts/day-book/sync — backfill company payments into ledger */
const syncDayBook = async (req, res, next) => {
    try {
        const result = await syncMissingFromPayments(req.user?._id || null);
        res.status(200).json({
            success: true,
            data: result,
            message: `Synced ${result.created} payment(s) into ledger`,
        });
    } catch (error) {
        next(error);
    }
};

module.exports = {
    getDayBookHandler,
    setOpeningBalance,
    createReceipt,
    createExpense,
    updateLedgerEntry,
    deleteLedgerEntry,
    voidLedgerEntry,
    syncDayBook,
    EXPENSE_CATEGORIES,
    RECEIPT_CATEGORIES,
    PAYMENT_METHODS,
};
