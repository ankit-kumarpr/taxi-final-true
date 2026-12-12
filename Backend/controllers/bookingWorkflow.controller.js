const Lead = require("../models/Lead");
const Quotation = require("../models/Quotation");
const Booking = require("../models/Booking");
const PaymentRecord = require("../models/PaymentRecord");
const Vendor = require("../models/Vendor");
const Driver = require("../models/Driver");
const Vehicle = require("../models/Vehicle");
const { allocateUniqueId } = require("../utils/idSeries");
const { logLeadActivity } = require("../utils/leadWorkflow");
const { uploadFile, isCloudinaryConfigured } = require("../config/cloudinary");
const { removeLocalFile } = require("../config/upload");
const {
    PAYMENT_MODES,
    COLLECTION_TYPES,
    PAYMENT_STATUSES,
} = require("../models/Booking");
const { PAID_TO, PAYMENT_METHODS } = require("../models/PaymentRecord");
const {
    getRazorpayInstance,
    verifyPaymentSignature,
    getRazorpayConfig,
} = require("../utils/razorpayClient");
const Company = require("../models/Company");
const { sendMailWithAttachment, getSmtpConfig } = require("../utils/mailer");
const {
    buildBookingConfirmMessages,
    buildAssignmentMessages,
} = require("../utils/bookingMessages");
const { postFromPayment } = require("../services/ledger.service");
const { notifyAdmins } = require("../services/notification.service");
const {
    syncFleetAvailabilityOnAssign,
    releaseFleetIfIdle,
} = require("../utils/fleetAvailability");

const findLeadByCode = async (code) => {
    const ref = String(code || "").trim();
    if (!ref || !ref.startsWith("led_")) return null;
    return Lead.findOne({ code: ref });
};

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

const PRE_BOOKING_STATUSES = ["NEW", "FOLLOW_UP", "QUOTATION_SENT"];

/** Attach assigned driver/vendor onto payment for accounts visibility */
const resolvePaymentFleet = async (lead) => {
    const out = {
        driver: null,
        vendor: null,
        driverName: "",
        driverPhone: "",
        vendorName: "",
    };
    if (!lead?.booking) return out;
    const booking = await Booking.findById(lead.booking)
        .populate("driver", "name phone code")
        .populate("vendor", "name code")
        .lean();
    if (!booking) return out;
    if (booking.driver) {
        out.driver = booking.driver._id || booking.driver;
        out.driverName = booking.driver.name || "";
        out.driverPhone = booking.driver.phone || "";
    }
    if (booking.vendor) {
        out.vendor = booking.vendor._id || booking.vendor;
        out.vendorName = booking.vendor.name || "";
    }
    return out;
};

const computePaymentPlan = (totalAmount, body = {}) => {
    const total = round2(totalAmount);
    const mode = String(body.paymentMode || "").toUpperCase();
    if (!PAYMENT_MODES.includes(mode)) {
        const err = new Error(`paymentMode must be one of: ${PAYMENT_MODES.join(", ")}`);
        err.status = 400;
        throw err;
    }

    const plan = {
        paymentMode: mode,
        totalAmount: total,
        collectionType: "FULL",
        advancePercent: 50,
        requiredAdvance: 0,
        companyPercent: 0,
        driverPercent: 0,
        companyShare: 0,
        driverShare: 0,
        companyCollectionType: "FULL",
        driverCollectionType: "FULL",
        companyAdvancePercent: 50,
        driverAdvancePercent: 50,
        companyRequiredAdvance: 0,
        driverRequiredAdvance: 0,
    };

    if (mode === "COMPANY" || mode === "DRIVER") {
        const ct = String(body.collectionType || "FULL").toUpperCase();
        if (!COLLECTION_TYPES.includes(ct)) {
            const err = new Error("collectionType must be FULL or HALF");
            err.status = 400;
            throw err;
        }
        plan.collectionType = ct;
        plan.advancePercent =
            ct === "HALF"
                ? Math.min(100, Math.max(0, Number(body.advancePercent) || 50))
                : 100;
        plan.requiredAdvance = round2((total * plan.advancePercent) / 100);
        if (mode === "COMPANY") {
            plan.companyShare = total;
            plan.companyRequiredAdvance = plan.requiredAdvance;
            plan.companyCollectionType = ct;
            plan.companyAdvancePercent = plan.advancePercent;
        } else {
            plan.driverShare = total;
            plan.driverRequiredAdvance = plan.requiredAdvance;
            plan.driverCollectionType = ct;
            plan.driverAdvancePercent = plan.advancePercent;
        }
    } else {
        const cp = Number(body.companyPercent);
        const dp = Number(body.driverPercent);
        if (!Number.isFinite(cp) || !Number.isFinite(dp) || Math.abs(cp + dp - 100) > 0.01) {
            const err = new Error("Company percentage + Driver percentage must equal 100");
            err.status = 400;
            throw err;
        }
        plan.companyPercent = cp;
        plan.driverPercent = dp;
        plan.companyShare = round2((total * cp) / 100);
        plan.driverShare = round2((total * dp) / 100);

        const cct = String(body.companyCollectionType || "FULL").toUpperCase();
        const dct = String(body.driverCollectionType || "FULL").toUpperCase();
        if (!COLLECTION_TYPES.includes(cct) || !COLLECTION_TYPES.includes(dct)) {
            const err = new Error("company/driver collectionType must be FULL or HALF");
            err.status = 400;
            throw err;
        }
        plan.companyCollectionType = cct;
        plan.driverCollectionType = dct;
        plan.companyAdvancePercent =
            cct === "HALF"
                ? Math.min(100, Math.max(0, Number(body.companyAdvancePercent) || 50))
                : 100;
        plan.driverAdvancePercent =
            dct === "HALF"
                ? Math.min(100, Math.max(0, Number(body.driverAdvancePercent) || 50))
                : 100;
        plan.companyRequiredAdvance = round2(
            (plan.companyShare * plan.companyAdvancePercent) / 100
        );
        // BOTH: company share due now; driver share stays pending for later
        plan.driverRequiredAdvance = 0;
        plan.requiredAdvance = plan.companyRequiredAdvance;
    }

    return plan;
};

const sumPayments = async (leadId) => {
    const rows = await PaymentRecord.find({ lead: leadId, isVoid: false });
    let companyReceived = 0;
    let driverReceived = 0;
    for (const r of rows) {
        if (r.paidTo === "COMPANY") companyReceived += r.amount;
        if (r.paidTo === "DRIVER") driverReceived += r.amount;
    }
    return {
        companyReceived: round2(companyReceived),
        driverReceived: round2(driverReceived),
        totalReceived: round2(companyReceived + driverReceived),
        records: rows,
    };
};

const derivePaymentStatus = (total, received) => {
    if (received <= 0) return "UNPAID";
    if (received + 0.001 >= total) return "PAID";
    return "PARTIALLY_PAID";
};

const approveCustomer = async (req, res, next) => {
    try {
        const lead = await findLeadByCode(req.params.code);
        if (!lead) return res.status(404).json({ success: false, message: "Lead not found" });
        if (!PRE_BOOKING_STATUSES.includes(lead.status)) {
            return res.status(400).json({
                success: false,
                message: "Customer approval is available after quotation workflow",
            });
        }

        let quotation = null;
        if (req.body?.quotationId) {
            quotation = await Quotation.findOne({
                _id: req.body.quotationId,
                lead: lead._id,
                isDeleted: false,
            });
        } else if (lead.acceptedQuotation) {
            quotation = await Quotation.findById(lead.acceptedQuotation);
        } else {
            quotation = await Quotation.findOne({
                lead: lead._id,
                isActiveAccepted: true,
                isDeleted: false,
            });
        }

        if (!quotation) {
            return res.status(400).json({
                success: false,
                message: "Select / accept a quotation before proceeding to booking",
            });
        }

        await Quotation.updateMany(
            { lead: lead._id, _id: { $ne: quotation._id } },
            { $set: { isActiveAccepted: false } }
        );
        if (quotation.status !== "ACCEPTED") {
            quotation.status = "ACCEPTED";
            quotation.acceptedAt = new Date();
        }
        quotation.isActiveAccepted = true;
        await quotation.save();

        lead.customerApproved = true;
        lead.customerApprovedAt = new Date();
        lead.customerApprovedBy = req.user?._id || null;
        lead.acceptedQuotation = quotation._id;
        await lead.save();

        await logLeadActivity({
            leadId: lead._id,
            type: "BOOKING",
            title: "Customer approved — proceed to booking",
            message: "Internal approval (lead status unchanged)",
            meta: { quotationId: quotation._id },
            userId: req.user?._id,
        });

        res.status(200).json({
            success: true,
            data: {
                customerApproved: true,
                acceptedQuotation: quotation._id,
                leadStatus: lead.status,
            },
            message: "Customer approved",
        });
    } catch (error) {
        next(error);
    }
};

const saveFinalTripDetails = async (req, res, next) => {
    try {
        const lead = await findLeadByCode(req.params.code);
        if (!lead) return res.status(404).json({ success: false, message: "Lead not found" });
        if (!lead.customerApproved) {
            return res.status(400).json({
                success: false,
                message: "Customer approval required before final trip details",
            });
        }

        const body = req.body || {};
        const same =
            body.locationsSameAsLead === true ||
            String(body.locationsSameAsLead).toLowerCase() === "yes" ||
            String(body.locationsSameAsLead) === "1";

        const pickup = same
            ? lead.pickupLocation
            : String(body.pickupAddress || "").trim();
        const drop = same ? lead.dropLocation : String(body.dropAddress || "").trim();
        if (!pickup || !drop) {
            return res.status(400).json({
                success: false,
                message: "Pickup and drop addresses are required",
            });
        }

        const travelDate = body.travelDate
            ? new Date(body.travelDate)
            : lead.travelDate;
        if (!travelDate || Number.isNaN(travelDate.getTime())) {
            return res.status(400).json({ success: false, message: "Valid travel date required" });
        }

        lead.finalTrip = {
            locationsSameAsLead: same,
            pickupAddress: pickup,
            dropAddress: drop,
            travelDate,
            travelEndDate: body.travelEndDate
                ? new Date(body.travelEndDate)
                : lead.travelEndDate || null,
            pickupTime: String(body.pickupTime || lead.travelTime || "").trim(),
            travelType: String(body.travelType || "").trim(),
            vehicleType: String(body.vehicleType || "").trim(),
            totalDays: Math.max(1, Number(body.totalDays) || lead.totalDays || 1),
            specialNotes: String(body.specialNotes || lead.remark || "").trim(),
            verifiedAt: new Date(),
            verifiedBy: req.user?._id || null,
        };
        await lead.save();

        await logLeadActivity({
            leadId: lead._id,
            type: "BOOKING",
            title: "Final trip details verified",
            meta: { finalTrip: lead.finalTrip },
            userId: req.user?._id,
        });

        res.status(200).json({
            success: true,
            data: lead.finalTrip,
            message: "Final trip details saved",
        });
    } catch (error) {
        next(error);
    }
};

const uploadLeadDocument = async (req, res, next) => {
    try {
        const lead = await findLeadByCode(req.params.code);
        if (!lead) return res.status(404).json({ success: false, message: "Lead not found" });

        const file = req.file || req.files?.document?.[0] || req.files?.file?.[0];
        if (!file) {
            return res.status(400).json({ success: false, message: "Document file is required" });
        }

        const name = String(req.body?.documentName || req.body?.name || file.originalname || "Document").trim();

        if (!isCloudinaryConfigured()) {
            removeLocalFile(file);
            return res.status(500).json({
                success: false,
                message: "Cloudinary is not configured for document uploads",
            });
        }

        let media;
        try {
            const uploaded = await uploadFile(file.path, {
                folder: "taxi/lead-documents",
                mimeType: file.mimetype,
            });
            media = {
                name,
                url: uploaded.url,
                publicId: uploaded.publicId,
                resourceType: uploaded.resourceType,
                originalName: file.originalname,
                mimeType: file.mimetype,
                size: file.size,
                uploadedAt: new Date(),
                uploadedBy: req.user?._id || null,
            };
        } finally {
            removeLocalFile(file);
        }

        lead.documents = lead.documents || [];
        lead.documents.push(media);
        await lead.save();

        await logLeadActivity({
            leadId: lead._id,
            type: "DOCUMENT",
            title: "Document uploaded",
            message: name,
            userId: req.user?._id,
        });

        res.status(201).json({
            success: true,
            data: media,
            message: "Document uploaded",
        });
    } catch (error) {
        next(error);
    }
};

const configurePayment = async (req, res, next) => {
    try {
        const lead = await findLeadByCode(req.params.code);
        if (!lead) return res.status(404).json({ success: false, message: "Lead not found" });
        if (!lead.customerApproved || !lead.acceptedQuotation) {
            return res.status(400).json({
                success: false,
                message: "Accept quotation and approve customer before payment config",
            });
        }
        if (!lead.finalTrip?.verifiedAt) {
            return res.status(400).json({
                success: false,
                message: "Verify final trip details before payment configuration",
            });
        }

        const quotation = await Quotation.findById(lead.acceptedQuotation);
        if (!quotation) {
            return res.status(400).json({ success: false, message: "Accepted quotation missing" });
        }

        const plan = computePaymentPlan(quotation.grandTotal, req.body || {});
        lead.paymentConfig = plan;
        await lead.save();

        await logLeadActivity({
            leadId: lead._id,
            type: "PAYMENT",
            title: "Payment mode configured",
            message: plan.paymentMode,
            meta: plan,
            userId: req.user?._id,
        });

        const sums = await sumPayments(lead._id);
        res.status(200).json({
            success: true,
            data: { ...plan, ...sums, paymentStatus: derivePaymentStatus(plan.totalAmount, sums.totalReceived) },
            message: "Payment configuration saved",
        });
    } catch (error) {
        if (error.status) {
            return res.status(error.status).json({ success: false, message: error.message });
        }
        next(error);
    }
};

const recordPayment = async (req, res, next) => {
    try {
        const lead = await findLeadByCode(req.params.code);
        if (!lead) return res.status(404).json({ success: false, message: "Lead not found" });
        if (!lead.paymentConfig) {
            return res.status(400).json({
                success: false,
                message: "Configure payment mode before recording payments",
            });
        }

        const amount = round2(req.body?.amount);
        if (!(amount > 0)) {
            return res.status(400).json({ success: false, message: "Valid payment amount required" });
        }
        const paidTo = String(req.body?.paidTo || "").toUpperCase();
        if (!PAID_TO.includes(paidTo)) {
            return res.status(400).json({
                success: false,
                message: `paidTo must be ${PAID_TO.join(" or ")}`,
            });
        }
        const paymentMethod = String(req.body?.paymentMethod || "").toUpperCase();
        if (!PAYMENT_METHODS.includes(paymentMethod)) {
            return res.status(400).json({
                success: false,
                message: `paymentMethod must be one of: ${PAYMENT_METHODS.join(", ")}`,
            });
        }

        const mode = lead.paymentConfig.paymentMode;
        if (mode === "COMPANY" && paidTo !== "COMPANY") {
            return res.status(400).json({ success: false, message: "Payments must go to COMPANY for this plan" });
        }
        if (mode === "DRIVER" && paidTo !== "DRIVER") {
            return res.status(400).json({ success: false, message: "Payments must go to DRIVER for this plan" });
        }

        let proof = {};
        const file = req.file || req.files?.proof?.[0];
        if (file) {
            if (!isCloudinaryConfigured()) {
                removeLocalFile(file);
                return res.status(500).json({
                    success: false,
                    message: "Cloudinary is not configured for payment proof",
                });
            }
            try {
                const uploaded = await uploadFile(file.path, {
                    folder: "taxi/payment-proofs",
                    mimeType: file.mimetype,
                });
                proof = {
                    url: uploaded.url,
                    publicId: uploaded.publicId,
                    resourceType: uploaded.resourceType,
                    originalName: file.originalname,
                    mimeType: file.mimetype,
                    size: file.size,
                    uploadedAt: new Date(),
                };
            } finally {
                removeLocalFile(file);
            }
        }

        const fleet = await resolvePaymentFleet(lead);
        const record = await PaymentRecord.create({
            lead: lead._id,
            booking: lead.booking || null,
            amount,
            paidTo,
            driver: fleet.driver,
            vendor: fleet.vendor,
            driverName: fleet.driverName,
            driverPhone: fleet.driverPhone,
            vendorName: fleet.vendorName,
            paymentMethod,
            transactionReference: String(req.body?.transactionReference || "").trim(),
            paymentDate: req.body?.paymentDate ? new Date(req.body.paymentDate) : new Date(),
            notes: String(req.body?.notes || "").trim(),
            proof,
            recordedBy: req.user?._id || null,
        });

        await postFromPayment(
            { ...record.toObject(), lead: { _id: lead._id, name: lead.name || "" } },
            req.user?._id || null
        );

        await logLeadActivity({
            leadId: lead._id,
            type: "PAYMENT",
            title: `Payment recorded — ${paidTo}`,
            message: fleet.driverName
                ? `₹${amount}${paidTo === "DRIVER" ? ` → ${fleet.driverName}` : ""}`
                : `₹${amount}`,
            meta: {
                paymentId: record._id,
                driverId: fleet.driver,
                driverName: fleet.driverName,
                vendorName: fleet.vendorName,
            },
            userId: req.user?._id,
        });

        await notifyAdmins("PAYMENTS", {
            title: `Payment ₹${amount} → ${paidTo}`,
            message: `${lead.uniqueId || lead.code} — ${lead.name || ""} · ${paymentMethod}${
                paidTo === "DRIVER" && fleet.driverName ? ` · ${fleet.driverName}` : ""
            }`,
            link: `/leads/${lead.code}?tab=booking`,
            meta: { paymentId: record._id, paidTo, amount },
            excludeUserId: req.user?._id,
        });

        const summary = await getPaymentSummaryData(lead);
        await syncBookingPayments(lead, summary);
        res.status(201).json({
            success: true,
            data: { record, summary },
            message: "Payment recorded",
        });
    } catch (error) {
        next(error);
    }
};

const getPaymentSummaryData = async (lead) => {
    const plan = lead.paymentConfig || {};
    const sums = await sumPayments(lead._id);
    let total = round2(plan.totalAmount || 0);
    let companyShare = round2(plan.companyShare || 0);
    let driverShare = round2(plan.driverShare || 0);

    if (lead.booking) {
        const booking = await Booking.findById(lead.booking).lean();
        if (booking) {
            total = round2(booking.totalAmount || total);
            companyShare = round2(booking.companyShare || companyShare);
            driverShare = round2(booking.driverShare || driverShare);
        }
    }

    const companyPending = round2(companyShare - sums.companyReceived);
    const driverPending = round2(driverShare - sums.driverReceived);
    return {
        ...plan,
        totalAmount: total,
        companyShare,
        driverShare,
        companyReceived: sums.companyReceived,
        driverReceived: sums.driverReceived,
        totalReceived: sums.totalReceived,
        companyPending: Math.max(0, companyPending),
        driverPending: Math.max(0, driverPending),
        totalPending: Math.max(0, round2(total - sums.totalReceived)),
        paymentStatus: derivePaymentStatus(total, sums.totalReceived),
        fullyPaid: sums.totalReceived + 0.001 >= total,
        requiredAdvanceMet:
            plan.paymentMode === "BOTH"
                ? sums.companyReceived + 0.001 >= (plan.companyRequiredAdvance || 0)
                : sums.companyReceived + 0.001 >= (plan.companyRequiredAdvance || 0) &&
                  sums.driverReceived + 0.001 >= (plan.driverRequiredAdvance || 0) &&
                  sums.totalReceived + 0.001 >= (plan.requiredAdvance || 0),
        records: sums.records,
    };
};

const syncBookingPayments = async (lead, summary) => {
    if (!lead?.booking) return null;
    return Booking.findByIdAndUpdate(
        lead.booking,
        {
            $set: {
                companyReceived: summary.companyReceived,
                driverReceived: summary.driverReceived,
                totalReceived: summary.totalReceived,
                paymentStatus: summary.paymentStatus,
            },
        },
        { returnDocument: "after" }
    );
};

const getPaymentSummary = async (req, res, next) => {
    try {
        const lead = await findLeadByCode(req.params.code);
        if (!lead) return res.status(404).json({ success: false, message: "Lead not found" });
        const summary = await getPaymentSummaryData(lead);
        res.status(200).json({ success: true, data: summary });
    } catch (error) {
        next(error);
    }
};

const buildBookingPayload = ({
    lead,
    quotation,
    plan,
    summary,
    uniqueId,
    userId,
}) => {
    const ft = lead.finalTrip;
    return {
        uniqueId,
        lead: lead._id,
        quotation: quotation._id,
        status: "CONFIRMED",
        customerName: quotation.customerName,
        customerPhone: quotation.customerPhone,
        customerEmail: quotation.customerEmail || lead.email || "",
        travelDate: ft.travelDate,
        travelEndDate: ft.travelEndDate || null,
        pickupTime: ft.pickupTime,
        pickupAddress: ft.pickupAddress,
        dropAddress: ft.dropAddress,
        locationsSameAsLead: ft.locationsSameAsLead,
        travelType: ft.travelType || quotation.travelType,
        vehicleType: ft.vehicleType || quotation.vehicleType,
        totalDays: ft.totalDays || 1,
        specialNotes: ft.specialNotes || "",
        totalAmount: plan.totalAmount,
        paymentMode: plan.paymentMode,
        collectionType: plan.collectionType || "FULL",
        advancePercent: plan.advancePercent || 50,
        requiredAdvance: plan.requiredAdvance || 0,
        companyPercent: plan.companyPercent || 0,
        driverPercent: plan.driverPercent || 0,
        companyShare: plan.companyShare || 0,
        driverShare: plan.driverShare || 0,
        companyCollectionType: plan.companyCollectionType || "",
        driverCollectionType: plan.driverCollectionType || "",
        companyAdvancePercent: plan.companyAdvancePercent || 50,
        driverAdvancePercent: plan.driverAdvancePercent || 50,
        companyRequiredAdvance: plan.companyRequiredAdvance || 0,
        driverRequiredAdvance: plan.driverRequiredAdvance || 0,
        companyReceived: summary.companyReceived,
        driverReceived: summary.driverReceived,
        totalReceived: summary.totalReceived,
        paymentStatus: summary.paymentStatus,
        documents: (lead.documents || []).map((d) => ({
            key: "document",
            name: d.name,
            url: d.url,
            publicId: d.publicId,
            resourceType: d.resourceType,
            originalName: d.originalName,
            mimeType: d.mimeType,
            size: d.size,
            uploadedAt: d.uploadedAt,
            uploadedBy: d.uploadedBy,
        })),
        assignmentStatus: "UNASSIGNED",
        vendor: null,
        driver: null,
        vehicle: null,
        confirmedAt: new Date(),
        confirmedBy: userId || null,
        createdBy: userId || null,
    };
};

const getCompanyDoc = async () => {
    try {
        return await Company.findOne({ key: "default" }).lean();
    } catch {
        return null;
    }
};

const sendBookingConfirmEmail = async ({ booking, payments = [] }) => {
    const to = String(booking.customerEmail || "").trim().toLowerCase();
    if (!to) {
        return { sent: false, reason: "Customer email missing" };
    }
    const smtp = await getSmtpConfig();
    if (!smtp.configured) {
        return { sent: false, reason: "Email not configured" };
    }
    const company = await getCompanyDoc();
    const msgs = buildBookingConfirmMessages({
        companyName: company?.name || "",
        companyPhone: company?.phone || "",
        companyEmail: company?.email || "",
        customerName: booking.customerName,
        bookingNo: booking.uniqueId || booking.code,
        travelDate: booking.travelDate,
        pickupAddress: booking.pickupAddress,
        dropAddress: booking.dropAddress,
        vehicleType: booking.vehicleType,
        totalAmount: booking.totalAmount,
        totalReceived: booking.totalReceived,
        totalPending: round2(booking.totalAmount - booking.totalReceived),
        paymentStatus: booking.paymentStatus,
        payments: payments.map((p) => ({
            amount: p.amount,
            paymentMethod: p.paymentMethod,
            transactionReference: p.transactionReference,
            paidTo: p.paidTo,
        })),
    });
    const info = await sendMailWithAttachment({
        to,
        subject: msgs.emailSubject,
        text: msgs.email,
    });
    return { sent: true, messageId: info.messageId || "", to };
};

const confirmBooking = async (req, res, next) => {
    try {
        const lead = await findLeadByCode(req.params.code);
        if (!lead) {
            return res.status(404).json({ success: false, message: "Lead not found" });
        }

        if (lead.booking) {
            return res.status(409).json({
                success: false,
                message: "Booking already confirmed for this lead",
            });
        }
        if (!PRE_BOOKING_STATUSES.includes(lead.status)) {
            return res.status(400).json({
                success: false,
                message: "Lead must be NEW / FOLLOW_UP / QUOTATION_SENT before confirmation",
            });
        }
        if (!lead.customerApproved || !lead.acceptedQuotation) {
            return res.status(400).json({
                success: false,
                message: "Customer approval and accepted quotation are required",
            });
        }
        if (!lead.finalTrip?.verifiedAt) {
            return res.status(400).json({
                success: false,
                message: "Final trip details must be verified",
            });
        }
        if (!lead.paymentConfig) {
            return res.status(400).json({
                success: false,
                message: "Payment configuration is required",
            });
        }

        const summary = await getPaymentSummaryData(lead);
        const requireAdvance = process.env.REQUIRE_ADVANCE_ON_CONFIRM === "true";
        if (requireAdvance && !summary.requiredAdvanceMet) {
            return res.status(400).json({
                success: false,
                message: "Required advance has not been received",
                data: summary,
            });
        }

        const quotation = await Quotation.findById(lead.acceptedQuotation);
        if (!quotation || !quotation.isActiveAccepted) {
            return res.status(400).json({
                success: false,
                message: "Active accepted quotation is required",
            });
        }

        // Atomic claim — prevents duplicate booking on concurrent confirms
        const claimed = await Lead.findOneAndUpdate(
            { _id: lead._id, booking: null, status: lead.status },
            { $set: { status: "UNASSIGNED" } },
            { returnDocument: "after" }
        );
        if (!claimed) {
            return res.status(409).json({
                success: false,
                message: "Booking already confirmed or lead status changed",
            });
        }

        const uniqueId = await allocateUniqueId("booking");
        const plan = lead.paymentConfig;
        const prevStatus = lead.status;
        let booking;

        try {
            booking = await Booking.create(
                buildBookingPayload({
                    lead,
                    quotation,
                    plan,
                    summary,
                    uniqueId,
                    userId: req.user?._id,
                })
            );
        } catch (createErr) {
            // Roll back status claim if booking insert fails
            await Lead.updateOne(
                { _id: lead._id, status: "UNASSIGNED", booking: null },
                { $set: { status: prevStatus } }
            );
            throw createErr;
        }

        await PaymentRecord.updateMany(
            { lead: lead._id, booking: null },
            { $set: { booking: booking._id } }
        );

        await Lead.updateOne(
            { _id: lead._id },
            { $set: { booking: booking._id, status: "UNASSIGNED" } }
        );

        const payments = await PaymentRecord.find({
            lead: lead._id,
            isVoid: false,
        }).sort({ paymentDate: -1 });

        await logLeadActivity({
            leadId: lead._id,
            type: "STATUS_CHANGE",
            title: `Status: ${prevStatus} → UNASSIGNED`,
            message: "Booking confirmed — awaiting fleet assignment",
            previousStatus: prevStatus,
            newStatus: "UNASSIGNED",
            reason: "Booking confirmed",
            meta: { bookingId: booking._id, uniqueId },
            userId: req.user?._id,
        });
        await logLeadActivity({
            leadId: lead._id,
            type: "BOOKING",
            title: "Booking confirmed",
            message: uniqueId,
            meta: {
                bookingId: booking._id,
                uniqueId,
                totalAmount: booking.totalAmount,
                totalReceived: booking.totalReceived,
                paymentStatus: booking.paymentStatus,
                paymentCount: payments.length,
            },
            userId: req.user?._id,
        });

        let confirmEmail = { sent: false };
        try {
            confirmEmail = await sendBookingConfirmEmail({ booking, payments });
            await logLeadActivity({
                leadId: lead._id,
                type: "BOOKING",
                title: confirmEmail.sent
                    ? "Booking confirmation email sent"
                    : "Booking confirmation email skipped",
                message: confirmEmail.sent
                    ? confirmEmail.to
                    : confirmEmail.reason || "Not sent",
                meta: confirmEmail,
                userId: req.user?._id,
            });
        } catch (mailErr) {
            confirmEmail = { sent: false, reason: mailErr.message || "Email failed" };
            await logLeadActivity({
                leadId: lead._id,
                type: "BOOKING",
                title: "Booking confirmation email failed",
                message: confirmEmail.reason,
                meta: confirmEmail,
                userId: req.user?._id,
            });
        }

        await notifyAdmins("BOOKINGS", {
            title: "Booking confirmed",
            message: `${booking.uniqueId || booking.code} — ${lead.name || lead.uniqueId || ""}`,
            link: `/leads/${lead.code}?tab=booking`,
            meta: { bookingId: booking._id, leadCode: lead.code },
            excludeUserId: req.user?._id,
        });
        await notifyAdmins("LEADS", {
            title: "Lead → UNASSIGNED",
            message: `${lead.uniqueId || lead.code} — booking confirmed`,
            link: `/leads/${lead.code}?tab=booking`,
            meta: { leadCode: lead.code, status: "UNASSIGNED" },
            excludeUserId: req.user?._id,
        });

        res.status(201).json({
            success: true,
            data: {
                booking,
                payments,
                confirmEmail,
                paymentSummary: {
                    totalAmount: booking.totalAmount,
                    totalReceived: booking.totalReceived,
                    totalPending: round2(booking.totalAmount - booking.totalReceived),
                    companyPending: round2(booking.companyShare - booking.companyReceived),
                    driverPending: round2(booking.driverShare - booking.driverReceived),
                    paymentStatus: booking.paymentStatus,
                },
            },
            message: "Booking confirmed — lead moved to Unassigned",
        });
    } catch (error) {
        if (error?.code === 11000) {
            return res.status(409).json({
                success: false,
                message: "Duplicate booking prevented",
            });
        }
        next(error);
    }
};

const resolveByCodeOrId = async (Model, ref, label) => {
    const value = String(ref || "").trim();
    if (!value) {
        const err = new Error(`${label} is required`);
        err.status = 400;
        throw err;
    }
    let doc = null;
    if (value.match(/^[a-f\d]{24}$/i)) {
        doc = await Model.findById(value);
    }
    if (!doc) {
        doc = await Model.findOne({ code: value });
    }
    if (!doc && Model.modelName === "Vehicle") {
        doc = await Model.findOne({ vehicleNumber: value.toUpperCase() });
    }
    if (!doc) {
        const err = new Error(`${label} not found`);
        err.status = 404;
        throw err;
    }
    return doc;
};

/** POST /admin/leads/:code/assign-fleet */
const assignFleet = async (req, res, next) => {
    try {
        const lead = await findLeadByCode(req.params.code);
        if (!lead) {
            return res.status(404).json({ success: false, message: "Lead not found" });
        }
        if (!lead.booking) {
            return res.status(400).json({
                success: false,
                message: "Confirm booking before assigning vendor / driver / vehicle",
            });
        }

        const allowStatuses = ["UNASSIGNED", "ASSIGNED", "CONFIRMED", "TRIP_STARTED"];
        if (!allowStatuses.includes(lead.status)) {
            return res.status(400).json({
                success: false,
                message:
                    "Fleet can be changed only before trip complete (Unassigned / Assigned / Trip started)",
            });
        }

        const tripAlreadyStarted = lead.status === "TRIP_STARTED";
        const changeReason = String(req.body?.changeReason || req.body?.reason || "").trim();
        if (tripAlreadyStarted && changeReason.length < 3) {
            return res.status(400).json({
                success: false,
                message: "Reason required to change vendor / driver / vehicle after trip start",
            });
        }

        const vendorRaw = String(req.body?.vendorCode || req.body?.vendor || "").trim();
        const isOtherVendor = ["", "other", "__other__", "none", "unassigned"].includes(
            vendorRaw.toLowerCase()
        );
        const vendor = isOtherVendor
            ? null
            : await resolveByCodeOrId(Vendor, vendorRaw, "Vendor");
        const driver = await resolveByCodeOrId(
            Driver,
            req.body?.driverCode || req.body?.driver,
            "Driver"
        );
        const vehicle = await resolveByCodeOrId(
            Vehicle,
            req.body?.vehicleCode || req.body?.vehicle || req.body?.vehicleNumber,
            "Vehicle"
        );
        await vehicle.populate("category", "name");
        const assignedVehicleType = String(
            vehicle.category?.name || vehicle.makerModel || ""
        ).trim();

        if (driver.status === "INACTIVE") {
            return res.status(400).json({ success: false, message: "Driver is inactive" });
        }
        if (vehicle.status && vehicle.status !== "ACTIVE") {
            return res.status(400).json({
                success: false,
                message: `Vehicle status is ${vehicle.status}`,
            });
        }

        const driverVendorId = driver.vendor ? String(driver.vendor._id || driver.vendor) : "";
        const vehicleVendorId = vehicle.vendor
            ? String(vehicle.vendor._id || vehicle.vendor)
            : "";
        if (isOtherVendor) {
            if (driverVendorId) {
                return res.status(400).json({
                    success: false,
                    message:
                        "Selected driver belongs to a vendor — pick that vendor, or choose a single (unassigned) driver under Other",
                });
            }
            if (vehicleVendorId) {
                return res.status(400).json({
                    success: false,
                    message:
                        "Selected vehicle belongs to a vendor — pick that vendor, or choose an unassigned vehicle under Other",
                });
            }
        } else {
            const selectedVendorId = String(vendor._id);
            if (!driverVendorId || driverVendorId !== selectedVendorId) {
                return res.status(400).json({
                    success: false,
                    message: "Driver must belong to the selected vendor",
                });
            }
            if (!vehicleVendorId || vehicleVendorId !== selectedVendorId) {
                return res.status(400).json({
                    success: false,
                    message: "Vehicle must belong to the selected vendor",
                });
            }
        }

        const booking = await Booking.findById(lead.booking);
        if (!booking) {
            return res.status(404).json({ success: false, message: "Booking not found" });
        }

        const previousFleet = {
            vendor: booking.vendor ? String(booking.vendor) : null,
            driver: booking.driver ? String(booking.driver) : null,
            vehicle: booking.vehicle ? String(booking.vehicle) : null,
            vehicleType: booking.vehicleType || "",
        };

        booking.vendor = vendor?._id || null;
        booking.driver = driver._id;
        booking.vehicle = vehicle._id;
        if (assignedVehicleType) booking.vehicleType = assignedVehicleType;
        booking.assignmentStatus = "ASSIGNED";
        booking.assignedAt = new Date();
        booking.assignedBy = req.user?._id || null;
        if (tripAlreadyStarted) {
            booking.fleetChangeReason = changeReason;
            booking.fleetChangedAt = new Date();
            booking.fleetChangedBy = req.user?._id || null;
        }
        await booking.save();

        await syncFleetAvailabilityOnAssign({
            bookingId: booking._id,
            previousDriverId: previousFleet.driver,
            previousVehicleId: previousFleet.vehicle,
            nextDriverId: driver._id,
            nextVehicleId: vehicle._id,
        });

        const prevStatus = lead.status;
        // Keep TRIP_STARTED; only move Unassigned/Confirmed → Assigned
        if (!tripAlreadyStarted && lead.status !== "ASSIGNED") {
            lead.status = "ASSIGNED";
            await lead.save();
        }

        if (prevStatus !== "ASSIGNED" && !tripAlreadyStarted) {
            await logLeadActivity({
                leadId: lead._id,
                type: "STATUS_CHANGE",
                title: `Status: ${prevStatus} → ASSIGNED`,
                message: "Vendor, driver and vehicle assigned",
                previousStatus: prevStatus,
                newStatus: "ASSIGNED",
                reason: "Fleet assigned",
                meta: {
                    vendorId: vendor?._id || null,
                    driverId: driver._id,
                    vehicleId: vehicle._id,
                },
                userId: req.user?._id,
            });
        }

        await logLeadActivity({
            leadId: lead._id,
            type: "BOOKING",
            title: tripAlreadyStarted ? "Fleet changed after trip start" : "Fleet assigned",
            message: tripAlreadyStarted
                ? `${driver.name} · ${vehicle.vehicleNumber} — Reason: ${changeReason}`
                : `${driver.name} · ${vehicle.vehicleNumber}`,
            reason: tripAlreadyStarted ? changeReason : undefined,
            meta: {
                afterTripStart: tripAlreadyStarted,
                changeReason: tripAlreadyStarted ? changeReason : undefined,
                previousFleet,
                vendor: vendor
                    ? { id: vendor._id, name: vendor.name, code: vendor.code }
                    : { id: null, name: "Other", code: "other" },
                driver: {
                    id: driver._id,
                    name: driver.name,
                    phone: driver.phone,
                    code: driver.code,
                },
                vehicle: {
                    id: vehicle._id,
                    vehicleNumber: vehicle.vehicleNumber,
                    code: vehicle.code,
                    vehicleType: assignedVehicleType || booking.vehicleType || "",
                },
            },
            userId: req.user?._id,
        });

        const company = await getCompanyDoc();
        const msgs = buildAssignmentMessages({
            companyName: company?.name || "",
            companyPhone: company?.phone || "",
            companyEmail: company?.email || "",
            customerName: booking.customerName,
            bookingNo: booking.uniqueId || booking.code,
            travelDate: booking.travelDate,
            pickupAddress: booking.pickupAddress,
            pickupTime: booking.pickupTime,
            dropAddress: booking.dropAddress,
            driverName: driver.name,
            driverPhone: driver.phone,
            vehicleNumber: vehicle.vehicleNumber,
            vehicleType:
                assignedVehicleType || booking.vehicleType || "",
            vendorName: vendor?.name || "",
        });

        // Auto-notify by default (opt-out only if client sends false)
        const flagOff = (v) =>
            v === false ||
            String(v).toLowerCase() === "false" ||
            String(v) === "0";
        const notifyEmail = !flagOff(req.body?.notifyEmail);
        const notifyWhatsApp = !flagOff(req.body?.notifyWhatsApp);
        const notifySms = !flagOff(req.body?.notifySms);

        const notifications = {
            email: { sent: false },
            whatsapp: { sent: false, shareUrl: "" },
            sms: { sent: false, shareUrl: "", message: "" },
        };

        const emailBody = tripAlreadyStarted
            ? `${msgs.email}\n\nNote: Assignment updated after trip start.\nReason: ${changeReason}\n`
            : msgs.email;
        const emailSubject = tripAlreadyStarted
            ? `Trip assignment updated — ${booking.uniqueId || booking.code || ""} | ${
                  company?.name || "Taxi CRM"
              }`.trim()
            : msgs.emailSubject;

        if (notifyEmail) {
            const emailTo = String(booking.customerEmail || lead.email || "")
                .trim()
                .toLowerCase();
            if (!emailTo) {
                notifications.email = { sent: false, reason: "Customer email missing" };
            } else {
                try {
                    const smtp = await getSmtpConfig();
                    if (!smtp.configured) {
                        notifications.email = { sent: false, reason: "Email not configured" };
                    } else {
                        const info = await sendMailWithAttachment({
                            to: emailTo,
                            subject: emailSubject,
                            text: emailBody,
                        });
                        notifications.email = {
                            sent: true,
                            to: emailTo,
                            messageId: info.messageId || "",
                        };
                    }
                } catch (e) {
                    notifications.email = { sent: false, reason: e.message || "Email failed" };
                }
            }
        } else {
            notifications.email = { sent: false, reason: "Email skipped by request" };
        }

        const phone = String(booking.customerPhone || lead.phone || "")
            .replace(/\D/g, "")
            .slice(-10);
        const waText = tripAlreadyStarted
            ? `${msgs.whatsapp}\n\nUpdated after trip start. Reason: ${changeReason}`
            : msgs.whatsapp;
        const smsText = tripAlreadyStarted
            ? `Booking ${booking.uniqueId || ""} updated: Driver ${driver.name} ${driver.phone}, Vehicle ${
                  vehicle.vehicleNumber
              }. Reason: ${changeReason}`.slice(0, 160)
            : msgs.sms;

        if (notifyWhatsApp) {
            if (phone.length === 10) {
                const shareUrl = `https://wa.me/91${phone}?text=${encodeURIComponent(waText)}`;
                notifications.whatsapp = {
                    sent: true,
                    shareUrl,
                    recipient: phone,
                    mode: "manual_link",
                    auto: true,
                };
            } else {
                notifications.whatsapp = {
                    sent: false,
                    reason: "Valid 10-digit mobile required",
                };
            }
        }

        if (notifySms) {
            if (phone.length === 10) {
                const shareUrl = `sms:+91${phone}?body=${encodeURIComponent(smsText)}`;
                notifications.sms = {
                    sent: true,
                    shareUrl,
                    message: smsText,
                    recipient: phone,
                    mode: "manual_link",
                    auto: true,
                    note:
                        process.env.SMS_API_KEY || process.env.SMS_PROVIDER_URL
                            ? "Open SMS link or use provider"
                            : "SMS gateway not configured — use share link",
                };
            } else {
                notifications.sms = {
                    sent: false,
                    reason: "Valid 10-digit mobile required",
                };
            }
        }

        await logLeadActivity({
            leadId: lead._id,
            type: "BOOKING",
            title: "Assignment notifications",
            message: [
                notifyEmail
                    ? notifications.email.sent
                        ? "Email sent"
                        : `Email: ${notifications.email.reason || "failed"}`
                    : "Email off",
                notifyWhatsApp
                    ? notifications.whatsapp.sent
                        ? "WhatsApp link ready"
                        : notifications.whatsapp.reason
                    : "WhatsApp off",
                notifySms
                    ? notifications.sms.sent
                        ? "SMS link ready"
                        : notifications.sms.reason
                    : "SMS off",
            ].join(" · "),
            meta: notifications,
            userId: req.user?._id,
        });

        await booking.populate([
            { path: "vendor", select: "code uniqueId name phone" },
            { path: "driver", select: "code uniqueId name phone" },
            { path: "vehicle", select: "code uniqueId vehicleNumber category" },
        ]);

        // Admin in-app only — customer email/WA/SMS above untouched
        await notifyAdmins("BOOKINGS", {
            title: "Fleet assigned",
            message: `${booking.uniqueId || booking.code} — ${
                booking.driver?.name || "Driver"
            } / ${booking.vehicle?.vehicleNumber || "Vehicle"}`,
            link: `/leads/${lead.code}?tab=booking`,
            meta: { bookingId: booking._id },
            excludeUserId: req.user?._id,
        });

        res.status(200).json({
            success: true,
            data: {
                booking,
                leadStatus: lead.status,
                notifications,
            },
            message: "Fleet assigned",
        });
    } catch (error) {
        if (error.status) {
            return res.status(error.status).json({ success: false, message: error.message });
        }
        next(error);
    }
};

const getBookingForLead = async (req, res, next) => {
    try {
        const lead = await findLeadByCode(req.params.code);
        if (!lead) return res.status(404).json({ success: false, message: "Lead not found" });
        if (!lead.booking) {
            return res.status(404).json({ success: false, message: "No booking for this lead" });
        }
        const booking = await Booking.findById(lead.booking)
            .populate("quotation")
            .populate("vendor", "code uniqueId name phone")
            .populate("driver", "code uniqueId name phone")
            .populate("vehicle", "code uniqueId vehicleNumber manufacturer makerModel");
        const payments = await PaymentRecord.find({ booking: booking._id, isVoid: false }).sort({
            paymentDate: -1,
        });
        res.status(200).json({
            success: true,
            data: {
                booking,
                payments,
                paymentSummary: {
                    totalAmount: booking.totalAmount,
                    totalReceived: booking.totalReceived,
                    totalPending: round2(booking.totalAmount - booking.totalReceived),
                    companyReceived: booking.companyReceived,
                    driverReceived: booking.driverReceived,
                    companyPending: round2(booking.companyShare - booking.companyReceived),
                    driverPending: round2(booking.driverShare - booking.driverReceived),
                    paymentStatus: booking.paymentStatus,
                },
            },
        });
    } catch (error) {
        next(error);
    }
};

/** GET /admin/leads/:code/razorpay/status */
const getRazorpayStatus = async (req, res, next) => {
    try {
        const cfg = await getRazorpayConfig();
        res.status(200).json({
            success: true,
            data: {
                configured: cfg.configured,
                keyId: cfg.configured ? cfg.keyId : "",
            },
        });
    } catch (error) {
        next(error);
    }
};

/** POST /admin/leads/:code/razorpay/order — create order for advance / amount */
const createRazorpayOrder = async (req, res, next) => {
    try {
        const lead = await findLeadByCode(req.params.code);
        if (!lead) return res.status(404).json({ success: false, message: "Lead not found" });

        if (!lead.paymentConfig) {
            // Auto-configure from body or defaults using accepted quotation
            if (!lead.acceptedQuotation) {
                return res.status(400).json({
                    success: false,
                    message: "Accept a quotation and set payment mode before Razorpay payment",
                });
            }
            const quotation = await Quotation.findById(lead.acceptedQuotation);
            if (!quotation) {
                return res.status(400).json({ success: false, message: "Accepted quotation missing" });
            }
            const plan = computePaymentPlan(quotation.grandTotal, req.body?.paymentConfig || {
                paymentMode: "COMPANY",
                collectionType: "FULL",
            });
            lead.paymentConfig = plan;
            await lead.save();
        }

        const amountInr = round2(
            req.body?.amount != null
                ? req.body.amount
                : lead.paymentConfig.requiredAdvance || lead.paymentConfig.totalAmount
        );
        if (!(amountInr >= 1)) {
            return res.status(400).json({
                success: false,
                message: "Amount must be at least ₹1 for Razorpay",
            });
        }

        const { instance, keyId } = await getRazorpayInstance();
        const amountPaise = Math.round(amountInr * 100);
        const receipt = `led_${String(lead._id).slice(-8)}_${Date.now()}`.slice(0, 40);

        const order = await instance.orders.create({
            amount: amountPaise,
            currency: "INR",
            receipt,
            notes: {
                leadCode: lead.code,
                leadUniqueId: lead.uniqueId || "",
                paidTo: String(req.body?.paidTo || "COMPANY").toUpperCase(),
            },
        });

        let companyName = "Taxi CRM";
        try {
            const company = await Company.findOne({ key: "default" }).lean();
            if (company?.name) companyName = company.name;
        } catch {
            /* ignore */
        }

        await logLeadActivity({
            leadId: lead._id,
            type: "PAYMENT",
            title: "Razorpay order created",
            message: `₹${amountInr} · ${order.id}`,
            meta: { orderId: order.id, amount: amountInr },
            userId: req.user?._id,
        });

        res.status(201).json({
            success: true,
            data: {
                keyId,
                orderId: order.id,
                amount: amountInr,
                amountPaise,
                currency: "INR",
                name: companyName,
                description: `Quotation payment — ${lead.uniqueId || lead.name}`,
                prefill: {
                    name: lead.name || "",
                    email: lead.email || "",
                    contact: lead.phone || "",
                },
                paidTo: String(req.body?.paidTo || "COMPANY").toUpperCase(),
            },
            message: "Razorpay order created",
        });
    } catch (error) {
        if (error.status || error.code === "RAZORPAY_NOT_CONFIGURED") {
            return res.status(error.status || 400).json({
                success: false,
                message: error.message,
                code: error.code,
            });
        }
        next(error);
    }
};

/** POST /admin/leads/:code/razorpay/verify — verify signature and record payment */
const verifyRazorpayPayment = async (req, res, next) => {
    try {
        const lead = await findLeadByCode(req.params.code);
        if (!lead) return res.status(404).json({ success: false, message: "Lead not found" });

        const orderId = String(req.body?.razorpay_order_id || "").trim();
        const paymentId = String(req.body?.razorpay_payment_id || "").trim();
        const signature = String(req.body?.razorpay_signature || "").trim();
        if (!orderId || !paymentId || !signature) {
            return res.status(400).json({
                success: false,
                message: "Missing Razorpay payment confirmation fields",
            });
        }

        const ok = await verifyPaymentSignature({ orderId, paymentId, signature });
        if (!ok) {
            return res.status(400).json({
                success: false,
                message: "Invalid Razorpay payment signature",
            });
        }

        // Fetch payment from Razorpay for amount authenticity
        const { instance } = await getRazorpayInstance();
        const payment = await instance.payments.fetch(paymentId);
        const amountInr = round2((Number(payment.amount) || 0) / 100);
        if (payment.status !== "captured" && payment.status !== "authorized") {
            return res.status(400).json({
                success: false,
                message: `Razorpay payment status is ${payment.status}`,
            });
        }

        if (!lead.paymentConfig) {
            return res.status(400).json({
                success: false,
                message: "Configure payment mode before recording Razorpay payment",
            });
        }

        const paidTo = String(
            req.body?.paidTo || payment.notes?.paidTo || "COMPANY"
        ).toUpperCase();
        if (!PAID_TO.includes(paidTo)) {
            return res.status(400).json({ success: false, message: "Invalid paidTo" });
        }

        // Prevent duplicate record for same Razorpay payment id
        const existing = await PaymentRecord.findOne({
            lead: lead._id,
            transactionReference: paymentId,
            isVoid: false,
        });
        if (existing) {
            const summary = await getPaymentSummaryData(lead);
            return res.status(200).json({
                success: true,
                data: { record: existing, summary, duplicate: true },
                message: "Payment already recorded",
            });
        }

        const fleet = await resolvePaymentFleet(lead);
        const record = await PaymentRecord.create({
            lead: lead._id,
            booking: lead.booking || null,
            amount: amountInr,
            paidTo,
            driver: fleet.driver,
            vendor: fleet.vendor,
            driverName: fleet.driverName,
            driverPhone: fleet.driverPhone,
            vendorName: fleet.vendorName,
            paymentMethod: "RAZORPAY",
            transactionReference: paymentId,
            paymentDate: new Date(),
            notes: `Razorpay order ${orderId}`,
            recordedBy: req.user?._id || null,
        });

        await postFromPayment(
            { ...record.toObject(), lead: { _id: lead._id, name: lead.name || "" } },
            req.user?._id || null
        );

        await logLeadActivity({
            leadId: lead._id,
            type: "PAYMENT",
            title: "Razorpay payment captured",
            message: fleet.driverName
                ? `₹${amountInr} · ${paymentId}${paidTo === "DRIVER" ? ` → ${fleet.driverName}` : ""}`
                : `₹${amountInr} · ${paymentId}`,
            meta: {
                orderId,
                paymentId,
                amount: amountInr,
                driverId: fleet.driver,
                driverName: fleet.driverName,
            },
            userId: req.user?._id,
        });

        await notifyAdmins("PAYMENTS", {
            title: `Razorpay ₹${amountInr} → ${paidTo}`,
            message: `${lead.uniqueId || lead.code} — ${lead.name || ""}`,
            link: `/leads/${lead.code}?tab=booking`,
            meta: { paymentId: record._id, orderId, paidTo, amount: amountInr },
            excludeUserId: req.user?._id,
        });

        const summary = await getPaymentSummaryData(lead);
        await syncBookingPayments(lead, summary);
        res.status(201).json({
            success: true,
            data: { record, summary, orderId, paymentId },
            message: "Razorpay payment verified and recorded",
        });
    } catch (error) {
        if (error.status || error.code === "RAZORPAY_NOT_CONFIGURED") {
            return res.status(error.status || 400).json({
                success: false,
                message: error.message,
                code: error.code,
            });
        }
        next(error);
    }
};

/** POST /admin/leads/:code/start-trip — admin only */
const startTrip = async (req, res, next) => {
    try {
        const lead = await findLeadByCode(req.params.code);
        if (!lead) {
            return res.status(404).json({ success: false, message: "Lead not found" });
        }
        if (lead.status !== "ASSIGNED") {
            return res.status(400).json({
                success: false,
                message: "Lead must be ASSIGNED before starting the trip",
            });
        }
        if (!lead.booking) {
            return res.status(400).json({ success: false, message: "Booking missing" });
        }

        const booking = await Booking.findById(lead.booking);
        if (!booking) {
            return res.status(404).json({ success: false, message: "Booking not found" });
        }
        if (booking.assignmentStatus !== "ASSIGNED" || !booking.driver || !booking.vehicle) {
            return res.status(400).json({
                success: false,
                message: "Assign vendor, driver and vehicle before starting trip",
            });
        }
        if (booking.tripStatus === "STARTED" || booking.tripStatus === "COMPLETED") {
            return res.status(409).json({
                success: false,
                message: `Trip already ${booking.tripStatus.toLowerCase()}`,
            });
        }

        booking.tripStatus = "STARTED";
        booking.status = "IN_TRIP";
        booking.tripStartedAt = new Date();
        booking.tripStartedBy = req.user?._id || null;
        await booking.save();

        const prev = lead.status;
        lead.status = "TRIP_STARTED";
        await lead.save();

        await logLeadActivity({
            leadId: lead._id,
            type: "STATUS_CHANGE",
            title: `Status: ${prev} → TRIP_STARTED`,
            message: "Trip started by admin",
            previousStatus: prev,
            newStatus: "TRIP_STARTED",
            reason: "Trip started",
            meta: { bookingId: booking._id },
            userId: req.user?._id,
        });
        await logLeadActivity({
            leadId: lead._id,
            type: "BOOKING",
            title: "Trip started",
            message: booking.uniqueId || booking.code,
            meta: { bookingId: booking._id },
            userId: req.user?._id,
        });

        await notifyAdmins("BOOKINGS", {
            title: "Trip started",
            message: `${booking.uniqueId || booking.code} — ${lead.name || ""}`,
            link: `/leads/${lead.code}?tab=booking`,
            meta: { bookingId: booking._id },
            excludeUserId: req.user?._id,
        });
        await notifyAdmins("LEADS", {
            title: "Lead → TRIP_STARTED",
            message: `${lead.uniqueId || lead.code}`,
            link: `/leads/${lead.code}?tab=booking`,
            excludeUserId: req.user?._id,
        });

        res.status(200).json({
            success: true,
            data: { booking, leadStatus: lead.status },
            message: "Trip started",
        });
    } catch (error) {
        next(error);
    }
};

/**
 * POST /admin/leads/:code/complete-trip — admin only.
 * Requires remaining payment fully collected.
 */
const completeTrip = async (req, res, next) => {
    try {
        const lead = await findLeadByCode(req.params.code);
        if (!lead) {
            return res.status(404).json({ success: false, message: "Lead not found" });
        }
        if (lead.status !== "TRIP_STARTED") {
            return res.status(400).json({
                success: false,
                message: "Lead must be TRIP_STARTED to complete the trip",
            });
        }
        if (!lead.booking) {
            return res.status(400).json({ success: false, message: "Booking missing" });
        }

        const summary = await getPaymentSummaryData(lead);
        await syncBookingPayments(lead, summary);

        const requireFullPayment = process.env.REQUIRE_FULL_PAYMENT_ON_COMPLETE === "true";
        if (requireFullPayment && !summary.fullyPaid) {
            return res.status(400).json({
                success: false,
                message: `Collect remaining payment (${summary.totalPending}) before completing the trip`,
                data: summary,
            });
        }

        const booking = await Booking.findById(lead.booking);
        if (!booking) {
            return res.status(404).json({ success: false, message: "Booking not found" });
        }
        if (booking.tripStatus !== "STARTED") {
            return res.status(400).json({
                success: false,
                message: "Trip is not in STARTED state",
            });
        }

        booking.tripStatus = "COMPLETED";
        booking.status = "COMPLETED";
        booking.tripCompletedAt = new Date();
        booking.tripCompletedBy = req.user?._id || null;
        booking.paymentStatus = summary.fullyPaid ? "PAID" : summary.paymentStatus;
        booking.totalReceived = summary.totalReceived;
        booking.companyReceived = summary.companyReceived;
        booking.driverReceived = summary.driverReceived;
        await booking.save();

        await releaseFleetIfIdle(booking.driver, booking.vehicle, booking._id);

        const prev = lead.status;
        lead.status = "COMPLETED";
        await lead.save();

        await logLeadActivity({
            leadId: lead._id,
            type: "STATUS_CHANGE",
            title: `Status: ${prev} → COMPLETED`,
            message: "Trip completed by admin after full payment",
            previousStatus: prev,
            newStatus: "COMPLETED",
            reason: "Trip completed",
            meta: { bookingId: booking._id, totalReceived: summary.totalReceived },
            userId: req.user?._id,
        });
        await logLeadActivity({
            leadId: lead._id,
            type: "BOOKING",
            title: "Trip completed",
            message: booking.uniqueId || booking.code,
            meta: { bookingId: booking._id },
            userId: req.user?._id,
        });

        await notifyAdmins("BOOKINGS", {
            title: "Trip completed",
            message: `${booking.uniqueId || booking.code} — ₹${summary.totalReceived || 0}`,
            link: `/leads/${lead.code}?tab=booking`,
            meta: { bookingId: booking._id },
            excludeUserId: req.user?._id,
        });
        await notifyAdmins("LEADS", {
            title: "Lead → COMPLETED",
            message: `${lead.uniqueId || lead.code}`,
            link: `/leads/${lead.code}`,
            excludeUserId: req.user?._id,
        });

        res.status(200).json({
            success: true,
            data: {
                booking,
                leadStatus: lead.status,
                paymentSummary: summary,
            },
            message: "Trip completed — you can create an invoice now",
        });
    } catch (error) {
        next(error);
    }
};

module.exports = {
    approveCustomer,
    saveFinalTripDetails,
    uploadLeadDocument,
    configurePayment,
    recordPayment,
    getPaymentSummary,
    confirmBooking,
    assignFleet,
    startTrip,
    completeTrip,
    getBookingForLead,
    getRazorpayStatus,
    createRazorpayOrder,
    verifyRazorpayPayment,
    getPaymentSummaryData,
    syncBookingPayments,
};
