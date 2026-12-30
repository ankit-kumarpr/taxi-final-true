const crypto = require("crypto");
const QRCode = require("qrcode");
const Company = require("../models/Company");
const Zone = require("../models/Zone");

const COMPANY_FIELDS = ["name", "address", "gstNumber", "phone", "email", "website"];
const BANK_FIELDS = ["bankName", "accountHolder", "accountNumber", "ifscCode", "branch", "upiId"];

const hasAny = (obj, fields) => fields.some((k) => String(obj?.[k] || "").trim());

const resolveZoneId = async (leadRef) => {
    if (!leadRef) return "";
    const id = leadRef._id || leadRef.id || leadRef;
    if (!id) return "";
    const Lead = require("../models/Lead");
    const lead = await Lead.findById(String(id)).select("zone").lean();
    return lead?.zone ? String(lead.zone._id || lead.zone) : "";
};

const upiQrUrl = async (upiId, payee) => {
    if (!upiId) return "";
    const uri = `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(payee || "")}&cu=INR`;
    return QRCode.toDataURL(uri, { width: 240, margin: 1 });
};

/**
 * Company identity for a lead's documents: the lead's zone company when set,
 * otherwise the default Company Profile. Company and bank blocks fall back
 * independently when a zone has that block empty.
 */
const getLeadCompany = async (leadRef) => {
    const base = (await Company.findOne({ key: "default" }).lean()) || {};
    const zoneId = await resolveZoneId(leadRef);
    if (!zoneId) return base;

    const zone = await Zone.findById(zoneId)
        .select("name companyDetails bankDetails logo quotationHeader")
        .lean();
    if (!zone) return base;

    const c = zone.companyDetails || {};
    const b = zone.bankDetails || {};
    const zoneName = String(zone.name || "").trim();
    const displayName = String(c.name || "").trim() || zoneName;
    const quotationHeader = zone.quotationHeader?.url ? zone.quotationHeader : null;
    const useCompany = hasAny(c, COMPANY_FIELDS) || Boolean(zone.logo?.url);
    const useBank = hasAny(b, BANK_FIELDS);
    if (!useCompany && !useBank) {
        if (!zoneName && !quotationHeader) return base;
        return {
            ...base,
            name: zoneName || base.name || "",
            fromZone: Boolean(zoneName),
            ...(quotationHeader ? { quotationHeader } : {}),
        };
    }

    const out = { ...base };

    if (useCompany) {
        out.fromZone = true;
        Object.assign(out, {
            name: displayName || base.name || "",
            phone: c.phone || "",
            email: c.email || "",
            website: c.website || "",
            gstNumber: c.gstNumber || "",
            registeredAddress: {
                street: String(c.address || "")
                    .split(/\r?\n/)
                    .map((l) => l.trim().replace(/,+$/, ""))
                    .filter(Boolean)
                    .join(", "),
                locality: "",
                city: "",
                state: "",
                pincode: "",
            },
            logo: zone.logo?.url ? zone.logo : {},
        });
    }

    if (useBank) {
        out.bankFromZone = true;
        out.bankDetails = Object.fromEntries(BANK_FIELDS.map((k) => [k, b[k] || ""]));
        const qr = await upiQrUrl(b.upiId, b.accountHolder || out.name);
        out.qrCode = qr ? { url: qr } : {};
    }

    if (quotationHeader) out.quotationHeader = quotationHeader;

    return out;
};

/** Stable fingerprint of what a document prints for this company. */
const companyFingerprint = (company = {}) => {
    const a = company.registeredAddress || {};
    const b = company.bankDetails || {};
    const payload = [
        company.name,
        company.phone,
        company.email,
        company.website,
        company.gstNumber,
        a.street,
        a.locality,
        a.city,
        a.state,
        a.pincode,
        ...BANK_FIELDS.map((k) => b[k]),
        company.logo?.url,
        company.quotationHeader?.url,
        company.qrCode?.url,
        company.termsAndConditions,
    ].map((v) => String(v || ""));
    return crypto.createHash("sha1").update(JSON.stringify(payload)).digest("hex");
};

/** Cloudinary serves WebP/AVIF as PNG so PDFKit can embed them. */
const pdfImageUrl = (url) => {
    const s = String(url || "");
    if (s.includes("res.cloudinary.com") && /\.(webp|avif|gif)$/i.test(s)) {
        return s.replace(/\.(webp|avif|gif)$/i, ".png");
    }
    return s;
};

const dataUrlBuffer = (url) => {
    const s = String(url || "");
    const m = s.match(/^data:image\/[a-z]+;base64,(.+)$/i);
    return m ? Buffer.from(m[1], "base64") : null;
};

const loadPdfImage = (url, fetchBuffer) => {
    const inline = dataUrlBuffer(url);
    return inline ? Promise.resolve(inline) : fetchBuffer(pdfImageUrl(url));
};

module.exports = { getLeadCompany, companyFingerprint, loadPdfImage };
