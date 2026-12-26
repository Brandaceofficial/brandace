import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js";
import {
    getAuth,
    signInWithEmailAndPassword,
    onAuthStateChanged,
    signOut
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";

// Paste your Firebase project's Web SDK config here:
const firebaseConfig = {
  apiKey: "AIzaSyCSMR5rOqS3Xtnz3LlJdrugHJb7TFn6xf8",
  authDomain: "brandace-eedaf.firebaseapp.com",
  projectId: "brandace-eedaf",
  storageBucket: "brandace-eedaf.firebasestorage.app",
  messagingSenderId: "868154118480",
  appId: "1:868154118480:web:c9ec080dcde8de8ca9dc55",
  measurementId: "G-Q09XKM264M"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);

const API_BASE_URL =
    window.location.hostname === "127.0.0.1" || window.location.hostname === "localhost"
        ? "http://localhost:5000"
        : "";

let allBookings = [];

function showToast(message, type = "success") {
    const container = document.getElementById("toastContainer");
    const item = document.createElement("div");
    item.className = `toast-item ${type === "error" ? "toast-error" : ""}`;
    item.textContent = message;
    container.appendChild(item);
    setTimeout(() => item.remove(), 4000);
}

function showConfirmModal({
    title = "Confirm Action",
    message = "Are you sure you want to continue?",
    confirmText = "Delete",
    cancelText = "Cancel"
} = {}) {
    return new Promise((resolve) => {
        const overlay = document.getElementById("adminConfirmModal");
        const titleEl = document.getElementById("confirmModalTitle");
        const msgEl = document.getElementById("confirmModalMessage");
        const cancelBtn = document.getElementById("confirmModalCancelBtn");
        const okBtn = document.getElementById("confirmModalOkBtn");

        if (!overlay || !cancelBtn || !okBtn) {
            resolve(window.confirm(message));
            return;
        }

        titleEl.textContent = title;
        msgEl.textContent = message;
        okBtn.textContent = confirmText;
        cancelBtn.textContent = cancelText;

        const cleanup = (result) => {
            overlay.classList.remove("is-active");
            overlay.setAttribute("aria-hidden", "true");
            cancelBtn.removeEventListener("click", onCancel);
            okBtn.removeEventListener("click", onConfirm);
            overlay.removeEventListener("click", onBackdrop);
            document.removeEventListener("keydown", onKeyDown);
            resolve(result);
        };

        const onCancel = () => cleanup(false);
        const onConfirm = () => cleanup(true);
        const onBackdrop = (e) => {
            if (e.target === overlay) cleanup(false);
        };
        const onKeyDown = (e) => {
            if (e.key === "Escape") cleanup(false);
        };

        cancelBtn.addEventListener("click", onCancel);
        okBtn.addEventListener("click", onConfirm);
        overlay.addEventListener("click", onBackdrop);
        document.addEventListener("keydown", onKeyDown);

        overlay.classList.add("is-active");
        overlay.setAttribute("aria-hidden", "false");
        okBtn.focus();
    });
}

function setBtnLoading(btn, isLoading, text = "Saving...") {
    if (!btn) return;
    if (!btn.dataset.defaultHtml) btn.dataset.defaultHtml = btn.innerHTML;
    btn.disabled = isLoading;
    btn.innerHTML = isLoading
        ? `<span class="btn-spinner"></span><span>${text}</span>`
        : btn.dataset.defaultHtml;
}

async function authFetch(endpoint, options = {}) {
    const user = auth.currentUser;
    if (!user) throw new Error("Not authenticated");
    const token = await user.getIdToken();

    const headers = {
        Authorization: `Bearer ${token}`,
        ...(options.headers || {})
    };

    const res = await fetch(`${API_BASE_URL}${endpoint}`, {
        ...options,
        headers
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.ok === false) {
        throw new Error(data.message || "Request failed");
    }
    return data;
}

function escapeHtml(str = "") {
    return String(str)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}

// --- AUTH STATE & LOGIN ---
const loginView = document.getElementById("loginView");
const dashboardView = document.getElementById("dashboardView");
const adminLoginForm = document.getElementById("adminLoginForm");

adminLoginForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const email = document.getElementById("adminEmail").value.trim();
    const password = document.getElementById("adminPassword").value;
    const btn = document.getElementById("loginSubmitBtn");

    setBtnLoading(btn, true, "Signing In...");
    try {
        await signInWithEmailAndPassword(auth, email, password);
        showToast("Signed in to Brandace Admin");
    } catch (err) {
        showToast(err.message || "Invalid login credentials.", "error");
    } finally {
        setBtnLoading(btn, false);
    }
});

document.getElementById("logoutBtn").addEventListener("click", async () => {
    await signOut(auth);
    showToast("Signed out");
});

onAuthStateChanged(auth, async (user) => {
    if (user) {
        loginView.classList.add("is-hidden");
        dashboardView.classList.remove("is-hidden");
        document.getElementById("loggedAdminEmail").textContent = user.email;
        await loadAllDashboardData();
    } else {
        dashboardView.classList.add("is-hidden");
        loginView.classList.remove("is-hidden");
    }
});

// --- TAB NAVIGATION & MOBILE SIDEBAR ---
const panelMeta = {
    bookingsPanel: ["Bookings & Project Leads", "Track incoming inquiries, update project status, and review client details."],
    supportPanel: ["Support Tickets", "Review and resolve client support inquiries submitted from the footer."],
    clientsPanel: ["Clients Management", "Upload and manage partner logos in the continuous homepage marquee."],
    portfolioPanel: ["Portfolio Management", "Upload new case studies and project visuals to Cloudinary."],
    reviewsPanel: ["Client Testimonials", "Publish client reviews with avatars to the homepage marquee."],
    faqsPanel: ["Frequently Asked Questions", "Manage questions and answers shown in the homepage FAQ accordion."]
    };

document.querySelectorAll(".nav-tab").forEach((tab) => {
    tab.addEventListener("click", () => {
        const panelId = tab.dataset.panel;
        document.querySelectorAll(".nav-tab").forEach((t) => t.classList.remove("is-active"));
        document.querySelectorAll(".content-panel").forEach((p) => p.classList.remove("is-active"));

        tab.classList.add("is-active");
        document.getElementById(panelId).classList.add("is-active");

        const [title, sub] = panelMeta[panelId] || ["Dashboard", ""];
        document.getElementById("panelTitle").textContent = title;
        document.getElementById("panelSubtitle").textContent = sub;

        document.getElementById("adminSidebar").classList.remove("is-open");
    });
});

document.getElementById("openSidebarBtn").addEventListener("click", () => {
    document.getElementById("adminSidebar").classList.add("is-open");
});
document.getElementById("closeSidebarBtn").addEventListener("click", () => {
    document.getElementById("adminSidebar").classList.remove("is-open");
});

document.getElementById("refreshAllBtn").addEventListener("click", () => {
    loadAllDashboardData();
    showToast("Dashboard refreshed");
});

// --- DATA LOADERS ---
async function loadAllDashboardData() {
    try {

        const [bookingsRes, supportRes, portfolioRes, reviewsRes, faqsRes, categoriesRes, clientsRes] =
    await Promise.all([
        authFetch("/api/admin/bookings"),
        authFetch("/api/admin/support"),
        fetch(`${API_BASE_URL}/api/portfolio`).then((r) => r.json()),
        authFetch("/api/admin/reviews"),
        fetch(`${API_BASE_URL}/api/faqs`).then((r) => r.json()),
        fetch(`${API_BASE_URL}/api/categories`).then((r) => r.json()).catch(() => ({ categories: [] })),
        fetch(`${API_BASE_URL}/api/clients`).then((r) => r.json()).catch(() => ({ items: [] }))
    ]);

        allBookings = bookingsRes.bookings || [];
        const tickets = supportRes.tickets || [];
        const portfolio = portfolioRes.items || [];
        const reviews = reviewsRes.items || [];
        const faqs = faqsRes.items || [];
        const customCategories = categoriesRes.categories || [];
        syncCategorySelect(customCategories);
        renderCategoriesAdmin(customCategories);
        
        renderClientsAdmin(clientsRes.items || []);

        const newCount = allBookings.filter((b) => b.status === "New").length;
        const openSupport = tickets.filter((t) => !t.resolved).length;

        document.getElementById("statTotalBookings").textContent = allBookings.length;
        document.getElementById("statNewBookings").textContent = newCount;
        document.getElementById("newBookingsBadge").textContent = newCount;
        document.getElementById("openSupportBadge").textContent = openSupport;
        document.getElementById("statPortfolioCount").textContent = portfolio.length;
        document.getElementById("statContentCount").textContent = `${reviews.length} / ${faqs.length}`;

        renderBookingsTable();
        renderSupportTickets(tickets);
        renderPortfolioAdmin(portfolio);
        renderReviewsAdmin(reviews);
        renderFaqsAdmin(faqs);
    } catch (err) {
        console.error(err);
        showToast(err.message || "Error loading dashboard data", "error");
    }
}

// --- 1. RENDER & MANAGE BOOKINGS ---
const bookingSearchInput = document.getElementById("bookingSearchInput");
const clearBookingSearchBtn = document.getElementById("clearBookingSearchBtn");

document.getElementById("bookingStatusFilter").addEventListener("change", renderBookingsTable);

if (bookingSearchInput) {
    bookingSearchInput.addEventListener("input", renderBookingsTable);
}

if (clearBookingSearchBtn && bookingSearchInput) {
    clearBookingSearchBtn.addEventListener("click", () => {
        bookingSearchInput.value = "";
        renderBookingsTable();
        bookingSearchInput.focus();
    });
}

function renderBookingsTable() {
    const tbody = document.getElementById("bookingsTableBody");
    const filter = document.getElementById("bookingStatusFilter").value;
    const query = bookingSearchInput ? bookingSearchInput.value.toLowerCase().trim() : "";

    if (clearBookingSearchBtn) {
        clearBookingSearchBtn.style.display = query.length > 0 ? "block" : "none";
    }

    const filtered = allBookings.filter((b) => {
        const matchesStatus = filter === "ALL" || b.status === filter;

        const dateStr = b.createdAt
            ? new Date(b.createdAt).toLocaleDateString("en-GB", {
                  day: "2-digit",
                  month: "short",
                  year: "numeric"
              }).toLowerCase()
            : "";

        const matchesSearch =
            !query ||
            (b.name && b.name.toLowerCase().includes(query)) ||
            (b.email && b.email.toLowerCase().includes(query)) ||
            (b.serviceText && b.serviceText.toLowerCase().includes(query)) ||
            dateStr.includes(query);

        return matchesStatus && matchesSearch;
    });

    if (filtered.length === 0) {
        tbody.innerHTML = `<tr><td colspan="6" class="empty-cell">No bookings found matching your search or filter.</td></tr>`;
        return;
    }

    tbody.innerHTML = filtered
        .map((b) => {
            const dateStr = new Date(b.createdAt).toLocaleDateString("en-GB", {
                day: "2-digit",
                month: "short",
                year: "numeric"
            });
            return `
                <tr>
                    <td><strong>${escapeHtml(b.name)}</strong></td>
                    <td>
                        <div><a href="mailto:${escapeHtml(b.email)}">${escapeHtml(b.email)}</a></div>
                        <small style="color:#666;">${escapeHtml(b.phone)}</small>
                    </td>
                    <td><span class="tag-chip">${escapeHtml(b.serviceText)}</span></td>
                    <td>${dateStr}</td>
                    <td>
                        <select class="status-select" data-booking-id="${b._id}">
                            ${["New", "In Progress", "Completed", "Archived"]
                                .map((st) => `<option value="${st}" ${b.status === st ? "selected" : ""}>${st}</option>`)
                                .join("")}
                        </select>
                    </td>
                    <td>
                        <button class="btn-delete-icon" data-delete-booking="${b._id}" title="Delete booking">
                            <i class="fa-solid fa-trash"></i>
                        </button>
                    </td>
                </tr>
            `;
        })
        .join("");

    tbody.querySelectorAll(".status-select").forEach((sel) => {
        sel.addEventListener("change", async () => {
            try {
                await authFetch(`/api/admin/bookings/${sel.dataset.bookingId}`, {
                    method: "PATCH",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ status: sel.value })
                });
                showToast("Booking status updated");
                await loadAllDashboardData();
            } catch (err) {
                showToast(err.message, "error");
            }
        });
    });

    tbody.querySelectorAll("[data-delete-booking]").forEach((btn) => {
        btn.addEventListener("click", async () => {
            const confirmed = await showConfirmModal({
                title: "Delete Record",
                message: "This entry will be permanently deleted from the database.",
                confirmText: "Delete"
            });
            if (!confirmed) return;
            try {
                await authFetch(`/api/admin/bookings/${btn.dataset.deleteBooking}`, { method: "DELETE" });
                showToast("Booking deleted");
                await loadAllDashboardData();
            } catch (err) {
                showToast(err.message, "error");
            }
        });
    });
}

// --- 2. RENDER & MANAGE SUPPORT TICKETS ---
function renderSupportTickets(tickets) {
    const container = document.getElementById("supportTicketsList");
    if (tickets.length === 0) {
        container.innerHTML = `<p class="empty-cell">No support tickets yet.</p>`;
        return;
    }

    container.innerHTML = tickets
        .map(
            (t) => `
            <div class="stack-item-card">
                <div>
                    <strong>${escapeHtml(t.name)}</strong>
                    <span style="color:#666; font-size:13px;"> • ${escapeHtml(t.email)}</span>
                    <span class="tag-chip" style="margin-left:8px;">${t.resolved ? "Resolved" : "Open"}</span>
                    <p style="margin-top:8px; font-size:14px; color:#333; white-space:pre-line;">${escapeHtml(t.message)}</p>
                </div>
                <div style="display:flex; gap:8px;">
                    <button class="btn-outline" data-toggle-ticket="${t._id}" data-resolved="${!t.resolved}">
                        ${t.resolved ? "Reopen" : "Mark Resolved"}
                    </button>
                    <button class="btn-delete-icon" data-delete-ticket="${t._id}">
                        <i class="fa-solid fa-trash"></i>
                    </button>
                </div>
            </div>
        `
        )
        .join("");

    container.querySelectorAll("[data-toggle-ticket]").forEach((btn) => {
        btn.addEventListener("click", async () => {
            try {
                await authFetch(`/api/admin/support/${btn.dataset.toggleTicket}`, {
                    method: "PATCH",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ resolved: btn.dataset.resolved === "true" })
                });
                showToast("Ticket updated");
                await loadAllDashboardData();
            } catch (err) {
                showToast(err.message, "error");
            }
        });
    });

    container.querySelectorAll("[data-delete-ticket]").forEach((btn) => {
        btn.addEventListener("click", async () => {
            const confirmed = await showConfirmModal({
                title: "Delete Record",
                message: "This entry will be permanently deleted from the database.",
                confirmText: "Delete"
            });
            if (!confirmed) return;
            try {
                await authFetch(`/api/admin/support/${btn.dataset.deleteTicket}`, { method: "DELETE" });
                showToast("Ticket deleted");
                await loadAllDashboardData();
            } catch (err) {
                showToast(err.message, "error");
            }
        });
    });
}

const uploadClientForm = document.getElementById("uploadClientForm");
uploadClientForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = uploadClientForm.querySelector('button[type="submit"]');
    const logoFile = document.getElementById("clientLogo")?.files?.[0];
    const name = (document.getElementById("clientName")?.value || "").trim();
    const websiteUrl = (document.getElementById("clientWebsite")?.value || "").trim();

    if (!name || !logoFile) {
        showToast("Please provide a client name and logo image.", "error");
        return;
    }

    const fd = new FormData();
    fd.append("name", name);
    fd.append("websiteUrl", websiteUrl);
    fd.append("logo", logoFile);

    setBtnLoading(btn, true, "Uploading...");
    try {
        await authFetch("/api/admin/clients", { method: "POST", body: fd });
        showToast("Client logo published!");
        uploadClientForm.reset();
        await loadAllDashboardData();
    } catch (err) {
        showToast(err.message, "error");
    } finally {
        setBtnLoading(btn, false);
    }
});

const clientLogoInput = document.getElementById("clientLogo");
const clientLogoPreviewWrap = document.getElementById("clientLogoPreviewWrap");
const clientLogoPreviewImg = document.getElementById("clientLogoPreviewImg");
const clientLogoFileName = document.getElementById("clientLogoFileName");
const clearClientLogoBtn = document.getElementById("clearClientLogoBtn");

let clientLogoObjectUrl = "";

function clearClientLogoPreview() {
    if (clientLogoObjectUrl) {
        URL.revokeObjectURL(clientLogoObjectUrl);
        clientLogoObjectUrl = "";
    }
    if (clientLogoInput) clientLogoInput.value = "";
    if (clientLogoPreviewImg) clientLogoPreviewImg.src = "";
    if (clientLogoFileName) clientLogoFileName.textContent = "No file selected";
    if (clientLogoPreviewWrap) clientLogoPreviewWrap.classList.add("is-hidden");
}

clientLogoInput?.addEventListener("change", () => {
    const file = clientLogoInput.files?.[0];
    if (!file) {
        clearClientLogoPreview();
        return;
    }

    if (clientLogoObjectUrl) {
        URL.revokeObjectURL(clientLogoObjectUrl);
    }

    clientLogoObjectUrl = URL.createObjectURL(file);
    if (clientLogoPreviewImg) clientLogoPreviewImg.src = clientLogoObjectUrl;
    if (clientLogoFileName) clientLogoFileName.textContent = file.name;
    if (clientLogoPreviewWrap) clientLogoPreviewWrap.classList.remove("is-hidden");
});

function attachImagePreview({
    inputId,
    wrapId,
    imgId,
    fileNameId,
    clearBtnId,
    formId
}) {
    const input = document.getElementById(inputId);
    const wrap = document.getElementById(wrapId);
    const img = document.getElementById(imgId);
    const fileNameEl = document.getElementById(fileNameId);
    const clearBtn = document.getElementById(clearBtnId);
    const form = document.getElementById(formId);

    let objectUrl = "";

    function clearPreview() {
        if (objectUrl) {
            URL.revokeObjectURL(objectUrl);
            objectUrl = "";
        }
        if (input) input.value = "";
        if (img) img.src = "";
        if (fileNameEl) fileNameEl.textContent = "No file selected";
        if (wrap) wrap.classList.add("is-hidden");
    }

    input?.addEventListener("change", () => {
        const file = input.files?.[0];
        if (!file) {
            clearPreview();
            return;
        }

        if (objectUrl) {
            URL.revokeObjectURL(objectUrl);
        }

        objectUrl = URL.createObjectURL(file);
        if (img) img.src = objectUrl;
        if (fileNameEl) fileNameEl.textContent = file.name;
        if (wrap) wrap.classList.remove("is-hidden");
    });

    clearBtn?.addEventListener("click", clearPreview);
    form?.addEventListener("reset", clearPreview);

    return clearPreview;
}

const clearPortfolioPreview = attachImagePreview({
    inputId: "projImage",
    wrapId: "projImagePreviewWrap",
    imgId: "projImagePreviewImg",
    fileNameId: "projImageFileName",
    clearBtnId: "clearProjImageBtn",
    formId: "portfolioUploadForm"
});

const clearReviewPreview = attachImagePreview({
    inputId: "revAvatar",
    wrapId: "revAvatarPreviewWrap",
    imgId: "revAvatarPreviewImg",
    fileNameId: "revAvatarFileName",
    clearBtnId: "clearRevAvatarBtn",
    formId: "reviewUploadForm"
});

clearClientLogoBtn?.addEventListener("click", clearClientLogoPreview);
uploadClientForm?.addEventListener("reset", clearClientLogoPreview);

// --- 3. PORTFOLIO UPLOAD & RENDER ---
document.getElementById("portfolioUploadForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const form = e.target;
    const btn = form.querySelector('button[type="submit"]');

    const fd = new FormData();
    fd.append("title", document.getElementById("projTitle").value.trim());
    fd.append("tagline", document.getElementById("projTagline").value.trim());
    fd.append("category", document.getElementById("projCategory").value);
    fd.append("projectUrl", document.getElementById("projUrl").value.trim());
    fd.append("image", document.getElementById("projImage").files[0]);

    setBtnLoading(btn, true, "Uploading...");
    try {
        await authFetch("/api/admin/portfolio", { method: "POST", body: fd });
        showToast("Portfolio item published!");
        form.reset();
        await loadAllDashboardData();
    } catch (err) {
        showToast(err.message, "error");
    } finally {
        setBtnLoading(btn, false);
    }
});

async function renderClientsAdmin(items = []) {
    const list = document.getElementById("adminClientsList");
    if (!list) return;

    if (!items.length) {
        list.innerHTML = `<p class="empty-cell">No client logos uploaded yet.</p>`;
        return;
    }

    list.innerHTML = items
        .map((c) => `
            <div class="stack-item-card">
                <div class="stack-item-left">
                    <img src="${escapeHtml(c.logoUrl)}" alt="${escapeHtml(c.name)}" class="stack-avatar">
                    <div>
                        <strong>${escapeHtml(c.name)}</strong>
                        ${c.websiteUrl ? `<div style="font-size:12px; color:#666;">${escapeHtml(c.websiteUrl)}</div>` : ""}
                    </div>
                </div>
                <button type="button" class="btn-delete-icon" data-delete-client="${c._id}" aria-label="Delete ${escapeHtml(c.name)}">
                    <i class="fa-solid fa-trash"></i>
                </button>
            </div>
        `)
        .join("");

    list.querySelectorAll("[data-delete-client]").forEach((btn) => {
        btn.addEventListener("click", async () => {
            const confirmed = await showConfirmModal({
                title: "Delete Client Logo",
                message: "Remove this client logo from the landing page and Cloudinary?",
                confirmText: "Delete Client"
            });
            if (!confirmed) return;

            try {
                await authFetch(`/api/admin/clients/${btn.dataset.deleteClient}`, { method: "DELETE" });
                showToast("Client logo deleted");
                await loadAllDashboardData();
            } catch (err) {
                showToast(err.message, "error");
            }
        });
    });
}

function renderPortfolioAdmin(items) {
    const grid = document.getElementById("adminPortfolioGrid");
    if (items.length === 0) {
        grid.innerHTML = `<p class="empty-cell">No dynamic projects uploaded yet.</p>`;
        return;
    }

    grid.innerHTML = items
        .map(
            (item) => `
            <div class="cms-portfolio-card">
                <img src="${escapeHtml(item.imageUrl)}" alt="${escapeHtml(item.title)}">
                <div class="cms-portfolio-body">
                    <h4>${escapeHtml(item.title)}</h4>
                    <p>${escapeHtml(item.tagline)}</p>
                    <div class="cms-card-actions">
                        <span class="tag-chip">${escapeHtml(item.category)}</span>
                        <button class="btn-delete-icon" data-delete-portfolio="${item._id}">
                            <i class="fa-solid fa-trash"></i>
                        </button>
                    </div>
                </div>
            </div>
        `
        )
        .join("");

    grid.querySelectorAll("[data-delete-portfolio]").forEach((btn) => {
        btn.addEventListener("click", async () => {
            const confirmed = await showConfirmModal({
    title: "Delete Portfolio Project",
    message: "This will permanently remove the project and its image from Cloudinary.",
    confirmText: "Delete Project"
});
if (!confirmed) return;
            try {
                await authFetch(`/api/admin/portfolio/${btn.dataset.deletePortfolio}`, { method: "DELETE" });
                showToast("Project deleted");
                await loadAllDashboardData();
            } catch (err) {
                showToast(err.message, "error");
            }
        });
    });
}

// --- 4. REVIEWS UPLOAD & RENDER ---
document.getElementById("reviewUploadForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const form = e.target;
    const btn = form.querySelector('button[type="submit"]');

    const fd = new FormData();
    fd.append("authorName", document.getElementById("revAuthorName").value.trim());
    fd.append("authorRole", document.getElementById("revAuthorRole").value.trim());
    fd.append("quote", document.getElementById("revQuote").value.trim());
    fd.append("avatar", document.getElementById("revAvatar").files[0]);

    setBtnLoading(btn, true, "Publishing...");
    try {
        await authFetch("/api/admin/reviews", { method: "POST", body: fd });
        showToast("Review published!");
        form.reset();
        await loadAllDashboardData();
    } catch (err) {
        showToast(err.message, "error");
    } finally {
        setBtnLoading(btn, false);
    }
});

function renderReviewsAdmin(items) {
    const list = document.getElementById("adminReviewsList");
    if (items.length === 0) {
        list.innerHTML = `<p class="empty-cell">No dynamic reviews published yet.</p>`;
        return;
    }

    list.innerHTML = items
        .map((r) => {
            const status = r.status || "Approved";
            const approveBtn =
                status === "Pending"
                    ? `<button type="button" class="btn-outline" data-approve-review="${r._id}">Approve</button>`
                    : "";

            return `
            <div class="stack-item-card">
                <div class="stack-item-left">
                    <img src="${escapeHtml(r.avatarUrl)}" alt="${escapeHtml(r.authorName)}" class="stack-avatar">
                    <div>
                        <strong>${escapeHtml(r.authorName)}</strong>
                        <span class="tag-chip" style="margin-left:6px;">${escapeHtml(status)}</span>
                        <div style="font-size:12px; color:#777; margin-top:2px;">${escapeHtml(r.authorRole)}</div>
                        <p style="margin-top:6px; font-size:13.5px; color:#333;">"${escapeHtml(r.quote)}"</p>
                    </div>
                </div>
                <div style="display:flex; gap:8px; align-items:center;">
                    ${approveBtn}
                    <button type="button" class="btn-delete-icon" data-delete-review="${r._id}">
                        <i class="fa-solid fa-trash"></i>
                    </button>
                </div>
            </div>
        `;
        })
        .join("");

    list.querySelectorAll("[data-approve-review]").forEach((btn) => {
        btn.addEventListener("click", async () => {
            try {
                await authFetch(`/api/admin/reviews/${btn.dataset.approveReview}`, {
                    method: "PATCH",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ status: "Approved" })
                });
                showToast("Review approved and live on site!");
                await loadAllDashboardData();
            } catch (err) {
                showToast(err.message, "error");
            }
        });
    });

    list.querySelectorAll("[data-delete-review]").forEach((btn) => {
        btn.addEventListener("click", async () => {
            const confirmed = await showConfirmModal({
                title: "Delete Client Review",
                message: "Are you sure you want to permanently remove this testimonial?",
                confirmText: "Delete Review"
            });
            if (!confirmed) return;
            try {
                await authFetch(`/api/admin/reviews/${btn.dataset.deleteReview}`, { method: "DELETE" });
                showToast("Review deleted");
                await loadAllDashboardData();
            } catch (err) {
                showToast(err.message, "error");
            }
        });
    });
}

// --- 5. FAQS CREATE & RENDER ---
document.getElementById("faqCreateForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const form = e.target;
    const btn = form.querySelector('button[type="submit"]');

    const payload = {
        question: document.getElementById("faqQuestion").value.trim(),
        answer: document.getElementById("faqAnswer").value.trim(),
        order: Number(document.getElementById("faqOrder").value) || 0
    };

    setBtnLoading(btn, true, "Saving...");
    try {
        await authFetch("/api/admin/faqs", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload)
        });
        showToast("FAQ added!");
        form.reset();
        await loadAllDashboardData();
    } catch (err) {
        showToast(err.message, "error");
    } finally {
        setBtnLoading(btn, false);
    }
});

function renderFaqsAdmin(items) {
    const list = document.getElementById("adminFaqsList");
    if (items.length === 0) {
        list.innerHTML = `<p class="empty-cell">No dynamic FAQs added yet.</p>`;
        return;
    }

    list.innerHTML = items
        .map(
            (f) => `
            <div class="stack-item-card">
                <div>
                    <strong>${escapeHtml(f.question)}</strong>
                    <p style="margin-top:6px; font-size:13.5px; color:#555;">${escapeHtml(f.answer)}</p>
                </div>
                <button class="btn-delete-icon" data-delete-faq="${f._id}">
                    <i class="fa-solid fa-trash"></i>
                </button>
            </div>
        `
        )
        .join("");

    list.querySelectorAll("[data-delete-faq]").forEach((btn) => {
        btn.addEventListener("click", async () => {
            const confirmed = await showConfirmModal({
                title: "Delete FAQ",
                message: "Remove this question and answer from the public FAQ section?",
                confirmText: "Delete FAQ"
            });
            if (!confirmed) return;
            try {
                await authFetch(`/api/admin/faqs/${btn.dataset.deleteFaq}`, { method: "DELETE" });
                showToast("FAQ deleted");
                await loadAllDashboardData();
            } catch (err) {
                showToast(err.message, "error");
            }
        });
    });
}

const DEFAULT_CATEGORIES = [
    "Brand Identity",
    "Graphic Design",
    "UI/UX",
    "Web Design",
    "Mobile App"
];

function syncCategorySelect(customCategories = [], selectedValue = "") {
    const select = document.getElementById("projCategory");
    if (!select) return;

    const currentChoice = selectedValue || select.value;
    const merged = Array.from(
        new Set([
            ...DEFAULT_CATEGORIES,
            ...customCategories.map((c) => c.name.trim()).filter(Boolean)
        ])
    );

    select.innerHTML = merged
        .map((cat) => `<option value="${escapeHtml(cat)}">${escapeHtml(cat)}</option>`)
        .join("");

    if (currentChoice && merged.includes(currentChoice)) {
        select.value = currentChoice;
    }
}

function renderCategoriesAdmin(customCategories = []) {
    const container = document.getElementById("adminCategoriesChips");
    if (!container) return;

    if (!customCategories.length) {
        container.innerHTML = `<span style="font-size:12px; color:#777;">Using default categories. Create one above to add more.</span>`;
        return;
    }

    container.innerHTML = customCategories
        .map(
            (cat) => `
            <span class="category-chip-item">
                <span>${escapeHtml(cat.name)}</span>
                <button type="button" class="category-chip-remove" data-delete-category="${cat._id}" title="Remove category" aria-label="Remove ${escapeHtml(cat.name)}">&times;</button>
            </span>
        `
        )
        .join("");

    container.querySelectorAll("[data-delete-category]").forEach((btn) => {
        btn.addEventListener("click", async () => {
            try {
                await authFetch(`/api/admin/categories/${btn.dataset.deleteCategory}`, {
                    method: "DELETE"
                });
                showToast("Category removed");
                await loadAllDashboardData();
            } catch (err) {
                showToast(err.message, "error");
            }
        });
    });
}

document.getElementById("categoryCreateForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const form = e.target;
    const input = document.getElementById("newCategoryName");
    const btn = form.querySelector('button[type="submit"]');
    const name = input.value.trim();

    if (!name) return;

    setBtnLoading(btn, true, "Creating...");
    try {
        await authFetch("/api/admin/categories", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ name })
        });
        showToast(`Category "${name}" created!`);
        form.reset();
        await loadAllDashboardData();
        const select = document.getElementById("projCategory");
        if (select) select.value = name;
    } catch (err) {
        showToast(err.message, "error");
    } finally {
        setBtnLoading(btn, false);
    }
});