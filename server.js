const express = require("express");
const cors = require("cors");
const mongoose = require("mongoose");
const multer = require("multer");
const cloudinary = require("cloudinary").v2;
const admin = require("firebase-admin");
const path = require("path");
const fs = require("fs");
require("dotenv").config();
const { Resend } = require("resend");

const app = express();
const PORT = process.env.PORT || 5000;

const { initializeApp, cert, getApps } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");

// --- 1. FIREBASE ADMIN INIT ---
const serviceAccountPath = path.join(__dirname, "firebase-service-account.json");

if (!getApps().length) {
    if (fs.existsSync(serviceAccountPath)) {
        const serviceAccount = require(serviceAccountPath);
        initializeApp({
            credential: cert(serviceAccount)
        });
    } else if (process.env.FIREBASE_SERVICE_ACCOUNT_JSON) {
        const serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON);
        initializeApp({
            credential: cert(serviceAccount)
        });
    } else {
        initializeApp({
            projectId: process.env.FIREBASE_PROJECT_ID
        });
    }
}

// --- 2. CLOUDINARY INIT ---
cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET
});

// --- 3. RESEND INIT ---
const resendApiKey = (process.env.RESEND_API_KEY || "").trim();
const resend = new Resend(resendApiKey);

// --- 4. MONGODB CONNECTION & SCHEMAS ---
mongoose
    .connect(process.env.MONGODB_URI)
    .then(() => console.log("Connected to MongoDB"))
    .catch((err) => console.error("MongoDB connection error:", err));

const bookingSchema = new mongoose.Schema(
    {
        name: { type: String, required: true, trim: true },
        email: { type: String, required: true, trim: true },
        phone: { type: String, required: true, trim: true },
        service: { type: String, required: true, trim: true },
        serviceText: { type: String, required: true, trim: true },
        status: {
            type: String,
            enum: ["New", "In Progress", "Completed", "Archived"],
            default: "New"
        }
    },
    { timestamps: true }
);

const supportSchema = new mongoose.Schema(
    {
        name: { type: String, required: true, trim: true },
        email: { type: String, required: true, trim: true },
        message: { type: String, required: true, trim: true },
        resolved: { type: Boolean, default: false }
    },
    { timestamps: true }
);

const clientSchema = new mongoose.Schema(
    {
        name: { type: String, required: true, trim: true },
        websiteUrl: { type: String, default: "", trim: true },
        logoUrl: { type: String, required: true },
        cloudinaryId: { type: String, default: "" }
    },
    { timestamps: true }
);

const portfolioSchema = new mongoose.Schema(
    {
        title: { type: String, required: true, trim: true },
        tagline: { type: String, required: true, trim: true },
        category: { type: String, default: "General", trim: true },
        projectUrl: { type: String, default: "", trim: true },
        imageUrl: { type: String, required: true },
        cloudinaryId: { type: String, default: "" }
    },
    { timestamps: true }
);

const reviewSchema = new mongoose.Schema(
    {
        authorName: { type: String, required: true, trim: true },
        authorRole: { type: String, required: true, trim: true },
        quote: { type: String, required: true, trim: true },
        avatarUrl: { type: String, required: true },
        cloudinaryId: { type: String, default: "" },
        status: {
            type: String,
            enum: ["Pending", "Approved"],
            default: "Approved"
        }
    },
    { timestamps: true }
);

const faqSchema = new mongoose.Schema(
    {
        question: { type: String, required: true, trim: true },
        answer: { type: String, required: true, trim: true },
        order: { type: Number, default: 0 }
    },
    { timestamps: true }
);

const categorySchema = new mongoose.Schema(
    {
        name: { type: String, required: true, trim: true, unique: true }
    },
    { timestamps: true }
);

const Category = mongoose.model("Category", categorySchema);
const Booking = mongoose.model("Booking", bookingSchema);
const SupportTicket = mongoose.model("SupportTicket", supportSchema);
const ClientItem = mongoose.model("ClientItem", clientSchema);
const PortfolioItem = mongoose.model("PortfolioItem", portfolioSchema);
const ReviewItem = mongoose.model("ReviewItem", reviewSchema);
const FaqItem = mongoose.model("FaqItem", faqSchema);

// --- 5. MIDDLEWARE ---
const allowedOrigins = (process.env.ALLOWED_ORIGIN || "")
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean);

app.use(
    cors({
        origin(origin, callback) {
            if (!origin || allowedOrigins.length === 0 || allowedOrigins.includes(origin)) {
                return callback(null, true);
            }
            return callback(new Error("Not allowed by CORS"));
        }
    })
);

app.use(express.json({ limit: "50kb" }));

const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024 }
});

function uploadBufferToCloudinary(buffer, folder) {
    return new Promise((resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream(
            { folder: `brandace/${folder}`, resource_type: "image" },
            (error, result) => {
                if (error) return reject(error);
                resolve(result);
            }
        );
        stream.end(buffer);
    });
}

async function verifyAdmin(req, res, next) {
    try {
        const authHeader = req.headers.authorization || "";
        if (!authHeader.startsWith("Bearer ")) {
            return res.status(401).json({ ok: false, message: "Missing authorization token." });
        }

        const token = authHeader.split("Bearer ")[1].trim();
        const decoded = await getAuth().verifyIdToken(token);

        const allowedAdminEmail = (process.env.ADMIN_EMAIL || "").trim().toLowerCase();
        if (allowedAdminEmail && (decoded.email || "").toLowerCase() !== allowedAdminEmail) {
            return res.status(403).json({ ok: false, message: "Unauthorized admin account." });
        }

        req.adminUser = decoded;
        next();
    } catch (err) {
        console.error("Firebase token verification failed:", err.code || "", err.message);
        return res.status(401).json({ ok: false, message: "Invalid or expired session. Please log in again." });
    }
}

function escapeHtml(value = "") {
    return String(value)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

function isValidEmail(email = "") {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

// ==========================================
// PUBLIC ENDPOINTS (Landing Page)
// ==========================================

app.get("/api/health", (req, res) => {
    res.json({ ok: true, service: "brandace-fullstack-api" });
});

app.post("/api/contact", async (req, res) => {
    try {
        const name = (req.body.name || "").trim();
        const email = (req.body.email || "").trim();
        const phone = (req.body.phone || "").trim();
        const service = (req.body.service || "").trim();
        const serviceText = (req.body.serviceText || service).trim();

        if (!name || !email || !phone || !serviceText) {
            return res.status(400).json({ ok: false, message: "Please complete all required fields." });
        }
        if (!isValidEmail(email)) {
            return res.status(400).json({ ok: false, message: "Please enter a valid email address." });
        }

        const booking = await Booking.create({ name, email, phone, service, serviceText });

        const fromAddress = (process.env.RESEND_FROM_EMAIL || "").trim();
        const toAddress = (process.env.CONTACT_TO_EMAIL || "").trim();

        if (resendApiKey && fromAddress && toAddress) {
            const { error } = await resend.emails.send({
                from: fromAddress,
                to: [toAddress],
                replyTo: email,
                subject: `New Project Inquiry: ${serviceText} — ${name}`,
                html: `
                    <div style="font-family: Inter, Arial, sans-serif; line-height: 1.6; color: #111;">
                        <h2>New Brandace Project Request</h2>
                        <p><strong>Name:</strong> ${escapeHtml(name)}</p>
                        <p><strong>Email:</strong> ${escapeHtml(email)}</p>
                        <p><strong>Phone:</strong> ${escapeHtml(phone)}</p>
                        <p><strong>Required Service:</strong> ${escapeHtml(serviceText)}</p>
                    </div>
                `
            });
            if (error) console.error("Resend contact warning:", error);
        }

        return res.status(201).json({
            ok: true,
            bookingId: booking._id,
            message: "Your project request has been sent."
        });
    } catch (err) {
        console.error("POST /api/contact error:", err);
        return res.status(500).json({ ok: false, message: "Server error while submitting booking." });
    }
});

app.post("/api/support", async (req, res) => {
    try {
        const name = (req.body.name || "").trim();
        const email = (req.body.email || "").trim();
        const message = (req.body.message || "").trim();

        if (!name || !email || !message) {
            return res.status(400).json({ ok: false, message: "Please complete all support fields." });
        }
        if (!isValidEmail(email)) {
            return res.status(400).json({ ok: false, message: "Please enter a valid email address." });
        }

        const ticket = await SupportTicket.create({ name, email, message });

        const fromAddress = (process.env.RESEND_FROM_EMAIL || "").trim();
        const supportTo = (process.env.SUPPORT_TO_EMAIL || process.env.CONTACT_TO_EMAIL || "").trim();

        if (resendApiKey && fromAddress && supportTo) {
            const { error } = await resend.emails.send({
                from: fromAddress,
                to: [supportTo],
                replyTo: email,
                subject: `Support Ticket from ${name}`,
                html: `
                    <div style="font-family: Inter, Arial, sans-serif; line-height: 1.6; color: #111;">
                        <h2>New Brandace Support Message</h2>
                        <p><strong>Name:</strong> ${escapeHtml(name)}</p>
                        <p><strong>Email:</strong> ${escapeHtml(email)}</p>
                        <p><strong>Message:</strong></p>
                        <div style="padding: 12px; background: #f5f5f5; border-radius: 8px; white-space: pre-line;">${escapeHtml(message)}</div>
                    </div>
                `
            });
            if (error) console.error("Resend support warning:", error);
        }

        return res.status(201).json({
            ok: true,
            ticketId: ticket._id,
            message: "Your support message has been sent."
        });
    } catch (err) {
        console.error("POST /api/support error:", err);
        return res.status(500).json({ ok: false, message: "Server error while sending support message." });
    }
});

app.get("/api/clients", async (req, res) => {
    try {
        const items = await ClientItem.find().sort({ createdAt: -1 });
        res.json({ ok: true, items });
    } catch (err) {
        console.error("GET /api/clients error:", err);
        res.status(500).json({ ok: false, message: "Failed to load clients." });
    }
});

// Admin: upload client logo to Cloudinary
app.post("/api/admin/clients", verifyAdmin, upload.single("logo"), async (req, res) => {
    try {
        const name = (req.body.name || "").trim();
        const websiteUrl = (req.body.websiteUrl || "").trim();

        if (!name || !req.file) {
            return res.status(400).json({
                ok: false,
                message: "Client name and logo image are required."
            });
        }

        const cloudRes = await uploadBufferToCloudinary(req.file.buffer, "clients");
        const item = await ClientItem.create({
            name,
            websiteUrl,
            logoUrl: cloudRes.secure_url,
            cloudinaryId: cloudRes.public_id
        });

        res.status(201).json({ ok: true, item, message: "Client logo added." });
    } catch (err) {
        console.error("POST /api/admin/clients error:", err);
        res.status(500).json({ ok: false, message: "Failed to upload client logo." });
    }
});

// Admin: delete client logo & Cloudinary asset
app.delete("/api/admin/clients/:id", verifyAdmin, async (req, res) => {
    try {
        const item = await ClientItem.findByIdAndDelete(req.params.id);
        if (!item) return res.status(404).json({ ok: false, message: "Client not found." });

        if (item.cloudinaryId) {
            await cloudinary.uploader.destroy(item.cloudinaryId).catch(() => {});
        }

        res.json({ ok: true, message: "Client deleted." });
    } catch (err) {
        console.error("DELETE /api/admin/clients/:id error:", err);
        res.status(500).json({ ok: false, message: "Failed to delete client." });
    }
});

app.get("/api/portfolio", async (req, res) => {
    try {
        const items = await PortfolioItem.find().sort({ createdAt: -1 });
        res.json({ ok: true, items });
    } catch (err) {
        console.error("GET /api/portfolio error:", err);
        res.status(500).json({ ok: false, message: "Failed to load portfolio items." });
    }
});

// Public: only show approved reviews (plus legacy docs that lack a status field)
app.get("/api/reviews", async (req, res) => {
    try {
        const items = await ReviewItem.find({
            $or: [{ status: "Approved" }, { status: { $exists: false } }]
        }).sort({ createdAt: -1 });
        res.json({ ok: true, items });
    } catch (err) {
        console.error("GET /api/reviews error:", err);
        res.status(500).json({ ok: false, message: "Failed to load reviews." });
    }
});

app.get("/api/faqs", async (req, res) => {
    try {
        const items = await FaqItem.find().sort({ order: 1, createdAt: 1 });
        res.json({ ok: true, items });
    } catch (err) {
        console.error("GET /api/faqs error:", err);
        res.status(500).json({ ok: false, message: "Failed to load FAQs." });
    }
});

// ==========================================
// PROTECTED ADMIN ENDPOINTS
// ==========================================

app.get("/api/admin/bookings", verifyAdmin, async (req, res) => {
    try {
        const bookings = await Booking.find().sort({ createdAt: -1 });
        res.json({ ok: true, bookings });
    } catch (err) {
        console.error("GET /api/admin/bookings error:", err);
        res.status(500).json({ ok: false, message: "Failed to load bookings." });
    }
});

app.patch("/api/admin/bookings/:id", verifyAdmin, async (req, res) => {
    try {
        const { status } = req.body;
        const updated = await Booking.findByIdAndUpdate(
            req.params.id,
            { status },
            { returnDocument: "after", runValidators: true }
        );
        if (!updated) return res.status(404).json({ ok: false, message: "Booking not found." });
        res.json({ ok: true, booking: updated });
    } catch (err) {
        console.error("PATCH /api/admin/bookings/:id error:", err);
        res.status(500).json({ ok: false, message: "Failed to update booking status." });
    }
});

app.delete("/api/admin/bookings/:id", verifyAdmin, async (req, res) => {
    try {
        await Booking.findByIdAndDelete(req.params.id);
        res.json({ ok: true, message: "Booking deleted." });
    } catch (err) {
        console.error("DELETE /api/admin/bookings/:id error:", err);
        res.status(500).json({ ok: false, message: "Failed to delete booking." });
    }
});

app.get("/api/admin/support", verifyAdmin, async (req, res) => {
    try {
        const tickets = await SupportTicket.find().sort({ createdAt: -1 });
        res.json({ ok: true, tickets });
    } catch (err) {
        console.error("GET /api/admin/support error:", err);
        res.status(500).json({ ok: false, message: "Failed to load support tickets." });
    }
});

app.patch("/api/admin/support/:id", verifyAdmin, async (req, res) => {
    try {
        const updated = await SupportTicket.findByIdAndUpdate(
            req.params.id,
            { resolved: Boolean(req.body.resolved) },
            { new: true }
        );
        if (!updated) return res.status(404).json({ ok: false, message: "Ticket not found." });
        res.json({ ok: true, ticket: updated });
    } catch (err) {
        console.error("PATCH /api/admin/support/:id error:", err);
        res.status(500).json({ ok: false, message: "Failed to update support ticket." });
    }
});

app.delete("/api/admin/support/:id", verifyAdmin, async (req, res) => {
    try {
        await SupportTicket.findByIdAndDelete(req.params.id);
        res.json({ ok: true, message: "Support ticket deleted." });
    } catch (err) {
        console.error("DELETE /api/admin/support/:id error:", err);
        res.status(500).json({ ok: false, message: "Failed to delete support ticket." });
    }
});

app.post("/api/admin/portfolio", verifyAdmin, upload.single("image"), async (req, res) => {
    try {
        const title = (req.body.title || "").trim();
        const tagline = (req.body.tagline || "").trim();
        const category = (req.body.category || "General").trim();
        const projectUrl = (req.body.projectUrl || "").trim();

        if (!title || !tagline || !req.file) {
            return res.status(400).json({ ok: false, message: "Title, tagline, and image are required." });
        }

        const cloudRes = await uploadBufferToCloudinary(req.file.buffer, "portfolio");
        const item = await PortfolioItem.create({
            title,
            tagline,
            category,
            projectUrl,
            imageUrl: cloudRes.secure_url,
            cloudinaryId: cloudRes.public_id
        });

        res.status(201).json({ ok: true, item, message: "Portfolio project uploaded." });
    } catch (err) {
        console.error("Portfolio upload error:", err);
        res.status(500).json({ ok: false, message: "Failed to upload portfolio item." });
    }
});

app.delete("/api/admin/portfolio/:id", verifyAdmin, async (req, res) => {
    try {
        const item = await PortfolioItem.findById(req.params.id);
        if (!item) return res.status(404).json({ ok: false, message: "Project not found." });

        if (item.cloudinaryId) {
            await cloudinary.uploader.destroy(item.cloudinaryId).catch(() => {});
        }
        await item.deleteOne();
        res.json({ ok: true, message: "Portfolio project deleted." });
    } catch (err) {
        console.error("DELETE /api/admin/portfolio/:id error:", err);
        res.status(500).json({ ok: false, message: "Failed to delete portfolio project." });
    }
});

app.get("/api/admin/reviews", verifyAdmin, async (req, res) => {
    try {
        const items = await ReviewItem.find().sort({ createdAt: -1 });
        res.json({ ok: true, items });
    } catch (err) {
        console.error("GET /api/admin/reviews error:", err);
        res.status(500).json({ ok: false, message: "Failed to load admin reviews." });
    }
});

app.post("/api/admin/reviews", verifyAdmin, upload.single("avatar"), async (req, res) => {
    try {
        const authorName = (req.body.authorName || "").trim();
        const authorRole = (req.body.authorRole || "").trim();
        const quote = (req.body.quote || "").trim();

        if (!authorName || !authorRole || !quote || !req.file) {
            return res.status(400).json({ ok: false, message: "Name, role, quote, and avatar image are required." });
        }

        const cloudRes = await uploadBufferToCloudinary(req.file.buffer, "reviews");
        const item = await ReviewItem.create({
            authorName,
            authorRole,
            quote,
            avatarUrl: cloudRes.secure_url,
            cloudinaryId: cloudRes.public_id
        });

        res.status(201).json({ ok: true, item, message: "Client review published." });
    } catch (err) {
        console.error("Review upload error:", err);
        res.status(500).json({ ok: false, message: "Failed to publish review." });
    }
});

// Public: submit a review with avatar upload (goes to Pending in Admin Dashboard)
app.post("/api/reviews", upload.single("avatar"), async (req, res) => {
    try {
        const authorName = (req.body.authorName || "").trim();
        const authorRole = (req.body.authorRole || "").trim();
        const quote = (req.body.quote || "").trim();

        if (!authorName || !authorRole || !quote || !req.file) {
            return res.status(400).json({
                ok: false,
                message: "Please provide your name, role/company, review quote, and a photo."
            });
        }

        const cloudRes = await uploadBufferToCloudinary(req.file.buffer, "reviews");
        console.log("Cloudinary uploaded:", cloudRes.secure_url);
        const item = await ReviewItem.create({
            authorName,
            authorRole,
            quote,
            avatarUrl: cloudRes.secure_url,
            cloudinaryId: cloudRes.public_id,
            status: "Pending"
        });

        console.log("Saved review to MongoDB:", item._id, item.status);

        return res.status(201).json({
            ok: true,
            item,
            message: "Thank you! Your review has been submitted."
        });
    } catch (err) {
        console.error("POST /api/reviews error:", err);
        return res.status(500).json({
            ok: false,
            message: err.message || "Could not submit your review right now."
        });
    }
});

app.delete("/api/admin/reviews/:id", verifyAdmin, async (req, res) => {
    try {
        const item = await ReviewItem.findById(req.params.id);
        if (!item) return res.status(404).json({ ok: false, message: "Review not found." });

        if (item.cloudinaryId) {
            await cloudinary.uploader.destroy(item.cloudinaryId).catch(() => {});
        }
        await item.deleteOne();
        res.json({ ok: true, message: "Review deleted." });
    } catch (err) {
        console.error("DELETE /api/admin/reviews/:id error:", err);
        res.status(500).json({ ok: false, message: "Failed to delete review." });
    }
});

app.patch("/api/admin/reviews/:id", verifyAdmin, async (req, res) => {
    try {
        const { status } = req.body;
        if (!["Pending", "Approved"].includes(status)) {
            return res.status(400).json({ ok: false, message: "Invalid review status." });
        }
        const updated = await ReviewItem.findByIdAndUpdate(
            req.params.id,
            { status },
            { returnDocument: "after", runValidators: true }
        );
        if (!updated) return res.status(404).json({ ok: false, message: "Review not found." });
        res.json({ ok: true, item: updated, message: `Review marked as ${status}.` });
    } catch (err) {
        console.error("PATCH /api/admin/reviews/:id error:", err);
        res.status(500).json({ ok: false, message: "Failed to update review status." });
    }
});

app.post("/api/admin/faqs", verifyAdmin, async (req, res) => {
    try {
        const question = (req.body.question || "").trim();
        const answer = (req.body.answer || "").trim();
        const order = Number(req.body.order) || 0;

        if (!question || !answer) {
            return res.status(400).json({ ok: false, message: "Question and answer are required." });
        }

        const item = await FaqItem.create({ question, answer, order });
        res.status(201).json({ ok: true, item, message: "FAQ added." });
    } catch (err) {
        console.error("FAQ create error:", err);
        res.status(500).json({ ok: false, message: "Failed to add FAQ." });
    }
});

app.delete("/api/admin/faqs/:id", verifyAdmin, async (req, res) => {
    try {
        await FaqItem.findByIdAndDelete(req.params.id);
        res.json({ ok: true, message: "FAQ deleted." });
    } catch (err) {
        console.error("DELETE /api/admin/faqs/:id error:", err);
        res.status(500).json({ ok: false, message: "Failed to delete FAQ." });
    }
});

// Public: list saved portfolio categories
app.get("/api/categories", async (req, res) => {
    try {
        const categories = await Category.find().sort({ name: 1 });
        res.json({ ok: true, categories });
    } catch (err) {
        console.error("GET /api/categories error:", err);
        res.status(500).json({ ok: false, message: "Failed to load categories." });
    }
});

// Admin: create a new portfolio category
app.post("/api/admin/categories", verifyAdmin, async (req, res) => {
    try {
        const name = (req.body.name || "").trim();
        if (!name) {
            return res.status(400).json({ ok: false, message: "Category name is required." });
        }

        const existing = await Category.findOne({
            name: { $regex: new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i") }
        });
        if (existing) {
            return res.status(409).json({ ok: false, message: "That category already exists." });
        }

        const category = await Category.create({ name });
        res.status(201).json({ ok: true, category, message: "Category created." });
    } catch (err) {
        if (err.code === 11000) {
            return res.status(409).json({ ok: false, message: "That category already exists." });
        }
        console.error("POST /api/admin/categories error:", err);
        res.status(500).json({ ok: false, message: "Failed to create category." });
    }
});

// Admin: delete a category
app.delete("/api/admin/categories/:id", verifyAdmin, async (req, res) => {
    try {
        await Category.findByIdAndDelete(req.params.id);
        res.json({ ok: true, message: "Category deleted." });
    } catch (err) {
        console.error("DELETE /api/admin/categories/:id error:", err);
        res.status(500).json({ ok: false, message: "Failed to delete category." });
    }
});

app.listen(PORT, () => {
    console.log(`Brandace server running on http://localhost:${PORT}`);
});