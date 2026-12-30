/**
 * Builds the client Postman collection, environment, and flow PDF
 * from the live Express route files. No secrets are written.
 */
const fs = require("fs");
const path = require("path");
const PDFDocument = require(path.join(__dirname, "..", "Backend", "node_modules", "pdfkit", "js", "pdfkit.js"));

const ROOT = path.join(__dirname, "..");
const ROUTES = path.join(ROOT, "Backend", "routes");
const OUT = path.join(__dirname, "client");

const MOUNTS = [
    { file: "auth.routes.js", prefix: "/auth", auth: false },
    { file: "admin.routes.js", prefix: "/admin", auth: true },
    { file: "staff.routes.js", prefix: "/admin/staff", auth: true },
    { file: "permission.routes.js", prefix: "/admin/permissions", auth: true },
    { file: "company.routes.js", prefix: "/admin/company", auth: true },
    { file: "apiSettings.routes.js", prefix: "/admin/api-settings", auth: true },
];

const BODIES = {
    "POST /auth/login": { email: "{{email}}", password: "{{password}}" },
    "POST /auth/refresh-token": { refreshToken: "{{refreshToken}}" },
    "POST /auth/admin/register": {
        admin_secret: "{{adminSecret}}",
        name: "Admin User",
        email: "admin@example.com",
        phone: "9876543210",
        password: "{{password}}",
        address: { city: "Dehradun", state: "Uttarakhand" },
    },
    "PATCH /auth/profile": { name: "Admin User", phone: "9876543210" },
    "POST /admin/departments/create": { name: "Operations", description: "Trip operations" },
    "PATCH /admin/departments/update/:id": { name: "Operations", description: "Updated" },
    "PATCH /admin/departments/status/:id": { status: "ACTIVE" },
    "POST /admin/designations/create": { name: "Booking Executive", department: "{{departmentId}}" },
    "PATCH /admin/designations/update/:id": { name: "Booking Executive" },
    "PUT /admin/designations/:id/permissions": { permissions: ["leads.view", "leads.create"] },
    "PATCH /admin/designations/status/:id": { status: "ACTIVE" },
    "POST /admin/staff": {
        name: "Staff User",
        email: "staff@example.com",
        phone: "9876543211",
        password: "{{password}}",
        department: "{{departmentId}}",
        designation: "{{designationId}}",
    },
    "PUT /admin/staff/:id/permissions": { grant: ["leads.view"], deny: [] },
    "POST /admin/leads/create": {
        name: "Rahul Sharma",
        phone: "9876543210",
        email: "rahul@example.com",
        tripType: "{{tripTypeId}}",
        pickupLocation: "Dehradun Railway Station",
        dropLocation: "Mussoorie",
        zone: "{{zoneId}}",
        stoppages: ["Kempty Falls"],
        passengers: 4,
        luggage: 2,
        bookingReference: "REF-1001",
        travelDate: "2026-12-25",
        travelTime: "09:00 AM",
        leadSource: "CALL",
        remark: "Need SUV",
    },
    "PATCH /admin/leads/update/:code": { remark: "Updated requirement" },
    "PATCH /admin/leads/:code/status": { status: "FOLLOW_UP", notes: "Customer asked to call tomorrow" },
    "POST /admin/leads/:code/follow-ups": {
        followUpDate: "2026-12-22",
        followUpTime: "11:00 AM",
        followUpType: "PHONE_CALL",
        purpose: "Confirm travel date",
        discussionNotes: "Customer asked for SUV fare",
    },
    "PATCH /admin/leads/:code/follow-ups/:followUpId": {
        followUpTime: "12:00 PM",
        discussionNotes: "Updated discussion",
    },
    "POST /admin/leads/:code/follow-ups/:followUpId/complete": {
        discussionNotes: "Customer confirmed the trip",
        customerResponse: "INTERESTED",
    },
    "POST /admin/leads/:code/follow-ups/:followUpId/reschedule": {
        followUpDate: "2026-12-23",
        followUpTime: "12:00",
        notes: "Customer not reachable",
    },
    "POST /admin/leads/:code/quotations": {
        customerName: "Rahul Sharma",
        customerPhone: "9876543210",
        pickupAddress: "Dehradun Railway Station",
        dropAddress: "Mussoorie",
        travelDate: "2026-12-25",
        vehicleCategory: "{{carCategoryId}}",
        baseFare: 4500,
        gstPercent: 5,
        tollCharges: 200,
        parkingCharges: 100,
    },
    "PATCH /admin/leads/:code/quotations/:quotationId": {
        baseFare: 4800,
        gstPercent: 5,
        tollCharges: 200,
        parkingCharges: 100,
    },
    "POST /admin/leads/:code/documents": { documentName: "Customer ID proof" },
    "POST /admin/leads/:code/quotations/:quotationId/send": {
        channels: ["EMAIL"],
        emailTo: "rahul@example.com",
    },
    "POST /admin/leads/:code/quotations/:quotationId/reject": { reason: "Customer chose another option" },
    "POST /admin/leads/:code/approve-customer": { customerType: "UNVERIFIED" },
    "POST /admin/leads/:code/final-trip": {
        pickupLocation: "Dehradun Railway Station",
        dropLocation: "Mussoorie",
        travelDate: "2026-12-25",
        vehicleType: "SUV",
    },
    "POST /admin/leads/:code/payment-config": {
        paymentMode: "COMPANY",
        collectionType: "FULL",
        totalAmount: 5000,
    },
    "POST /admin/leads/:code/payments": {
        amount: 5000,
        paidTo: "COMPANY",
        paymentMethod: "UPI",
        transactionReference: "UPI123456",
        paymentDate: "2026-12-21",
        paymentType: "FULL",
    },
    "PATCH /admin/leads/:code/payments/:paymentId": { notes: "Reference corrected" },
    "POST /admin/leads/:code/confirm-booking": {},
    "POST /admin/leads/:code/assign-fleet": {
        driverId: "{{driverId}}",
        vehicleId: "{{vehicleId}}",
        driverFare: 3000,
    },
    "PATCH /admin/leads/:code/fleet-fare": { driverFare: 3000 },
    "POST /admin/leads/:code/payment-qr/send": { amount: 2500, paidTo: "COMPANY" },
    "POST /admin/leads/:code/razorpay/verify": {
        razorpay_order_id: "{{razorpayOrderId}}",
        razorpay_payment_id: "{{razorpayPaymentId}}",
        razorpay_signature: "{{razorpaySignature}}",
    },
    "POST /admin/payments/:id/void": { reason: "Duplicate entry" },
    "POST /admin/accounts/driver-payout": {
        leadCode: "{{leadCode}}",
        amount: 1500,
        method: "UPI",
        reference: "UTR123",
        paymentDate: "2026-12-21",
        payoutType: "PARTIAL",
    },
    "PUT /admin/accounts/driver-payout/:bookingId/entries/:entryId": {
        amount: 1500,
        method: "UPI",
        reference: "UTR123",
    },
    "POST /admin/leads/:code/invoices": { notes: "Trip invoice" },
    "PATCH /admin/leads/:code/invoices/:invoiceId": { notes: "Updated invoice note" },
    "POST /admin/leads/:code/invoices/:invoiceId/send": {
        channels: ["EMAIL"],
        emailTo: "rahul@example.com",
    },
    "POST /admin/leads/:code/razorpay/order": { amount: 2500 },
    "POST /admin/leads/:code/convert": { customerType: "UNVERIFIED" },
    "POST /admin/customers/create": {
        name: "Rahul Sharma",
        phone: "9876543210",
        email: "rahul@example.com",
        customerType: "UNVERIFIED",
    },
    "PATCH /admin/customers/status/:code": { status: "ACTIVE" },
    "POST /admin/drivers/create": {
        name: "Driver One",
        phone: "9876543212",
        licenseNumber: "UK0720260001234",
        aadhaarNumber: "123412341234",
        vendor: "{{vendorId}}",
        address: {
            street: "Rajpur Road",
            locality: "Jakhan",
            city: "Dehradun",
            state: "Uttarakhand",
            pincode: "248001",
        },
    },
    "PATCH /admin/drivers/update/:code": { phone: "9876543212" },
    "PATCH /admin/drivers/status/:code": { status: "ACTIVE" },
    "PATCH /admin/drivers/verification/:code": { verificationStatus: "VERIFIED" },
    "POST /admin/vehicles/lookup-rc": { vehicleNumber: "UK07TA1234" },
    "POST /admin/vehicles/create": {
        vehicleNumber: "UK07TA1234",
        makerModel: "Innova",
        category: "{{carCategoryId}}",
    },
    "PATCH /admin/vehicles/update/:code": { makerModel: "Innova Crysta" },
    "PATCH /admin/vehicles/status/:code": { status: "ACTIVE" },
    "POST /admin/vendors/create": {
        name: "Vendor One",
        phone: "9876543213",
        vendorType: "{{vendorTypeId}}",
        address: {
            line1: "Rajpur Road",
            city: "Dehradun",
            state: "Uttarakhand",
            pincode: "248001",
        },
    },
    "PATCH /admin/vendors/update/:id": { phone: "9876543213" },
    "POST /admin/drivers/:code/convert": {
        name: "Driver One",
        phone: "9876543212",
        vendorType: "{{vendorTypeId}}",
        address: {
            line1: "Rajpur Road",
            city: "Dehradun",
            state: "Uttarakhand",
            pincode: "248001",
        },
    },
    "PATCH /admin/vendors/status/:id": { status: "ACTIVE" },
    "POST /admin/vendor-types/create": { name: "Fleet Owner" },
    "PATCH /admin/vendor-types/update/:id": { name: "Fleet Owner", description: "Updated" },
    "PATCH /admin/vendor-types/status/:id": { status: "ACTIVE" },
    "POST /admin/car-categories/create": { name: "SUV" },
    "PATCH /admin/car-categories/update/:id": { name: "SUV", description: "Updated" },
    "PATCH /admin/car-categories/status/:id": { status: "ACTIVE" },
    "POST /admin/trip-types/create": { name: "Outstation", requiresEndDate: true },
    "PATCH /admin/trip-types/update/:id": { name: "Outstation", requiresEndDate: true },
    "PATCH /admin/trip-types/status/:id": { status: "ACTIVE" },
    "POST /admin/zones/create": {"name":"Dehradun","companyDetails":{"name":"Trueway Taxis","address":"Rajpur Road, Dehradun","gstNumber":"05AAAAA0000A1Z5","phone":"9876543210","email":"office@example.com","website":"https://example.com"},"bankDetails":{"bankName":"State Bank of India","accountHolder":"Trueway Taxis","accountNumber":"123456789012","ifscCode":"SBIN0001234","branch":"Rajpur Road","upiId":"trueway@upi"}},
    "PATCH /admin/zones/update/:id": {"name":"Dehradun","companyDetails":{"name":"Trueway Taxis","address":"Rajpur Road, Dehradun","gstNumber":"05AAAAA0000A1Z5","phone":"9876543210","email":"office@example.com","website":"https://example.com"},"bankDetails":{"bankName":"State Bank of India","accountHolder":"Trueway Taxis","accountNumber":"123456789012","ifscCode":"SBIN0001234","branch":"Rajpur Road","upiId":"trueway@upi"}},
    "PATCH /admin/zones/status/:id": { status: "ACTIVE" },
    "PUT /admin/company": { name: "Trueway Taxis", phone: "9876543210", email: "office@example.com" },
    "PUT /admin/api-settings": {
        email: { senderEmail: "office@example.com", senderPassword: "" },
        razorpay: { keyId: "", keySecret: "" },
        regCheck: { username: "", baseUrl: "https://www.regcheck.org.uk/api/reg.asmx" },
    },
    "PATCH /admin/permissions/:id": { label: "View reports", status: "ACTIVE" },
    "PATCH /admin/customers/update/:code": { name: "Rahul Sharma", phone: "9876543210" },
    "PATCH /admin/staff/:id": { name: "Staff User", phone: "9876543211" },
    "PUT /admin/notifications/preferences": { leads: true, payments: true, bookings: true },
    "POST /admin/permissions": {
        key: "reports.view",
        label: "View reports",
        groupKey: "reports",
        groupLabel: "Reports",
    },
};

const NO_BODY = new Set([
    "POST /auth/logout",
    "POST /admin/leads/:code/confirm-booking",
    "POST /admin/leads/:code/quotations/:quotationId/duplicate",
    "POST /admin/leads/:code/quotations/:quotationId/pdf",
    "POST /admin/leads/:code/quotations/:quotationId/accept",
    "POST /admin/leads/:code/start-trip",
    "POST /admin/leads/:code/complete-trip",
    "POST /admin/accounts/driver-payout/:bookingId/unlock",
    "POST /admin/notifications/read-all",
    "POST /admin/notifications/:id/read",
    "POST /admin/permissions/seed",
]);

const uploadFieldsFor = (routePath) => {
    if (routePath === "/admin/staff" || routePath === "/admin/staff/:id") return ["documents"];
    if (routePath.includes("/vendors/") || (routePath.includes("/drivers/") && routePath.endsWith("/convert"))) {
        return ["cancelledCheque", "aadhaar", "pan", "companyRegistration", "gstCertificate", "others"];
    }
    if (routePath.includes("/drivers/")) return ["aadhaar", "drivingLicence", "others"];
    if (routePath.includes("/vehicles/")) return ["images"];
    if (routePath.includes("/customers/")) return ["documents"];
    if (routePath.endsWith("/documents")) return ["document"];
    if (routePath.includes("/payments") || routePath.includes("/driver-payout")) return ["proof"];
    if (routePath === "/admin/company") return ["logo", "qrCode"];
    return ["file"];
};

const folderFor = (fullPath) => {
    if (fullPath.startsWith("/auth") || fullPath === "/health") return "01 Auth";
    if (fullPath.includes("/dashboard")) return "02 Dashboard";
    if (fullPath.includes("/departments") || fullPath.includes("/designations") || fullPath.includes("/staff") || fullPath.includes("/permissions")) {
        return "03 Staff & Access";
    }
    if (fullPath.includes("/quotations")) return "06 Quotations";
    if (fullPath.includes("/follow-ups")) return "05 Follow-ups";
    if (fullPath.includes("/leads") && (fullPath.includes("/payment") || fullPath.includes("/razorpay") || fullPath.includes("/booking") || fullPath.includes("/assign-fleet") || fullPath.includes("/fleet-fare") || fullPath.includes("/trip") || fullPath.includes("/final-trip") || fullPath.includes("/approve-customer") || fullPath.includes("/documents"))) {
        return "07 Booking & Payment";
    }
    if (fullPath.includes("/invoices")) return "08 Invoices";
    if (fullPath.includes("/leads")) return "04 Leads";
    if (fullPath.includes("/customers")) return "09 Customers";
    if (fullPath.includes("/drivers") || fullPath.includes("/vehicles") || fullPath.includes("/vendors") || fullPath.includes("/vendor-types") || fullPath.includes("/car-categories")) {
        return "10 Fleet";
    }
    if (fullPath.includes("/trip-types") || fullPath.includes("/zones")) return "11 Masters";
    if (fullPath.includes("/payments") || fullPath.includes("/accounts")) return "12 Accounts";
    if (fullPath.includes("/notifications")) return "13 Notifications";
    return "14 Company & Settings";
};

const titleFor = (method, fullPath) => `${method} ${fullPath}`;

const idVariable = (fullPath) => {
    if (fullPath.includes("/departments/")) return "{{departmentId}}";
    if (fullPath.includes("/designations/")) return "{{designationId}}";
    if (fullPath.includes("/vendor-types/")) return "{{vendorTypeId}}";
    if (fullPath.includes("/vendors/")) return "{{vendorId}}";
    if (fullPath.includes("/car-categories/")) return "{{carCategoryId}}";
    if (fullPath.includes("/trip-types/")) return "{{tripTypeId}}";
    if (fullPath.includes("/zones/")) return "{{zoneId}}";
    if (fullPath.includes("/payments/")) return "{{paymentId}}";
    if (fullPath.includes("/permissions/")) return "{{permissionId}}";
    if (fullPath.includes("/staff/")) return "{{staffId}}";
    if (fullPath.includes("/notifications/")) return "{{id}}";
    return "{{recordId}}";
};

const pathVars = (fullPath) => {
    const vars = [];
    const re = /:([A-Za-z]+)/g;
    let match;
    while ((match = re.exec(fullPath))) {
        const key = match[1];
        const value =
            key === "code"
                ? fullPath.includes("/customers/")
                    ? "{{customerCode}}"
                    : fullPath.includes("/drivers/")
                      ? "{{driverCode}}"
                      : fullPath.includes("/vehicles/")
                        ? "{{vehicleCode}}"
                        : "{{leadCode}}"
                : key === "id"
                  ? idVariable(fullPath)
                  : `{{${key}}}`;
        vars.push({ key, value });
    }
    return vars;
};

const queryFor = (route) => {
    if (route.method !== "GET") return [];
    if (route.path === "/admin/dashboard") return [{ key: "range", value: "7d" }];
    if (route.path === "/admin/leads/check-duplicates") return [{ key: "phone", value: "9876543210" }];
    if (route.path === "/admin/accounts/trips/search") {
        return [
            { key: "search", value: "Rahul" },
            { key: "page", value: "1" },
            { key: "limit", value: "20" },
        ];
    }
    if (/\/(list|quotations|invoices|payments|notifications)$/.test(route.path) || route.path.endsWith("/list")) {
        return [
            { key: "page", value: "1" },
            { key: "limit", value: "10" },
        ];
    }
    return [];
};

const postmanPath = (fullPath) => fullPath.replace(/:([A-Za-z]+)/g, "{{$1}}").replace("{{code}}", "{{leadCode}}");

const parseRoutes = () => {
    const routes = [{ method: "GET", path: "/health", auth: false, permission: "", upload: false, source: "app.js" }];
    for (const mount of MOUNTS) {
        const text = fs.readFileSync(path.join(ROUTES, mount.file), "utf8");
        const re = /router\.(get|post|put|patch|delete)\(\s*(?:\r?\n\s*)?["'`]([^"'`]+)["'`]/g;
        let match;
        while ((match = re.exec(text))) {
            const method = match[1].toUpperCase();
            const local = match[2] === "/" ? "" : match[2];
            const fullPath = `${mount.prefix}${local}`.replace(/\/$/, "") || mount.prefix;
            const nextAt = text.indexOf("router.", match.index + 8);
            const window = text.slice(match.index, nextAt === -1 ? match.index + 400 : nextAt);
            const perm = window.match(/requirePermission\(([^)]*)\)/);
            const authNeeded = mount.file === "auth.routes.js" ? /authenticate/.test(window) : true;
            routes.push({
                method,
                path: fullPath,
                auth: authNeeded,
                permission: perm ? perm[1].replace(/["'\s]/g, "") : "",
                upload: /receive[A-Za-z]+/.test(window),
                source: mount.file,
            });
        }
    }
    return routes;
};

const requestItem = (route) => {
    const key = `${route.method} ${route.path}`;
    const body = BODIES[key];
    const vars = pathVars(route.path);
    let urlPath = route.path;
    for (const item of vars) urlPath = urlPath.replace(`:${item.key}`, item.value);
    const item = {
        name: titleFor(route.method, route.path),
        request: {
            method: route.method,
            header: [{ key: "Accept", value: "application/json" }],
            url: {
                raw: `{{baseUrl}}${urlPath}`,
                host: ["{{baseUrl}}"],
                path: urlPath.split("/").filter(Boolean),
            },
            description: [
                route.auth ? "Auth: Bearer {{accessToken}}" : "Auth: none",
                route.permission ? `Permission: ${route.permission}` : "",
                route.upload
                    ? `This endpoint accepts multipart form-data. Attach files in: ${uploadFieldsFor(route.path).join(", ")}.`
                    : "",
                body ? "Example body is a starting sample. Replace ids and dates before sending." : "",
                NO_BODY.has(key) ? "No body required." : "",
            ]
                .filter(Boolean)
                .join("\n"),
        },
        response: [],
    };
    if (!route.auth) item.request.auth = { type: "noauth" };
    const query = queryFor(route);
    if (query.length) {
        item.request.url.query = query;
        const search = query
            .filter((entry) => entry.value !== "")
            .map((entry) => `${entry.key}=${encodeURIComponent(entry.value)}`)
            .join("&");
        if (search) item.request.url.raw += `?${search}`;
    }
    if (route.upload && ["POST", "PUT", "PATCH"].includes(route.method)) {
        const form = Object.entries(body || {}).map(([field, value]) => ({
            key: field,
            value: typeof value === "string" ? value : JSON.stringify(value),
            type: "text",
        }));
        for (const field of uploadFieldsFor(route.path)) {
            form.push({ key: field, type: "file", src: [] });
        }
        item.request.body = { mode: "formdata", formdata: form };
    } else if (body && ["POST", "PUT", "PATCH"].includes(route.method)) {
        item.request.header.push({ key: "Content-Type", value: "application/json" });
        item.request.body = { mode: "raw", raw: JSON.stringify(body, null, 2), options: { raw: { language: "json" } } };
    }
    if (route.path === "/auth/login") {
        item.event = [
            {
                listen: "test",
                script: {
                    type: "text/javascript",
                    exec: [
                        "const json = pm.response.json();",
                        "if (json && json.data && json.data.accessToken) {",
                        "  pm.environment.set('accessToken', json.data.accessToken);",
                        "  pm.environment.set('refreshToken', json.data.refreshToken || '');",
                        "}",
                    ],
                },
            },
        ];
    }
    if (route.path === "/auth/refresh-token") {
        item.event = [
            {
                listen: "test",
                script: {
                    type: "text/javascript",
                    exec: [
                        "const json = pm.response.json();",
                        "if (json && json.data && json.data.accessToken) {",
                        "  pm.environment.set('accessToken', json.data.accessToken);",
                        "  pm.environment.set('refreshToken', json.data.refreshToken || '');",
                        "}",
                    ],
                },
            },
        ];
    }
    return item;
};

const buildCollection = (routes) => {
    const folders = new Map();
    for (const route of routes) {
        const folder = folderFor(route.path);
        if (!folders.has(folder)) folders.set(folder, []);
        folders.get(folder).push(requestItem(route));
    }
    return {
        info: {
            name: "Trueway Taxis CRM API",
            description:
                "Complete Trueway Taxis CRM API for client use.\n\n1. Import this collection and the environment.\n2. Set baseUrl, email, and password in the environment.\n3. Run Auth > POST /auth/login. The token is saved automatically.\n4. Follow the flow PDF: Lead > Quotation > Booking > Payment > Fleet > Invoice.\n\nDo not share real passwords inside the collection. Keep them only in your local environment.",
            schema: "https://schema.getpostman.com/json/collection/v2.1.0/collection.json",
        },
        auth: {
            type: "bearer",
            bearer: [{ key: "token", value: "{{accessToken}}", type: "string" }],
        },
        item: [...folders.entries()]
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([name, item]) => ({ name, item })),
    };
};

const environment = () => ({
    name: "Trueway Local",
    values: [
        { key: "baseUrl", value: "http://localhost:4500/api/v1", enabled: true },
        { key: "email", value: "", enabled: true },
        { key: "password", value: "", enabled: true, type: "secret" },
        { key: "accessToken", value: "", enabled: true, type: "secret" },
        { key: "refreshToken", value: "", enabled: true, type: "secret" },
        { key: "adminSecret", value: "", enabled: true, type: "secret" },
        { key: "leadCode", value: "", enabled: true },
        { key: "customerCode", value: "", enabled: true },
        { key: "driverCode", value: "", enabled: true },
        { key: "vehicleCode", value: "", enabled: true },
        { key: "quotationId", value: "", enabled: true },
        { key: "followUpId", value: "", enabled: true },
        { key: "paymentId", value: "", enabled: true },
        { key: "invoiceId", value: "", enabled: true },
        { key: "bookingId", value: "", enabled: true },
        { key: "entryId", value: "", enabled: true },
        { key: "departmentId", value: "", enabled: true },
        { key: "designationId", value: "", enabled: true },
        { key: "staffId", value: "", enabled: true },
        { key: "permissionId", value: "", enabled: true },
        { key: "tripTypeId", value: "", enabled: true },
        { key: "carCategoryId", value: "", enabled: true },
        { key: "vendorId", value: "", enabled: true },
        { key: "vendorTypeId", value: "", enabled: true },
        { key: "zoneId", value: "", enabled: true },
        { key: "driverId", value: "", enabled: true },
        { key: "vehicleId", value: "", enabled: true },
        { key: "razorpayOrderId", value: "", enabled: true },
        { key: "razorpayPaymentId", value: "", enabled: true },
        { key: "razorpaySignature", value: "", enabled: true, type: "secret" },
        { key: "recordId", value: "", enabled: true },
        { key: "id", value: "", enabled: true },
    ],
    _postman_variable_scope: "environment",
});

const box = (doc, x, y, w, h, title, sub) => {
    doc.roundedRect(x, y, w, h, 6).fillAndStroke("#0F3D3E", "#0F3D3E");
    doc.fillColor("#FFFFFF").font("Helvetica-Bold").fontSize(10).text(title, x + 8, y + 10, { width: w - 16 });
    if (sub) doc.font("Helvetica").fontSize(8).fillColor("#D7F3F1").text(sub, x + 8, y + 26, { width: w - 16 });
};

const arrow = (doc, x1, y1, x2, y2) => {
    doc.strokeColor("#0F3D3E").lineWidth(1.5).moveTo(x1, y1).lineTo(x2, y2).stroke();
    if (Math.abs(x2 - x1) >= Math.abs(y2 - y1)) {
        const dir = x2 >= x1 ? 1 : -1;
        doc.fillColor("#0F3D3E")
            .polygon([x2, y2], [x2 - dir * 7, y2 - 4], [x2 - dir * 7, y2 + 4])
            .fill();
    } else {
        const dir = y2 >= y1 ? 1 : -1;
        doc.fillColor("#0F3D3E")
            .polygon([x2, y2], [x2 - 4, y2 - dir * 7], [x2 + 4, y2 - dir * 7])
            .fill();
    }
};

const writePdf = (file, routeCount) =>
    new Promise((resolve, reject) => {
        const doc = new PDFDocument({ size: "A4", margin: 36 });
        const stream = fs.createWriteStream(file);
        doc.pipe(stream);

        doc.rect(0, 0, 595, 108).fill("#0F3D3E");
        doc.fillColor("#FFFFFF").font("Helvetica-Bold").fontSize(22).text("Trueway Taxis CRM", 36, 34);
        doc.font("Helvetica").fontSize(12).text("Client API pack and business flow", 36, 64);
        doc.fillColor("#163A3A").font("Helvetica").fontSize(10);
        doc.text(`Complete API set: ${routeCount} endpoints. Base URL example: http://localhost:4500/api/v1`, 36, 124);
        doc.text("Login returns data.accessToken. Later calls send Authorization: Bearer <token>.", 36, 140);
        doc.text("Lead detail uses the lead code, for example led_..., not the display id TWLED0046.", 36, 156);

        doc.font("Helvetica-Bold").fontSize(13).fillColor("#163A3A").text("1. Login flow", 36, 186);
        box(doc, 36, 210, 140, 46, "1. Login", "POST /auth/login");
        arrow(doc, 176, 233, 206, 233);
        box(doc, 206, 210, 150, 46, "2. Save token", "accessToken");
        arrow(doc, 356, 233, 386, 233);
        box(doc, 386, 210, 160, 46, "3. Call CRM APIs", "Bearer token");

        doc.font("Helvetica-Bold").fontSize(13).fillColor("#163A3A").text("2. Trip flow", 36, 278);
        const steps = [
            ["Lead", "Create enquiry"],
            ["Follow-up", "Call customer"],
            ["Quotation", "Send fare"],
            ["Accept", "Customer OK"],
            ["Payment", "Advance or full"],
            ["Booking", "Confirm trip"],
            ["Fleet", "Driver and car"],
            ["Complete", "Trip done"],
            ["Invoice", "Send the bill"],
        ];
        steps.forEach((step, index) => {
            const col = index % 3;
            const row = Math.floor(index / 3);
            const x = 36 + col * 180;
            const y = 304 + row * 78;
            box(doc, x, y, 148, 46, `${index + 1}. ${step[0]}`, step[1]);
            if (col < 2) arrow(doc, x + 148, y + 23, x + 176, y + 23);
            if (col === 2 && row < 2) arrow(doc, x + 74, y + 46, x + 74, y + 72);
        });
        doc.font("Helvetica").fontSize(9).fillColor("#163A3A").text(
            "Folders: 04 Leads, 05 Follow-ups, 06 Quotations, 07 Booking & Payment, 10 Fleet, 08 Invoices.",
            36,
            540,
            { width: 520 }
        );
        doc.text("Copy each response code into the environment before the next call.", 36, 556);

        doc.addPage();
        doc.fillColor("#163A3A").font("Helvetica-Bold").fontSize(13).text("3. Payment flow", 36, 40);
        box(doc, 36, 68, 150, 50, "1. Payment config", "COMPANY or DRIVER");
        arrow(doc, 186, 93, 216, 93);
        box(doc, 216, 68, 150, 50, "2. Collect money", "UPI, cash, or QR");
        arrow(doc, 366, 93, 396, 93);
        box(doc, 396, 68, 150, 50, "3. Confirm paid", "QR status Paid");

        doc.fillColor("#163A3A").font("Helvetica-Bold").fontSize(13).text("4. Driver payout flow", 36, 146);
        box(doc, 36, 174, 150, 50, "1. Set driver fare", "On the booking");
        arrow(doc, 186, 199, 216, 199);
        box(doc, 216, 174, 150, 50, "2. Record payout", "Use leadCode");
        arrow(doc, 366, 199, 396, 199);
        box(doc, 396, 174, 150, 50, "3. Lock entry", "After it is paid");

        doc.fillColor("#163A3A").font("Helvetica-Bold").fontSize(13).text("5. How to run the Postman collection", 36, 252);
        const lines = [
            "1. Import Trueway-Taxis-CRM.postman_collection.json.",
            "2. Import Trueway-Local.postman_environment.json and select it.",
            "3. Set baseUrl, email, and password in the environment only.",
            "4. Run 01 Auth, POST /auth/login. The token is saved automatically.",
            "5. Create masters if needed: trip type, car category, vendor, driver, vehicle.",
            "6. Follow the trip flow: lead, follow-up, quotation, payment, booking, fleet, invoice.",
            "7. Paste returned ids into leadCode, quotationId, bookingId, driverId, and vehicleId.",
            "8. Upload APIs use form-data. Attach the named file field shown on that request.",
        ];
        doc.font("Helvetica").fontSize(10).fillColor("#163A3A");
        lines.forEach((line, index) => doc.text(line, 36, 278 + index * 18, { width: 520 }));

        doc.fillColor("#163A3A").font("Helvetica-Bold").fontSize(13).text("6. Collection folders", 36, 440);
        const modules = [
            ["01 Auth", "Login and tokens"],
            ["02 Dashboard", "Range totals"],
            ["03 Staff", "Departments and access"],
            ["04 Leads", "Enquiry list"],
            ["05 Follow-ups", "Call schedule"],
            ["06 Quotations", "Fare and PDF"],
            ["07 Booking", "Pay and confirm"],
            ["08 Invoices", "Bill and send"],
            ["09 Customers", "Customer records"],
            ["10 Fleet", "Driver, car, vendor"],
            ["11 Masters", "Trip type and zone"],
            ["12 Accounts", "Payments and payout"],
            ["13 Alerts", "Notifications"],
            ["14 Settings", "Company and keys"],
        ];
        modules.forEach((item, index) => {
            const col = index % 2;
            const row = Math.floor(index / 2);
            const x = 36 + col * 270;
            const y = 466 + row * 46;
            box(doc, x, y, 250, 38, item[0], item[1]);
        });

        doc.end();
        stream.on("finish", resolve);
        stream.on("error", reject);
    });

const main = async () => {
    fs.mkdirSync(OUT, { recursive: true });
    const routes = parseRoutes();
    const collection = buildCollection(routes);
    fs.writeFileSync(path.join(OUT, "Trueway-Taxis-CRM.postman_collection.json"), JSON.stringify(collection, null, 2));
    fs.writeFileSync(path.join(OUT, "Trueway-Local.postman_environment.json"), JSON.stringify(environment(), null, 2));
    fs.writeFileSync(
        path.join(OUT, "routes.json"),
        JSON.stringify(
            routes.map((route) => ({ method: route.method, path: route.path, auth: route.auth })),
            null,
            2
        )
    );
    await writePdf(path.join(OUT, "Trueway-CRM-API-Flow.pdf"), routes.length);
    console.log(`Wrote ${routes.length} endpoints`);
};

main().catch((error) => {
    console.error(error);
    process.exit(1);
});
