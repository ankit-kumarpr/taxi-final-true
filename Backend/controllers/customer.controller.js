const Customer = require("../models/Customer");
const Lead = require("../models/Lead");
const { CUSTOMER_TYPES, CUSTOMER_STATUSES } = require("../models/Customer");
const { allocateUniqueId } = require("../utils/idSeries");
const { removeLocalFile } = require("../config/upload");
const { uploadFile, destroyByUrl, isCloudinaryConfigured } = require("../config/cloudinary");

const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const digitsOnly = (v, max = 15) => String(v || "").replace(/\D/g, "").slice(0, max);

const parsePagination = (page, limit) => {
    const pageNum = Math.max(parseInt(page, 10) || 1, 1);
    const limitNum = Math.min(Math.max(parseInt(limit, 10) || 10, 1), 100);
    const skip = (pageNum - 1) * limitNum;
    return { pageNum, limitNum, skip };
};

const toPublic = (doc) => {
    if (!doc) return null;
    const obj = typeof doc.toObject === "function" ? doc.toObject() : { ...doc };
    delete obj.__v;
    delete obj._id;
    if (obj.convertedFromLead && typeof obj.convertedFromLead === "object") {
        obj.convertedFromLead = {
            code: obj.convertedFromLead.code || "",
            uniqueId: obj.convertedFromLead.uniqueId || "",
            name: obj.convertedFromLead.name || "",
        };
    } else if (obj.convertedFromLead) {
        obj.convertedFromLead = {
            code: "",
            uniqueId: "",
            name: "",
        };
    } else {
        obj.convertedFromLead = null;
    }
    if (Array.isArray(obj.documents)) {
        obj.documents = obj.documents.map((d) => {
            const item = { ...d };
            if (item._id) {
                item.id = String(item._id);
                delete item._id;
            }
            return item;
        });
    } else {
        obj.documents = [];
    }
    return obj;
};

const removeStoredDocument = async (doc) => {
    if (!doc) return;
    if (doc.publicId || (doc.url && String(doc.url).includes("cloudinary.com"))) {
        await destroyByUrl(doc.url, doc.publicId || undefined);
        return;
    }
    removeLocalFile(doc);
};

const uploadOne = async (file, displayName) => {
    if (!file) return null;
    if (!isCloudinaryConfigured()) {
        const err = new Error("Cloudinary is not configured — cannot store documents");
        err.status = 500;
        throw err;
    }
    try {
        const uploaded = await uploadFile(file.path, {
            folder: "taxi/customers",
            mimeType: file.mimetype,
        });
        return {
            key: "document",
            name: displayName || file.originalname || "Document",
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
};

const parseDocumentNames = (body) => {
    let names = body?.documentNames;
    if (typeof names === "string") {
        try {
            const parsed = JSON.parse(names);
            names = Array.isArray(parsed) ? parsed : [names];
        } catch {
            names = [names];
        }
    }
    if (!Array.isArray(names)) names = names != null ? [names] : [];
    return names.map((n) => String(n || "").trim());
};

const parseRemoveDocumentIds = (body) => {
    let ids = body?.removeDocumentIds;
    if (typeof ids === "string") {
        try {
            const parsed = JSON.parse(ids);
            ids = Array.isArray(parsed) ? parsed : [ids];
        } catch {
            ids = [ids];
        }
    }
    if (!Array.isArray(ids)) ids = ids != null ? [ids] : [];
    return ids.map((id) => String(id || "").trim()).filter(Boolean);
};

const collectUploadedDocs = async (req) => {
    const files = req.files?.documents || [];
    const names = parseDocumentNames(req.body || {});
    const out = [];
    for (let i = 0; i < files.length; i++) {
        out.push(
            await uploadOne(files[i], names[i] || files[i].originalname || `Document ${i + 1}`)
        );
    }
    return out.filter(Boolean);
};

const mergeDocuments = async (existing, uploaded, removeIds) => {
    let docs = Array.isArray(existing) ? [...existing] : [];
    const removeSet = new Set((Array.isArray(removeIds) ? removeIds : []).map((id) => String(id)));

    if (removeSet.size) {
        const keep = [];
        for (const d of docs) {
            const did = String(d._id || d.id || "");
            if (removeSet.has(did)) await removeStoredDocument(d);
            else keep.push(d);
        }
        docs = keep;
    }

    for (const up of uploaded) docs.push(up);
    return docs;
};

const findCustomerByCode = async (code) => {
    const ref = String(code || "").trim();
    if (!ref || !ref.startsWith("cus_")) return null;
    return Customer.findOne({ code: ref });
};

const findLeadByCode = async (code) => {
    const ref = String(code || "").trim();
    if (!ref || !ref.startsWith("led_")) return null;
    return Lead.findOne({ code: ref });
};

const normalizeCustomerType = (raw, { required = false } = {}) => {
    if (raw == null || String(raw).trim() === "") {
        if (required) {
            const err = new Error("Customer type is required");
            err.status = 400;
            throw err;
        }
        return "UNVERIFIED";
    }
    const t = String(raw).trim().toUpperCase();
    if (!CUSTOMER_TYPES.includes(t)) {
        const err = new Error("Invalid customer type. Use UNVERIFIED, VERIFIED or B2B");
        err.status = 400;
        throw err;
    }
    return t;
};

const parseCustomerPayload = (body, { partial = false } = {}) => {
    const out = {};

    if (!partial || body.name != null) {
        const name = String(body.name || "").trim();
        if (!name) {
            const err = new Error("Name is required");
            err.status = 400;
            throw err;
        }
        out.name = name;
    }

    if (!partial || body.phone != null) {
        const phone = digitsOnly(body.phone, 10);
        if (!phone || phone.length !== 10) {
            const err = new Error("Phone number must be exactly 10 digits");
            err.status = 400;
            throw err;
        }
        out.phone = phone;
    }

    if (!partial || body.email != null) {
        const email = String(body.email || "").trim().toLowerCase();
        if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            const err = new Error("Invalid email");
            err.status = 400;
            throw err;
        }
        out.email = email;
    }

    if (!partial || body.altPhone != null) {
        const alt = digitsOnly(body.altPhone, 10);
        if (body.altPhone != null && String(body.altPhone).trim() !== "" && alt.length !== 10) {
            const err = new Error("Alt phone must be exactly 10 digits");
            err.status = 400;
            throw err;
        }
        out.altPhone = alt || "";
    }

    if (!partial || body.city != null) {
        out.city = String(body.city || "").trim();
    }

    if (!partial || body.address != null) {
        out.address = String(body.address || "").trim();
    }

    if (!partial || body.notes != null) {
        out.notes = String(body.notes || "").trim();
    }

    if (!partial || body.customerType != null) {
        // Default UNVERIFIED when omitted on create
        out.customerType = normalizeCustomerType(body.customerType);
    }

    if (!partial || body.status != null) {
        if (body.status == null || body.status === "") {
            if (!partial) out.status = "ACTIVE";
        } else {
            const st = String(body.status).trim().toUpperCase();
            if (!CUSTOMER_STATUSES.includes(st)) {
                const err = new Error("Invalid status. Use ACTIVE or INACTIVE");
                err.status = 400;
                throw err;
            }
            out.status = st;
        }
    }

    if (!partial || body.leadSource != null) {
        out.leadSource = String(body.leadSource || "").trim();
    }

    return out;
};

const populateCustomer = async (doc) => {
    if (!doc) return doc;
    await doc.populate("convertedFromLead", "code uniqueId name phone");
    return doc;
};

// POST /admin/customers/create
const createCustomer = async (req, res, next) => {
    try {
        const payload = parseCustomerPayload(req.body || {}, { partial: false });
        const uniqueId = await allocateUniqueId("customer");
        const documents = await collectUploadedDocs(req);
        const doc = await Customer.create({
            ...payload,
            uniqueId,
            documents,
            createdBy: req.user?._id || null,
        });
        await populateCustomer(doc);
        res.status(201).json({ success: true, data: toPublic(doc), message: "Customer created" });
    } catch (error) {
        if (error.status) {
            return res.status(error.status).json({ success: false, message: error.message });
        }
        if (error?.code === 11000) {
            return res.status(409).json({ success: false, message: "Customer ID conflict — try again" });
        }
        next(error);
    }
};

/**
 * Convert a lead into a customer.
 * POST /admin/leads/:code/convert  OR  POST /admin/customers/convert-from-lead
 * Body: { customerType?: UNVERIFIED|VERIFIED|B2B, city?, address?, altPhone?, notes? }
 */
const convertLeadToCustomer = async (req, res, next) => {
    try {
        const leadCode = req.params.code || req.body?.leadCode;
        const lead = await findLeadByCode(leadCode);
        if (!lead) {
            return res.status(404).json({ success: false, message: "Lead not found" });
        }

        if (lead.convertedCustomer) {
            const existing = await Customer.findById(lead.convertedCustomer);
            if (existing) {
                await populateCustomer(existing);
                return res.status(409).json({
                    success: false,
                    message: "Lead already became a customer",
                    data: toPublic(existing),
                });
            }
        }

        const body = req.body || {};
        const customerType = normalizeCustomerType(body.customerType);
        const notes =
            body.notes != null ? String(body.notes).trim() : String(lead.remark || "").trim();
        const city = body.city != null ? String(body.city).trim() : "";
        const address = body.address != null ? String(body.address).trim() : "";
        let altPhone = "";
        if (body.altPhone != null && String(body.altPhone).trim() !== "") {
            altPhone = digitsOnly(body.altPhone, 10);
            if (altPhone.length !== 10) {
                return res.status(400).json({
                    success: false,
                    message: "Alt phone must be exactly 10 digits",
                });
            }
        }

        const uniqueId = await allocateUniqueId("customer");
        const doc = await Customer.create({
            uniqueId,
            name: lead.name,
            phone: lead.phone,
            email: lead.email || "",
            altPhone,
            city,
            address,
            customerType,
            status: "ACTIVE",
            notes,
            leadSource: lead.leadSource || "",
            convertedFromLead: lead._id,
            createdBy: req.user?._id || null,
        });

        // Keep lead.status as-is (e.g. NEW) — conversion is tracked separately
        lead.convertedCustomer = doc._id;
        lead.convertedAt = new Date();
        await lead.save();

        await populateCustomer(doc);
        res.status(201).json({
            success: true,
            data: toPublic(doc),
            message: "Lead converted to customer",
        });
    } catch (error) {
        if (error.status) {
            return res.status(error.status).json({ success: false, message: error.message });
        }
        if (error?.code === 11000) {
            return res.status(409).json({ success: false, message: "Customer ID conflict — try again" });
        }
        next(error);
    }
};

// GET /admin/customers/list
const getCustomers = async (req, res, next) => {
    try {
        const {
            search,
            status,
            customerType,
            createdFrom,
            createdTo,
            page = 1,
            limit = 10,
        } = req.query;
        const { pageNum, limitNum, skip } = parsePagination(page, limit);
        const filter = {};

        if (status) {
            const st = String(status).toUpperCase();
            if (!CUSTOMER_STATUSES.includes(st)) {
                return res.status(400).json({ success: false, message: "Invalid status" });
            }
            filter.status = st;
        }

        if (customerType) {
            const t = String(customerType).toUpperCase();
            if (!CUSTOMER_TYPES.includes(t)) {
                return res.status(400).json({ success: false, message: "Invalid customer type" });
            }
            filter.customerType = t;
        }

        if (createdFrom || createdTo) {
            filter.createdAt = {};
            if (createdFrom) {
                const d = new Date(String(createdFrom));
                if (Number.isNaN(d.getTime())) {
                    return res.status(400).json({ success: false, message: "Invalid createdFrom" });
                }
                filter.createdAt.$gte = d;
            }
            if (createdTo) {
                const d = new Date(String(createdTo));
                if (Number.isNaN(d.getTime())) {
                    return res.status(400).json({ success: false, message: "Invalid createdTo" });
                }
                d.setHours(23, 59, 59, 999);
                filter.createdAt.$lte = d;
            }
        }

        if (search) {
            const rx = { $regex: escapeRegex(String(search)), $options: "i" };
            const digits = digitsOnly(search, 15);
            filter.$or = [
                { name: rx },
                { email: rx },
                { phone: digits ? { $regex: escapeRegex(digits) } : rx },
                { altPhone: digits ? { $regex: escapeRegex(digits) } : rx },
                { city: rx },
                { address: rx },
                { notes: rx },
                { code: rx },
                { uniqueId: rx },
            ];
        }

        const [total, rows] = await Promise.all([
            Customer.countDocuments(filter),
            Customer.find(filter)
                .populate("convertedFromLead", "code uniqueId name phone")
                .skip(skip)
                .limit(limitNum)
                .sort({ createdAt: -1 }),
        ]);

        res.status(200).json({
            success: true,
            data: rows.map(toPublic),
            pagination: {
                total,
                page: pageNum,
                pages: Math.ceil(total / limitNum) || 1,
                limit: limitNum,
            },
        });
    } catch (error) {
        next(error);
    }
};

// GET /admin/customers/details/:code
const getCustomerById = async (req, res, next) => {
    try {
        const doc = await findCustomerByCode(req.params.code);
        if (!doc) {
            return res.status(404).json({ success: false, message: "Customer not found" });
        }
        await populateCustomer(doc);
        res.status(200).json({ success: true, data: toPublic(doc) });
    } catch (error) {
        next(error);
    }
};

// PATCH /admin/customers/update/:code
const updateCustomer = async (req, res, next) => {
    try {
        const doc = await findCustomerByCode(req.params.code);
        if (!doc) {
            return res.status(404).json({ success: false, message: "Customer not found" });
        }
        const payload = parseCustomerPayload(req.body || {}, { partial: true });
        Object.assign(doc, payload);

        const uploaded = await collectUploadedDocs(req);
        const removeIds = parseRemoveDocumentIds(req.body || {});
        if (uploaded.length || removeIds.length) {
            doc.documents = await mergeDocuments(doc.documents, uploaded, removeIds);
        }

        await doc.save();
        await populateCustomer(doc);
        res.status(200).json({ success: true, data: toPublic(doc), message: "Customer updated" });
    } catch (error) {
        if (error.status) {
            return res.status(error.status).json({ success: false, message: error.message });
        }
        next(error);
    }
};

// PATCH /admin/customers/status/:code
const changeCustomerStatus = async (req, res, next) => {
    try {
        const { status } = req.body || {};
        if (!CUSTOMER_STATUSES.includes(String(status || "").toUpperCase())) {
            return res.status(400).json({ success: false, message: "Invalid status. Use ACTIVE or INACTIVE" });
        }
        const doc = await findCustomerByCode(req.params.code);
        if (!doc) {
            return res.status(404).json({ success: false, message: "Customer not found" });
        }
        doc.status = String(status).toUpperCase();
        await doc.save();
        await populateCustomer(doc);
        res.status(200).json({ success: true, data: toPublic(doc), message: "Status updated" });
    } catch (error) {
        next(error);
    }
};

// DELETE /admin/customers/:code
const deleteCustomer = async (req, res, next) => {
    try {
        const doc = await findCustomerByCode(req.params.code);
        if (!doc) {
            return res.status(404).json({ success: false, message: "Customer not found" });
        }

        if (doc.convertedFromLead) {
            await Lead.updateOne(
                { _id: doc.convertedFromLead },
                {
                    $set: { convertedAt: null },
                    $unset: { convertedCustomer: 1 },
                }
            );
        }

        for (const d of doc.documents || []) {
            await removeStoredDocument(d).catch(() => {});
        }

        await doc.deleteOne();
        res.status(200).json({ success: true, message: "Customer deleted" });
    } catch (error) {
        next(error);
    }
};

module.exports = {
    createCustomer,
    getCustomers,
    getCustomerById,
    updateCustomer,
    changeCustomerStatus,
    deleteCustomer,
    convertLeadToCustomer,
    CUSTOMER_TYPES,
    CUSTOMER_STATUSES,
};
