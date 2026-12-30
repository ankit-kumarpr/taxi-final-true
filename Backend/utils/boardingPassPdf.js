const PDFDocument = require("pdfkit");
const QRCode = require("qrcode");
const https = require("https");
const http = require("http");
const Booking = require("../models/Booking");
const Quotation = require("../models/Quotation");
const { getLeadCompany, loadPdfImage } = require("./leadCompany");
const { formatInr } = require("./leadWorkflow");
const { loadTripExtras, routeWithStops } = require("./tripExtras");
const { resolveTravelEndDate } = require("./travelDates");

const NAVY = "#1e3a5f";
const LIGHT_BLUE = "#e8f0fe";
const BORDER = "#7ba3d4";
const RED = "#c62828";
const MUTED = "#546e7a";
const HIGHLIGHT = "#fff4b8";

const DEFAULT_TERMS = [
    "If the driver is required to wait for more than 30 minutes, waiting charges of ₹200 per hour will be applicable.",
    "The driver may stop once or twice on the way to refill CNG if needed.",
    "Cancellations made within one hour of the scheduled pickup time will attract a 10% cancellation charge.",
    "The driver may carry luggage from outside the house only if it is a ground-floor pickup. The driver will not enter the house or go to the first floor or above.",
    "The customer must complete the full payment immediately after the ride is completed.",
    "The client is responsible for their own belongings. After the ride is completed, the company will not be responsible for any loss or damage.",
    "Sedan vehicles are permitted to carry up to 2 large and 2 small luggage bags only. Whereas SUV vehicles are permitted to carry up to 4 large and 4 small luggage bags.",
    "If the client carries luggage in excess of the permitted limit in the cab, any penalty or challan issued due to overloading shall be the sole responsibility of the client.",
    "If the client terminates the ride prior to its scheduled completion, the client shall remain liable to pay the full amount of the fare for the booked ride.",
    "If the ride is delayed due to bad weather, traffic, vehicle breakdown, or puncture, the company will not be responsible for the delay.",
];

const REFERRAL_OFFER =
    "If any customer books using your referral code, the referred customer will get a discount and you will also receive a discount on your next ride.";

const PAYMENT_NOTE =
    "Please make the payment immediately after ride completion via the payment link only. Ignore this message if already paid. Do not pay cash to the driver.";

const fetchBuffer = (url, redirectsLeft = 3) =>
    new Promise((resolve) => {
        if (!url || !/^https?:\/\//i.test(String(url))) return resolve(null);
        const lib = String(url).startsWith("https") ? https : http;
        const req = lib.get(url, { timeout: 12000 }, (res) => {
            if (
                res.statusCode &&
                res.statusCode >= 300 &&
                res.statusCode < 400 &&
                res.headers.location &&
                redirectsLeft > 0
            ) {
                res.resume();
                return fetchBuffer(res.headers.location, redirectsLeft - 1).then(resolve);
            }
            if (res.statusCode && res.statusCode >= 400) {
                res.resume();
                return resolve(null);
            }
            const chunks = [];
            res.on("data", (c) => chunks.push(c));
            res.on("end", () => resolve(Buffer.concat(chunks)));
            res.on("error", () => resolve(null));
        });
        req.on("error", () => resolve(null));
        req.on("timeout", () => {
            req.destroy();
            resolve(null);
        });
    });

const stripHtml = (html) =>
    String(html || "")
        .replace(/<br\s*\/?>/gi, "\n")
        .replace(/<\/p>/gi, "\n")
        .replace(/<\/li>/gi, "\n")
        .replace(/<li[^>]*>/gi, "• ")
        .replace(/<[^>]+>/g, "")
        .replace(/&nbsp;/g, " ")
        .replace(/&amp;/g, "&")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/\n{3,}/g, "\n\n")
        .trim();

const plain = (doc) => {
    if (!doc) return {};
    if (typeof doc.toObject === "function") {
        return doc.toObject({ depopulate: true, flattenMaps: true });
    }
    return { ...doc };
};

const fmtDashDate = (d) => {
    if (!d) return "—";
    const dt = new Date(d);
    if (Number.isNaN(dt.getTime())) return "—";
    const dd = String(dt.getDate()).padStart(2, "0");
    const mm = String(dt.getMonth() + 1).padStart(2, "0");
    return `${dd}-${mm}-${dt.getFullYear()}`;
};

const issuedStamp = (d = new Date()) =>
    d.toLocaleString("en-IN", {
        timeZone: "Asia/Kolkata",
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
    });

const paymentMethodLabel = (mode) => {
    const value = String(mode || "").toUpperCase();
    if (value === "DRIVER") return "Pay To Driver";
    if (value === "BOTH") return "Pay To Company And Driver";
    return "Pay To Company";
};

const chargeLabel = (amount) => (Number(amount) > 0 ? formatInr(amount) : "Exclusive");

const orNa = (value) => {
    const text = String(value ?? "").trim();
    return text || "N/A";
};

const buildBoardingPassPdf = async (booking, company, extras = {}) => {
    const b = plain(booking);
    const quotation = extras.quotation || {};
    const trip = extras.trip || {};
    const bankDetails = company?.bankDetails || {};
    let qrCodeUrl = company?.qrCode?.url || "";
    if (!qrCodeUrl && bankDetails.upiId) {
        qrCodeUrl = await QRCode.toDataURL(
            `upi://pay?pa=${encodeURIComponent(bankDetails.upiId)}&pn=${encodeURIComponent(
                bankDetails.accountHolder || company?.name || ""
            )}&cu=INR`,
            { width: 240, margin: 1 }
        );
    }

    const companySnapshot = {
        name: company?.name || "",
        phone: company?.phone || "",
        email: company?.email || "",
        bankDetails,
        headerImageUrl: company?.quotationHeader?.url || "",
        logoUrl: company?.logo?.url || "",
        qrCodeUrl,
        termsAndConditions: company?.termsAndConditions || "",
    };

    const [logoBuf, headerBuf, qrBuf] = await Promise.all([
        loadPdfImage(companySnapshot.logoUrl, fetchBuffer),
        loadPdfImage(companySnapshot.headerImageUrl, fetchBuffer),
        loadPdfImage(companySnapshot.qrCodeUrl, fetchBuffer),
    ]);

    const doc = new PDFDocument({
        size: "A4",
        margins: { top: 28, bottom: 36, left: 32, right: 32 },
        bufferPages: true,
        autoFirstPage: true,
        info: {
            Title: `Boarding Pass ${b.uniqueId || b.code || ""}`,
            Author: companySnapshot.name || "Trueway Taxis",
        },
    });

    const chunks = [];
    doc.on("data", (c) => chunks.push(c));

    const pageWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;
    const left = doc.page.margins.left;
    let y = doc.page.margins.top;

    const ensureSpace = (needed) => {
        const limit = doc.page.height - doc.page.margins.bottom - 8;
        if (y + needed > limit) {
            doc.addPage();
            y = doc.page.margins.top;
        }
    };

    let drewHeaderImage = false;
    if (headerBuf) {
        try {
            const headerH = 78;
            doc.image(headerBuf, left, y, {
                fit: [pageWidth, headerH],
                align: "center",
                valign: "center",
            });
            y += headerH + 8;
            drewHeaderImage = true;
        } catch {
            /* ignore bad image */
        }
    }
    if (!drewHeaderImage && logoBuf) {
        try {
            doc.image(logoBuf, left, y, { fit: [120, 42] });
        } catch {
            /* ignore */
        }
    }
    if (!drewHeaderImage) {
        doc.fontSize(14).fillColor(NAVY).font("Helvetica-Bold");
        doc.text(companySnapshot.name || "Trueway Taxis", left + (logoBuf ? 132 : 0), y + 8, {
            width: pageWidth - (logoBuf ? 132 : 0),
        });
        y += 48;
    }

    const bookingNo = b.uniqueId || b.code || "—";
    doc.fontSize(9).fillColor(NAVY).font("Helvetica-Bold");
    doc.text("BOARDING PASS", left, y, { width: pageWidth / 3 });
    doc.font("Helvetica").fillColor("#222222");
    doc.text(`Date & Time: ${issuedStamp(b.confirmedAt || new Date())}`, left, y, {
        width: pageWidth,
        align: "center",
    });
    doc.font("Helvetica-Bold").fillColor(NAVY);
    doc.text(`BOOKING NO: ${bookingNo}`, left, y, { width: pageWidth, align: "right" });
    y += 18;

    const travelEnd = resolveTravelEndDate(b.travelDate, b.travelEndDate, b.totalDays);
    const travelLabel =
        travelEnd && fmtDashDate(travelEnd) !== fmtDashDate(b.travelDate)
            ? `${fmtDashDate(b.travelDate)} to ${fmtDashDate(travelEnd)}`
            : fmtDashDate(b.travelDate);
    const schedule = routeWithStops(
        b.pickupAddress,
        b.dropAddress,
        trip,
        " to "
    );
    const passengers = trip.passengers != null ? String(trip.passengers) : "—";
    const luggage = trip.luggage != null ? String(trip.luggage) : "—";
    const baseFare = quotation.baseFare != null ? quotation.baseFare : b.totalAmount;

    const rows = [
        ["Client Name", `${b.customerName || "—"} | ${b.customerPhone || "—"}`, false],
        ["Travelling Date", travelLabel, false],
        ["Pickup Time", orNa(b.pickupTime) === "N/A" ? "—" : b.pickupTime, false],
        ["Pickup Address", b.pickupAddress || "—", false],
        ["Travel Schedule", schedule || "—", false],
        ["Travel Type", b.travelType || quotation.travelType || "—", false],
        ["Total Days", String(b.totalDays || 1), false],
        ["Passenger / Luggage", `${passengers} / ${luggage}`, false],
        ["Vehicle Type", b.vehicleType || quotation.vehicleType || "—", false],
        ["Base Fare", formatInr(baseFare), false],
        ["Advance Received", formatInr(b.totalReceived), true],
        ["Payment Method", paymentMethodLabel(b.paymentMode), true],
        ["Toll Plaza", chargeLabel(quotation.tollCharges), true],
        ["Parking Fee", chargeLabel(quotation.parkingCharges), true],
        ["Special Note", orNa(b.specialNotes), true],
        ["Referral ID", orNa(trip.bookingReference), true],
    ];

    doc.fontSize(10).fillColor(NAVY).font("Helvetica-Bold");
    doc.text("BOARDING PASS", left, y);
    y += 14;

    const labelW = 128;
    const rowH = 16;
    const tableH = rows.length * rowH;
    ensureSpace(tableH + 28);
    doc.rect(left, y, pageWidth, tableH).strokeColor(BORDER).lineWidth(0.6).stroke();

    rows.forEach(([label, value, highlight], index) => {
        const rowY = y + index * rowH;
        if (highlight) doc.rect(left, rowY, pageWidth, rowH).fill(HIGHLIGHT);
        doc.rect(left, rowY, pageWidth, rowH).strokeColor(BORDER).lineWidth(0.4).stroke();
        doc
            .moveTo(left + labelW, rowY)
            .lineTo(left + labelW, rowY + rowH)
            .strokeColor(BORDER)
            .stroke();
        doc.fontSize(8).fillColor(NAVY).font("Helvetica-Bold");
        doc.text(label, left + 6, rowY + 4, { width: labelW - 10, lineBreak: false });
        doc.font("Helvetica").fillColor("#1a1a1a");
        doc.text(String(value || "—"), left + labelW + 6, rowY + 4, {
            width: pageWidth - labelW - 12,
            height: 11,
            ellipsis: true,
            lineBreak: false,
        });
    });
    y += tableH + 8;

    doc.fontSize(7.5).fillColor(NAVY).font("Helvetica");
    doc.text("Referral Offer", left, y, { width: 78, continued: false });
    doc.fillColor("#333333").text(REFERRAL_OFFER, left + 78, y, { width: pageWidth - 78 });
    y = doc.y + 12;

    ensureSpace(130);
    doc.fontSize(11).fillColor(NAVY).font("Helvetica-Bold");
    doc.text("COMPANY PAYMENT DETAILS", left, y);
    y += 16;

    const bank = companySnapshot.bankDetails || {};
    const boxW = pageWidth * 0.62;
    const boxH = 92;
    doc.roundedRect(left, y, boxW, boxH, 3).strokeColor("#cccccc").stroke();
    doc.fontSize(8).fillColor("#222222").font("Helvetica");
    [
        `Bank: ${bank.bankName || "—"}`,
        `Account: ${bank.accountNumber || "—"}`,
        `IFSC: ${bank.ifscCode || "—"}`,
        `Account Holder: ${bank.accountHolder || "—"}`,
        `UPI ID: ${bank.upiId || "—"}`,
    ].forEach((line, i) => {
        doc.text(line, left + 8, y + 8 + i * 16, { width: boxW - 16, lineBreak: false });
    });

    const qrX = left + boxW + 16;
    if (qrBuf) {
        try {
            doc.image(qrBuf, qrX, y + 4, { fit: [78, 78] });
        } catch {
            /* ignore */
        }
    }
    y += boxH + 10;

    doc.fontSize(8).fillColor(RED).font("Helvetica-Bold");
    doc.text(PAYMENT_NOTE, left, y, { width: pageWidth });
    y = doc.y + 12;

    ensureSpace(36);
    doc.fontSize(11).fillColor(NAVY).font("Helvetica-Bold");
    doc.text("Terms & Conditions for Customer", left, y);
    y += 16;

    const termsText = stripHtml(companySnapshot.termsAndConditions);
    let termLines = termsText
        ? termsText
              .split(/\n+/)
              .map((t) => t.replace(/^•\s*/, "").replace(/^\d+\.\s*/, "").trim())
              .filter(Boolean)
        : DEFAULT_TERMS;
    termLines = termLines.slice(0, 20);

    doc.fontSize(7.5).fillColor("#222222").font("Helvetica");
    termLines.forEach((line, i) => {
        ensureSpace(22);
        doc.text(`${i + 1}. ${line}`, left, y, { width: pageWidth });
        y = doc.y + 3;
    });

    const range = doc.bufferedPageRange();
    for (let i = 0; i < range.count; i += 1) {
        doc.switchToPage(range.start + i);
        doc.fontSize(7).fillColor(MUTED).font("Helvetica");
        doc.text(
            `${companySnapshot.name || "Boarding Pass"} · Page ${i + 1} of ${range.count}`,
            left,
            doc.page.height - 24,
            { width: pageWidth, align: "center", lineBreak: false }
        );
    }

    doc.end();
    const buffer = await new Promise((resolve, reject) => {
        doc.on("end", () => resolve(Buffer.concat(chunks)));
        doc.on("error", reject);
    });
    return buffer;
};

const buildBoardingPassForBooking = async (bookingOrId) => {
    const booking =
        bookingOrId && bookingOrId._id
            ? bookingOrId
            : await Booking.findById(bookingOrId);
    if (!booking) {
        const err = new Error("Booking not found");
        err.status = 404;
        throw err;
    }
    const [company, trip, quotation] = await Promise.all([
        getLeadCompany(booking.lead),
        loadTripExtras(booking.lead),
        booking.quotation ? Quotation.findById(booking.quotation).lean() : null,
    ]);
    const buffer = await buildBoardingPassPdf(booking, company, { trip, quotation: quotation || {} });
    return {
        buffer,
        filename: `${booking.uniqueId || booking.code || "boarding-pass"}.pdf`,
        booking,
    };
};

module.exports = {
    buildBoardingPassPdf,
    buildBoardingPassForBooking,
};
