document.addEventListener("DOMContentLoaded", async function () {
    const API_BASE_URL =
        window.location.port === "5000" ||
        window.location.hostname === "127.0.0.1" ||
        window.location.hostname === "localhost"
            ? window.location.port === "5000"
                ? ""
                : "http://localhost:5000"
            : "";

    const gridEl = document.getElementById("allProjectsGrid");
    const filterBarEl = document.getElementById("categoryFilterBar");
    const hamburgerBtn = document.getElementById("hamburgerBtn");
    const navMenu = document.getElementById("navMenu");

    const contactModal = document.getElementById("contactModal");
    const closeFormBtn = document.getElementById("modalCloseBtn");
    const contactForm = document.getElementById("contactForm");

    const detailModal = document.getElementById("projectDetailModal");
    const detailCloseBtn = document.getElementById("detailModalCloseBtn");
    const detailImage = document.getElementById("detailModalImage");
    const detailTitle = document.getElementById("detailModalTitle");
    const detailTags = document.getElementById("detailModalTags");
    const detailDesc = document.getElementById("detailModalDescription");
    const detailActions = document.getElementById("detailModalActions");
    const searchInput = document.getElementById("portfolioSearchInput");
    const searchClearBtn = document.getElementById("portfolioSearchClearBtn");
    const sortSelect = document.getElementById("portfolioSortSelect");

    let allItems = [];
    let activeCategory = "ALL";
    let searchQuery = "";
    let sortOrder = "newest";

    function escapeHtml(value = "") {
        return String(value)
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#39;");
    }

    // --- TOAST NOTIFICATIONS ---
    function showToast(message, type = "success", duration = 4200) {
        let container = document.getElementById("toastContainer");
        if (!container) {
            container = document.createElement("div");
            container.id = "toastContainer";
            container.className = "toast-container";
            container.setAttribute("aria-live", "polite");
            container.setAttribute("aria-atomic", "true");
            document.body.appendChild(container);
        }

        const toast = document.createElement("div");
        toast.className = `toast-item toast-${type}`;
        toast.setAttribute("role", "status");

        const iconClass = type === "success" ? "fa-solid fa-circle-check" : "fa-solid fa-circle-exclamation";

        toast.innerHTML = `
            <i class="${iconClass}" aria-hidden="true"></i>
            <span class="toast-message"></span>
            <button type="button" class="toast-close" aria-label="Dismiss notification">&times;</button>
        `;
        toast.querySelector(".toast-message").textContent = message;

        const dismiss = () => {
            toast.classList.remove("is-visible");
            setTimeout(() => toast.remove(), 250);
        };

        toast.querySelector(".toast-close").addEventListener("click", dismiss);
        container.appendChild(toast);

        requestAnimationFrame(() => toast.classList.add("is-visible"));
        if (duration > 0) setTimeout(dismiss, duration);
    }

    // --- LOADER HELPERS ---
    function renderGridLoader(label = "Loading projects...") {
        if (!gridEl) return;
        gridEl.innerHTML = `
            <div class="portfolio-loader-box" role="status" aria-live="polite">
                <span class="portfolio-loader-spinner" aria-hidden="true"></span>
                <span>${escapeHtml(label)}</span>
            </div>
        `;
    }

    function setButtonLoading(btn, isLoading, loadingText = "Sending...") {
        if (!btn) return;
        if (!btn.dataset.defaultHtml) {
            btn.dataset.defaultHtml = btn.innerHTML;
        }
        btn.disabled = isLoading;
        btn.innerHTML = isLoading
            ? `<span class="btn-loader-spinner" aria-hidden="true"></span><span>${escapeHtml(loadingText)}</span>`
            : btn.dataset.defaultHtml;
    }

    // --- MOBILE DRAWER ---
    if (hamburgerBtn && navMenu) {
        hamburgerBtn.addEventListener("click", () => {
            hamburgerBtn.classList.toggle("is-active");
            navMenu.classList.toggle("is-active");
            document.body.style.overflow = navMenu.classList.contains("is-active") ? "hidden" : "initial";
        });

        navMenu.querySelectorAll("a").forEach((link) => {
            link.addEventListener("click", () => {
                hamburgerBtn.classList.remove("is-active");
                navMenu.classList.remove("is-active");
                document.body.style.overflow = "initial";
            });
        });
    }

    // --- CONTACT MODAL ---
    function openContactModal() {
        contactModal?.classList.add("is-active");
        document.body.style.overflow = "hidden";
    }

    function closeContactModal() {
        contactModal?.classList.remove("is-active");
        if (!detailModal?.classList.contains("is-active")) {
            document.body.style.overflow = "initial";
        }
    }

    function wireContactTriggers() {
        document.querySelectorAll(".contact-trigger").forEach((el) => {
            if (el.dataset.bound) return;
            el.dataset.bound = "true";
            el.addEventListener("click", (e) => {
                e.preventDefault();
                openContactModal();
            });
        });
    }

    wireContactTriggers();
    closeFormBtn?.addEventListener("click", closeContactModal);

    contactModal?.addEventListener("click", (e) => {
        if (!contactModal.querySelector(".modal-window")?.contains(e.target)) {
            closeContactModal();
        }
    });

    contactForm?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const serviceSelect = document.getElementById("formService");
        const selectedOption = serviceSelect.options[serviceSelect.selectedIndex];
        const submitBtn = contactForm.querySelector('button[type="submit"]');

        const payload = {
            name: document.getElementById("formName").value.trim(),
            email: document.getElementById("formEmail").value.trim(),
            phone: document.getElementById("formPhone").value.trim(),
            service: serviceSelect.value,
            serviceText: selectedOption ? selectedOption.text.trim() : serviceSelect.value
        };

        setButtonLoading(submitBtn, true, "Sending Request...");
        try {
            const res = await fetch(`${API_BASE_URL}/api/contact`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload)
            });
            const data = await res.json().catch(() => ({}));

            if (!res.ok || data.ok === false) {
                showToast(data.message || "Could not send your request. Please try again.", "error");
                return;
            }

            showToast(
                data.message || `Thank you, ${payload.name}! Your request has been sent.`,
                "success"
            );
            contactForm.reset();
            closeContactModal();
        } catch (err) {
            console.error("Portfolio contact error:", err);
            showToast("Could not reach the server. Please check your connection.", "error");
        } finally {
            setButtonLoading(submitBtn, false);
        }
    });

    // --- PROJECT DETAIL MODAL ---
    function extractTags(item) {
        const rawTagline = String(item.tagline || "");
        const splitTags = rawTagline
            .split(/[,/&•|]+/)
            .map((t) => t.trim())
            .filter((t) => t.length > 0 && t.length <= 36);

        return splitTags.length > 1 ? Array.from(new Set(splitTags)) : [];
    }

    function openProjectModal(item) {
        if (!detailModal || !item) return;

        const safeTitle = item.title || "Untitled Project";
        const safeCategory = (item.category || "General").trim();
        const tags = extractTags(item);
        const descriptionText =
            (item.description && item.description.trim()) ||
            (item.tagline && item.tagline.trim()) ||
            "Crafted by Brandace with a focus on strong visual craft and measurable product impact.";

        detailImage.src = item.imageUrl || "";
        detailImage.alt = safeTitle;
        detailTitle.textContent = safeTitle;

        const tagPills = [
            `<span class="project-detail-tag is-category">${escapeHtml(safeCategory)}</span>`,
            ...tags.map((tag) => `<span class="project-detail-tag">${escapeHtml(tag)}</span>`)
        ];
        detailTags.innerHTML = tagPills.join("");
        detailDesc.textContent = descriptionText;

        const hasExternalUrl = Boolean(item.projectUrl && /^https?:\/\//i.test(item.projectUrl));
        const externalLinkHtml = hasExternalUrl
            ? `<a href="${escapeHtml(item.projectUrl)}" target="_blank" rel="noopener noreferrer" class="project-detail-btn-secondary">
                   <span>Visit Live Project</span>
                   <i class="fa-solid fa-arrow-up-right-from-square"></i>
               </a>`
            : "";

        detailActions.innerHTML = `
            <button type="button" class="project-detail-btn-primary" id="detailInquireBtn">
                <span>Inquire About Similar Work</span>
                <i class="fa-solid fa-arrow-right"></i>
            </button>
            ${externalLinkHtml}
        `;

        document.getElementById("detailInquireBtn")?.addEventListener("click", () => {
            closeProjectModal();
            openContactModal();
        });

        detailModal.classList.add("is-active");
        detailModal.setAttribute("aria-hidden", "false");
        document.body.style.overflow = "hidden";
    }

    function closeProjectModal() {
        if (!detailModal) return;
        detailModal.classList.remove("is-active");
        detailModal.setAttribute("aria-hidden", "true");
        if (!contactModal?.classList.contains("is-active")) {
            document.body.style.overflow = "initial";
        }
    }

    detailCloseBtn?.addEventListener("click", closeProjectModal);

    detailModal?.addEventListener("click", (event) => {
        if (!detailModal.querySelector(".project-detail-window")?.contains(event.target)) {
            closeProjectModal();
        }
    });

    document.addEventListener("keydown", (event) => {
        if (event.key === "Escape") {
            if (detailModal?.classList.contains("is-active")) {
                closeProjectModal();
            } else if (contactModal?.classList.contains("is-active")) {
                closeContactModal();
            }
        }
    });

    ////////////////////////////////////////////////////////////////////////////////////////
    ////////////////////////////////////////////////////////////////////////////////////////
    ///////////////////////////////////////////////////////////////////////////////////////

    // --- RENDER PROJECTS & CATEGORIES ---
  function extractTags(item) {
        const rawTagline = String((item && item.tagline) || "");
        const splitTags = rawTagline
            .split(/[,/&•|]+/)
            .map((t) => t.trim())
            .filter((t) => t.length > 0 && t.length <= 36);

        return splitTags.length > 1 ? Array.from(new Set(splitTags)) : [];
    }

    function matchesSearch(item, query) {
        const q = String(query || "").trim().toLowerCase();
        if (!q) return true;

        const title = String((item && item.title) || "").toLowerCase();
        const category = String((item && item.category) || "General").toLowerCase();
        const tagline = String((item && item.tagline) || "").toLowerCase();
        const description = String((item && item.description) || "").toLowerCase();
        const tags = extractTags(item).map((t) => t.toLowerCase());

        return (
            title.includes(q) ||
            category.includes(q) ||
            tagline.includes(q) ||
            description.includes(q) ||
            tags.some((tag) => tag.includes(q))
        );
    }

    function sortItems(items) {
        const copy = [...items];
        if (sortOrder === "oldest") {
            return copy.sort((a, b) => new Date(a.createdAt || 0) - new Date(b.createdAt || 0));
        }
        if (sortOrder === "az") {
            return copy.sort((a, b) =>
                String((a && a.title) || "").localeCompare(String((b && b.title) || ""), undefined, {
                    sensitivity: "base"
                })
            );
        }
        return copy.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
    }

    function renderProjects() {
        if (!gridEl) return;

        const filtered = allItems.filter((item) => {
            const itemCat = String((item && item.category) || "General").trim();
            const categoryOk =
                activeCategory === "ALL" ||
                itemCat.toLowerCase() === String(activeCategory).trim().toLowerCase();
            return categoryOk && matchesSearch(item, searchQuery);
        });

        const visible = sortItems(filtered);

        if (!visible.length) {
            const filterHint = searchQuery ? ` for "${escapeHtml(searchQuery)}"` : "";
            gridEl.innerHTML = `
                <div class="portfolio-empty-state">
                    <p>No projects found${filterHint} in this view.</p>
                    ${
                        searchQuery || activeCategory !== "ALL"
                            ? `<button type="button" id="resetPortfolioFiltersBtn" class="category-pill-btn is-active" style="margin-top:12px;">Reset Filters</button>`
                            : ""
                    }
                </div>
            `;
            document.getElementById("resetPortfolioFiltersBtn")?.addEventListener("click", () => {
                activeCategory = "ALL";
                searchQuery = "";
                sortOrder = "newest";
                if (searchInput) searchInput.value = "";
                if (searchClearBtn) searchClearBtn.hidden = true;
                if (sortSelect) sortSelect.value = "newest";
                buildCategoryPills();
                renderProjects();
            });
            return;
        }

        gridEl.innerHTML = visible
            .map((item) => {
                const safeTitle = escapeHtml(item.title);
                const safeTagline = escapeHtml(item.tagline);
                const safeCategory = escapeHtml(item.category || "General");
                const safeImage = escapeHtml(item.imageUrl);
                const hasExternalUrl = Boolean(item.projectUrl && /^https?:\/\//i.test(item.projectUrl));
                const hrefAttr = hasExternalUrl ? escapeHtml(item.projectUrl) : "#contact";
                const targetAttr = hasExternalUrl ? 'target="_blank" rel="noopener noreferrer"' : "";
                const triggerClass = hasExternalUrl ? "" : "contact-trigger";

                return `
                    <div class="project-card">
                        <div class="project-card-header">
                            <div class="project-meta">
                                <span class="project-category-tag">${safeCategory}</span>
                                <h3 class="project-name">${safeTitle}</h3>
                                <span class="project-tagline">${safeTagline}</span>
                            </div>
                            <a href="${hrefAttr}" ${targetAttr} class="project-arrow-btn ${triggerClass}" aria-label="View ${safeTitle}">↗</a>
                        </div>
                        <div class="project-image-frame">
                            <img src="${safeImage}" alt="${safeTitle}" class="project-display-img">
                        </div>
                    </div>
                `;
            })
            .join("");

        gridEl.querySelectorAll(".project-card").forEach((card, idx) => {
            const projectItem = visible[idx];
            if (!projectItem) return;
            card.addEventListener("click", (event) => {
                if (event.target.closest(".project-arrow-btn")) return;
                openProjectModal(projectItem);
            });
        });

        wireContactTriggers();
    }

    if (searchInput) {
        searchInput.addEventListener("input", function () {
            searchQuery = this.value;
            if (searchClearBtn) {
                searchClearBtn.hidden = searchQuery.trim().length === 0;
            }
            renderProjects();
        });
    }

    if (searchClearBtn) {
        searchClearBtn.addEventListener("click", function () {
            searchQuery = "";
            if (searchInput) {
                searchInput.value = "";
                searchInput.focus();
            }
            this.hidden = true;
            renderProjects();
        });
    }

    if (sortSelect) {
        sortSelect.addEventListener("change", function () {
            sortOrder = this.value || "newest";
            renderProjects();
        });
    }

    function buildCategoryPills() {
        const categories = Array.from(
            new Set(allItems.map((item) => (item.category || "General").trim()).filter(Boolean))
        );

        filterBarEl.innerHTML = [
            `<button type="button" class="category-pill-btn ${activeCategory === "ALL" ? "is-active" : ""}" data-category="ALL">All Projects</button>`,
            ...categories.map(
                (cat) =>
                    `<button type="button" class="category-pill-btn ${activeCategory === cat ? "is-active" : ""}" data-category="${escapeHtml(cat)}">${escapeHtml(cat)}</button>`
            )
        ].join("");

        filterBarEl.querySelectorAll(".category-pill-btn").forEach((btn) => {
            btn.addEventListener("click", () => {
                activeCategory = btn.getAttribute("data-category") || "ALL";
                filterBarEl.querySelectorAll(".category-pill-btn").forEach((b) => b.classList.remove("is-active"));
                btn.classList.add("is-active");
                renderProjects();
            });
        });
    }

    // --- INITIAL LOAD ---
    renderGridLoader("Loading portfolio projects...");

    try {
        const res = await fetch(`${API_BASE_URL}/api/portfolio`);
        const data = await res.json();
        if (res.ok && data.ok && Array.isArray(data.items)) {
            allItems = data.items;
            buildCategoryPills();
            renderProjects();
        } else {
            gridEl.innerHTML = `<p class="portfolio-empty-state">Unable to load projects right now.</p>`;
            showToast(data.message || "Could not load portfolio projects.", "error");
        }
    } catch (err) {
        console.error("Failed to fetch portfolio items:", err);
        gridEl.innerHTML = `<p class="portfolio-empty-state">Could not connect to the server.</p>`;
        showToast("Unable to connect to the server to load projects.", "error");
    }
});