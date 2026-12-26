document.addEventListener("DOMContentLoaded", async function () {
    const API_BASE_URL =
        window.location.port === "5000"
            ? ""
            : "http://localhost:5000";

    // --- 1. MOBILE MENU DRAWER CONTROLLER ---
    const hamburgerBtn = document.getElementById("hamburgerBtn");
    const navMenu = document.getElementById("navMenu");
    const navLinks = document.querySelectorAll(".nav-link, .nav-btn-mobile");

    if (hamburgerBtn && navMenu) {
        hamburgerBtn.addEventListener("click", function () {
            hamburgerBtn.classList.toggle("is-active");
            navMenu.classList.toggle("is-active");
            document.body.style.overflow = navMenu.classList.contains("is-active") ? "hidden" : "initial";
        });

        navLinks.forEach((link) => {
            link.addEventListener("click", function () {
                hamburgerBtn.classList.remove("is-active");
                navMenu.classList.remove("is-active");
                document.body.style.overflow = "initial";
            });
        });

        document.addEventListener("click", function (event) {
            if (navMenu.classList.contains("is-active")) {
                if (!navMenu.contains(event.target) && !hamburgerBtn.contains(event.target)) {
                    hamburgerBtn.classList.remove("is-active");
                    navMenu.classList.remove("is-active");
                    document.body.style.overflow = "initial";
                }
            }
        });
    }

    // --- 2. HYDRATE DYNAMIC CLIENTS, PORTFOLIO, REVIEWS & FAQS ---
    function escapeHtml(value = "") {
        return String(value)
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#39;");
    }

    function toBrowserSafeImageUrl(url = "") {
        return String(url).replace(/\.heic(\?.*)?$/i, ".jpg$1");
    }

    async function waitForTrackImages(track) {
        const imgs = Array.from(track.querySelectorAll("img"));
        if (!imgs.length) return;

        await Promise.all(
            imgs.map((img) => {
                if (img.complete) return Promise.resolve();
                return new Promise((resolve) => {
                    const done = () => resolve();
                    img.addEventListener("load", done, { once: true });
                    img.addEventListener("error", done, { once: true });
                    setTimeout(done, 2000);
                });
            })
        );
    }

    async function initContinuousMarquee(trackId, pixelsPerSecond = 75, durationVar = "--marquee-duration") {
        const track = document.getElementById(trackId);
        const viewport = track ? track.parentElement : null;
        if (!track || !viewport) return;

        let sourceHtml = track.dataset.marqueeSource;
        if (!sourceHtml) {
            const initialCards = Array.from(track.children);
            if (!initialCards.length) return;
            sourceHtml = initialCards.map((el) => el.outerHTML).join("");
            track.dataset.marqueeSource = sourceHtml;
        }

        track.style.animation = "none";
        track.innerHTML = sourceHtml;

        await waitForTrackImages(track);

        const containerWidth = viewport.clientWidth || window.innerWidth || 1200;
        const baseCards = Array.from(track.children);

        while (track.scrollWidth < containerWidth * 1.25 && baseCards.length > 0) {
            baseCards.forEach((card) => track.appendChild(card.cloneNode(true)));
        }

        const cycleCards = Array.from(track.children);
        cycleCards.forEach((card) => {
            const clone = card.cloneNode(true);
            clone.setAttribute("aria-hidden", "true");
            track.appendChild(clone);
        });

        void track.offsetWidth;

        const halfTrackWidth = track.scrollWidth / 2;
        if (halfTrackWidth <= 0) return;

        const durationSeconds = Math.max(12, halfTrackWidth / pixelsPerSecond);
        track.style.setProperty(durationVar, `${durationSeconds.toFixed(2)}s`);
        track.style.animation = "";
    }

    async function hydratePublicContent() {
        try {
            const [portfolioRes, reviewsRes, faqsRes, clientsRes] = await Promise.all([
                fetch(`${API_BASE_URL}/api/portfolio`).then((r) => r.json()).catch(() => null),
                fetch(`${API_BASE_URL}/api/reviews`).then((r) => r.json()).catch(() => null),
                fetch(`${API_BASE_URL}/api/faqs`).then((r) => r.json()).catch(() => null),
                fetch(`${API_BASE_URL}/api/clients`).then((r) => r.json()).catch(() => null)
            ]);

            // Clients Marquee
            const clientsTrackEl = document.getElementById("clientsTrack");
            if (clientsTrackEl && clientsRes?.ok && Array.isArray(clientsRes.items)) {
                if (clientsRes.items.length === 0) {
                    clientsTrackEl.innerHTML = `
                        <div class="client-logo-card">
                            <span class="client-placeholder-name">Client logos will appear here as soon as they are published.</span>
                        </div>
                    `;
                } else {
                    clientsTrackEl.innerHTML = clientsRes.items
                        .map((client) => {
                            const safeName = escapeHtml(client.name);
                            const safeLogo = escapeHtml(toBrowserSafeImageUrl(client.logoUrl));
                            const hasUrl = Boolean(client.websiteUrl && /^https?:\/\//i.test(client.websiteUrl));
                            const inner = `<img src="${safeLogo}" alt="${safeName} logo" loading="lazy">`;

                            return hasUrl
                                ? `<a href="${escapeHtml(client.websiteUrl)}" target="_blank" rel="noopener noreferrer" class="client-logo-card" title="${safeName}">${inner}</a>`
                                : `<div class="client-logo-card" title="${safeName}">${inner}</div>`;
                        })
                        .join("");
                }
                delete clientsTrackEl.dataset.marqueeSource;
            }

            // Portfolio (up to 3 featured items on landing page; full list on portfolio.html)
            const portfolioGrid = document.querySelector(".portfolio-grid");
            if (portfolioGrid && portfolioRes?.ok && Array.isArray(portfolioRes.items) && portfolioRes.items.length > 0) {
                const featuredItems = portfolioRes.items.slice(0, 3);
                portfolioGrid.innerHTML = featuredItems
                    .map((item) => {
                        const safeTitle = escapeHtml(item.title);
                        const safeTagline = escapeHtml(item.tagline);
                        const safeImage = escapeHtml(toBrowserSafeImageUrl(item.imageUrl));
                        const hasExternalUrl = Boolean(item.projectUrl && /^https?:\/\//i.test(item.projectUrl));
                        const hrefAttr = hasExternalUrl ? escapeHtml(item.projectUrl) : "#contact";
                        const targetAttr = hasExternalUrl ? 'target="_blank" rel="noopener noreferrer"' : "";
                        const triggerClass = hasExternalUrl ? "" : "contact-trigger";

                        return `
                            <div class="project-card">
                                <div class="project-card-header">
                                    <div class="project-meta">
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
            }

            // Reviews Marquee
            const reviewsTrackEl = document.getElementById("reviewsTrack");
            if (reviewsTrackEl && reviewsRes?.ok && Array.isArray(reviewsRes.items) && reviewsRes.items.length > 0) {
                reviewsTrackEl.innerHTML = reviewsRes.items
                    .map((rev) => {
                        const safeName = escapeHtml(rev.authorName);
                        const safeRole = escapeHtml(rev.authorRole);
                        const safeQuote = escapeHtml(rev.quote);
                        const safeAvatar = escapeHtml(toBrowserSafeImageUrl(rev.avatarUrl));

                        return `
                            <article class="review-card">
                                <div class="review-card-top">
                                    <img src="${safeAvatar}" alt="${safeName}" class="review-avatar">
                                    <div class="review-author-meta">
                                        <h4 class="author-name">${safeName}</h4>
                                        <span class="author-role">${safeRole}</span>
                                    </div>
                                    <span class="review-quote-mark" aria-hidden="true">“</span>
                                </div>
                                <p class="review-quote-text">${safeQuote}</p>
                            </article>
                        `;
                    })
                    .join("");
                delete reviewsTrackEl.dataset.marqueeSource;
            }

            // FAQs Accordion
            const faqAccordion = document.querySelector(".faq-accordion");
            if (faqAccordion && faqsRes?.ok && Array.isArray(faqsRes.items) && faqsRes.items.length > 0) {
                faqAccordion.innerHTML = faqsRes.items
                    .map((faq) => {
                        const safeQ = escapeHtml(faq.question);
                        const safeA = escapeHtml(faq.answer);

                        return `
                            <div class="faq-item">
                                <button class="faq-trigger" type="button">
                                    <span>${safeQ}</span>
                                    <svg class="faq-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
                                </button>
                                <div class="faq-content">
                                    <div class="faq-inner">
                                        <p>${safeA}</p>
                                    </div>
                                </div>
                            </div>
                        `;
                    })
                    .join("");
            }
        } catch (err) {
            console.warn("Could not hydrate dynamic content from API; keeping fallback items:", err);
        }
    }

    await hydratePublicContent();
    await initContinuousMarquee("clientsTrack", 75, "--clients-marquee-duration");
    await initContinuousMarquee("reviewsTrack", 65, "--marquee-duration");

    let marqueeResizeTimer;
    window.addEventListener(
        "resize",
        () => {
            clearTimeout(marqueeResizeTimer);
            marqueeResizeTimer = setTimeout(() => {
                initContinuousMarquee("clientsTrack", 75, "--clients-marquee-duration");
                initContinuousMarquee("reviewsTrack", 65, "--marquee-duration");
            }, 200);
        },
        { passive: true }
    );

    // --- 3. SCROLL-FADE IN & OUT CONTROLLER ---
    const animatedSections = document.querySelectorAll(".scroll-fade");

    const fadeOptions = {
        root: null,
        rootMargin: "0px",
        threshold: 0.15
    };

    const scrollFadeObserver = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
            if (entry.isIntersecting) {
                entry.target.classList.add("is-visible");
            } else {
                entry.target.classList.remove("is-visible");
            }
        });
    }, fadeOptions);

    animatedSections.forEach((section) => {
        scrollFadeObserver.observe(section);
    });

    // --- 4. SCROLL TO TOP BUTTON CONTROLLER ---
    const scrollTopBtn = document.getElementById("scrollToTopBtn");

    if (scrollTopBtn) {
        window.addEventListener("scroll", function () {
            if (window.scrollY > 400) {
                scrollTopBtn.classList.add("is-visible");
            } else {
                scrollTopBtn.classList.remove("is-visible");
            }
        });

        scrollTopBtn.addEventListener("click", function () {
            window.scrollTo({
                top: 0,
                behavior: "smooth"
            });
        });
    }

    // --- 5. HERO BUTTON TO SERVICES SCROLL TRIGGER ---
    const heroCtaBtn = document.getElementById("heroCtaBtn");
    const servicesSection = document.getElementById("services");

    if (heroCtaBtn && servicesSection) {
        heroCtaBtn.addEventListener("click", function (event) {
            event.preventDefault();
            servicesSection.scrollIntoView({
                behavior: "smooth",
                block: "start"
            });
        });
    }

    // --- SMOOTH ANCHOR SCROLL FOR HREFS ---
    document.querySelectorAll('a[href^="#"]').forEach((anchor) => {
        anchor.addEventListener("click", function (event) {
            const targetId = this.getAttribute("href");
            if (this.classList.contains("contact-trigger") || this.classList.contains("support-trigger")) return;

            if (targetId === "#") {
                event.preventDefault();
                window.scrollTo({ top: 0, behavior: "smooth" });
                return;
            }

            const targetEl = document.querySelector(targetId);
            if (targetEl) {
                event.preventDefault();
                targetEl.scrollIntoView({ behavior: "smooth", block: "start" });
            }
        });
    });

    // --- SCROLL-SPY ACTIVE NAVBAR LINK CONTROLLER ---
    const spyLinks = Array.from(document.querySelectorAll('.nav-menu .nav-link[href^="#"]'));
    const spySections = spyLinks
        .map((link) => {
            const id = link.getAttribute("href");
            const section = id && id.length > 1 ? document.querySelector(id) : null;
            return section ? { id, link, section } : null;
        })
        .filter(Boolean);

    function setActiveNavLink(targetId) {
        spyLinks.forEach((link) => {
            link.classList.toggle("active", link.getAttribute("href") === targetId);
        });
    }

    function updateScrollSpy() {
        if (spySections.length === 0) return;

        const triggerPosition = window.scrollY + 140;
        let currentId = spySections[0].id;

        for (const item of spySections) {
            if (item.section.offsetTop <= triggerPosition) {
                currentId = item.id;
            }
        }

        const nearBottom =
            window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 20;
        if (nearBottom) {
            currentId = spySections[spySections.length - 1].id;
        }

        setActiveNavLink(currentId);
    }

    if (spySections.length > 0) {
        spyLinks.forEach((link) => {
            link.addEventListener("click", () => {
                setActiveNavLink(link.getAttribute("href"));
            });
        });

        let spyTicking = false;
        window.addEventListener(
            "scroll",
            () => {
                if (!spyTicking) {
                    window.requestAnimationFrame(() => {
                        updateScrollSpy();
                        spyTicking = false;
                    });
                    spyTicking = true;
                }
            },
            { passive: true }
        );

        window.addEventListener("resize", updateScrollSpy, { passive: true });
        updateScrollSpy();
    }

    // --- 6. FAQ ACCORDION CONTROLLER ---
    const faqItems = document.querySelectorAll(".faq-item");

    faqItems.forEach((item) => {
        const trigger = item.querySelector(".faq-trigger");
        const content = item.querySelector(".faq-content");

        if (trigger && content) {
            trigger.addEventListener("click", function () {
                const isOpen = item.classList.contains("is-open");

                faqItems.forEach((otherItem) => {
                    if (otherItem !== item && otherItem.classList.contains("is-open")) {
                        otherItem.classList.remove("is-open");
                        otherItem.querySelector(".faq-content").style.maxHeight = "0px";
                    }
                });

                if (isOpen) {
                    item.classList.remove("is-open");
                    content.style.maxHeight = "0px";
                } else {
                    item.classList.add("is-open");
                    content.style.maxHeight = content.scrollHeight + "px";
                }
            });
        }
    });

    // --- TOAST NOTIFICATION HELPER ---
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
            <i class="${iconClass} toast-icon" aria-hidden="true"></i>
            <span class="toast-message"></span>
            <button type="button" class="toast-close" aria-label="Dismiss notification">&times;</button>
        `;
        toast.querySelector(".toast-message").textContent = message;

        const removeToast = () => {
            toast.classList.remove("is-visible");
            setTimeout(() => toast.remove(), 280);
        };

        toast.querySelector(".toast-close").addEventListener("click", removeToast);
        container.appendChild(toast);

        requestAnimationFrame(() => toast.classList.add("is-visible"));
        if (duration > 0) setTimeout(removeToast, duration);
    }

    function setFormSubmitting(form, isSubmitting, loadingText = "Sending...") {
        const submitBtn = form ? form.querySelector('button[type="submit"]') : null;
        if (!submitBtn) return;

        if (!submitBtn.dataset.defaultText) {
            submitBtn.dataset.defaultText = submitBtn.textContent.trim();
        }

        submitBtn.disabled = isSubmitting;
        if (isSubmitting) {
            submitBtn.innerHTML = `<span class="btn-spinner" aria-hidden="true"></span><span>${loadingText}</span>`;
        } else {
            submitBtn.textContent = submitBtn.dataset.defaultText;
        }
    }

    // --- 7. CONTACT FORM MODAL CONTROLLER ---
    const contactModal = document.getElementById("contactModal");
    const closeFormBtn = document.getElementById("modalCloseBtn");
    const contactForm = document.getElementById("contactForm");

    function bindModalTriggers() {
        document.querySelectorAll(".contact-trigger").forEach((trigger) => {
            if (trigger.dataset.contactBound) return;
            trigger.dataset.contactBound = "true";
            trigger.addEventListener("click", function (event) {
                event.preventDefault();
                event.stopPropagation();
                if (contactModal) {
                    contactModal.classList.add("is-active");
                    document.body.style.overflow = "hidden";
                }
            });
        });
    }

    bindModalTriggers();

    if (closeFormBtn) {
        closeFormBtn.addEventListener("click", function () {
            contactModal.classList.remove("is-active");
            document.body.style.overflow = "initial";
        });
    }

    document.addEventListener("click", function (event) {
        if (contactModal && contactModal.classList.contains("is-active")) {
            if (!contactModal.querySelector(".modal-window").contains(event.target)) {
                contactModal.classList.remove("is-active");
                document.body.style.overflow = "initial";
            }
        }
    });

    if (contactForm) {
        contactForm.addEventListener("submit", async function (event) {
            event.preventDefault();

            const serviceSelect = document.getElementById("formService");
            const selectedOption = serviceSelect.options[serviceSelect.selectedIndex];

            const payload = {
                name: document.getElementById("formName").value.trim(),
                email: document.getElementById("formEmail").value.trim(),
                phone: document.getElementById("formPhone").value.trim(),
                service: serviceSelect.value,
                serviceText: selectedOption ? selectedOption.text.trim() : serviceSelect.value
            };

            setFormSubmitting(contactForm, true, "Sending Request...");

            try {
                const response = await fetch(`${API_BASE_URL}/api/contact`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(payload)
                });

                const result = await response.json().catch(() => ({}));

                if (!response.ok || !result.ok) {
                    showToast(result.message || "Unable to send your request. Please try again.", "error");
                    return;
                }

                showToast(`Thank you, ${payload.name}! Your request for ${payload.serviceText} has been sent.`, "success");
                contactForm.reset();
                contactModal.classList.remove("is-active");
                document.body.style.overflow = "initial";
            } catch (error) {
                console.error("Contact form network error:", error);
                showToast("Could not reach the server. Please check your connection and try again.", "error");
            } finally {
                setFormSubmitting(contactForm, false);
            }
        });
    }

    // --- 8. SUPPORT MODAL CONTROLLER ---
    const supportModal = document.getElementById("supportModal");
    const closeSupportBtn = document.getElementById("supportModalCloseBtn");
    const supportForm = document.getElementById("supportForm");
    const supportTriggers = document.querySelectorAll(".support-trigger");

    function closeSupportModal() {
        if (!supportModal) return;
        supportModal.classList.remove("is-active");
        supportModal.setAttribute("aria-hidden", "true");
        document.body.style.overflow = "initial";
    }

    supportTriggers.forEach((trigger) => {
        trigger.addEventListener("click", function (event) {
            event.preventDefault();
            event.stopPropagation();

            if (contactModal && contactModal.classList.contains("is-active")) {
                contactModal.classList.remove("is-active");
            }

            if (supportModal) {
                supportModal.classList.add("is-active");
                supportModal.setAttribute("aria-hidden", "false");
                document.body.style.overflow = "hidden";
            }
        });
    });

    if (closeSupportBtn) {
        closeSupportBtn.addEventListener("click", closeSupportModal);
    }

    document.addEventListener("click", function (event) {
        if (supportModal && supportModal.classList.contains("is-active")) {
            if (!supportModal.querySelector(".modal-window").contains(event.target)) {
                closeSupportModal();
            }
        }
    });

    document.addEventListener("keydown", function (event) {
        if (event.key === "Escape" && supportModal && supportModal.classList.contains("is-active")) {
            closeSupportModal();
        }
    });

    if (supportForm) {
        supportForm.addEventListener("submit", async function (event) {
            event.preventDefault();

            const supportData = {
                name: document.getElementById("supportName").value.trim(),
                email: document.getElementById("supportEmail").value.trim(),
                message: document.getElementById("supportMessage").value.trim()
            };

            setFormSubmitting(supportForm, true, "Sending Message...");

            try {
                const response = await fetch(`${API_BASE_URL}/api/support`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(supportData)
                });

                const result = await response.json().catch(() => ({}));

                if (!response.ok || !result.ok) {
                    showToast(result.message || "Unable to send your support message. Please try again.", "error");
                    return;
                }

                showToast(`Thank you, ${supportData.name}! Your support message has been sent to our team.`, "success");
                supportForm.reset();
                closeSupportModal();
            } catch (error) {
                console.error("Support form network error:", error);
                showToast("Could not reach the server. Please check your connection and try again.", "error");
            } finally {
                setFormSubmitting(supportForm, false);
            }
        });
    }

    // --- 9. LEGAL MODAL & SIDE-BY-SIDE TAB SWITCHER ---
    const legalModal = document.getElementById("legalModal");
    const closeLegalBtn = document.getElementById("legalModalCloseBtn");
    const legalTriggers = document.querySelectorAll(".legal-trigger");
    const legalTabs = document.querySelectorAll(".legal-tab");
    const legalPanels = document.querySelectorAll(".legal-panel");
    const legalPanelsContainer = document.querySelector(".legal-panels");

    function switchLegalTab(tabName) {
        const selectedTab = tabName === "privacy" ? "privacy" : "terms";

        legalTabs.forEach((tab) => {
            const isMatch = tab.getAttribute("data-tab") === selectedTab;
            tab.classList.toggle("is-active", isMatch);
            tab.setAttribute("aria-selected", String(isMatch));
        });

        legalPanels.forEach((panel) => {
            const isMatch = panel.id === (selectedTab === "privacy" ? "panelPrivacy" : "panelTerms");
            panel.classList.toggle("is-active", isMatch);
        });

        if (legalPanelsContainer) {
            legalPanelsContainer.scrollTop = 0;
        }
    }

    function openLegalModal(initialTab) {
        if (!legalModal) return;

        if (contactModal && contactModal.classList.contains("is-active")) {
            contactModal.classList.remove("is-active");
        }
        if (supportModal && supportModal.classList.contains("is-active")) {
            supportModal.classList.remove("is-active");
            supportModal.setAttribute("aria-hidden", "true");
        }

        switchLegalTab(initialTab);
        legalModal.classList.add("is-active");
        legalModal.setAttribute("aria-hidden", "false");
        document.body.style.overflow = "hidden";
    }

    function closeLegalModal() {
        if (!legalModal) return;
        legalModal.classList.remove("is-active");
        legalModal.setAttribute("aria-hidden", "true");
        document.body.style.overflow = "initial";
    }

    legalTriggers.forEach((trigger) => {
        trigger.addEventListener("click", function (event) {
            event.preventDefault();
            event.stopPropagation();
            const targetTab = this.getAttribute("data-legal-tab") || "terms";
            openLegalModal(targetTab);
        });
    });

    legalTabs.forEach((tab) => {
        tab.addEventListener("click", function () {
            const targetTab = this.getAttribute("data-tab") || "terms";
            switchLegalTab(targetTab);
        });
    });

    if (closeLegalBtn) {
        closeLegalBtn.addEventListener("click", closeLegalModal);
    }

    document.addEventListener("click", function (event) {
        if (legalModal && legalModal.classList.contains("is-active")) {
            if (!legalModal.querySelector(".modal-window").contains(event.target)) {
                closeLegalModal();
            }
        }
    });

    document.addEventListener("keydown", function (event) {
        if (event.key === "Escape" && legalModal && legalModal.classList.contains("is-active")) {
            closeLegalModal();
        }
    });

    // --- 10. PUBLIC REVIEW MODAL CONTROLLER ---
    const reviewModal = document.getElementById("reviewModal");
    const openReviewModalBtn = document.getElementById("openReviewModalBtn");
    const closeReviewModalBtn = document.getElementById("reviewModalCloseBtn");
    const publicReviewForm = document.getElementById("publicReviewForm");

    function openReviewModal() {
        if (!reviewModal) return;
        reviewModal.classList.add("is-active");
        reviewModal.style.display = "flex";
        reviewModal.setAttribute("aria-hidden", "false");
        document.body.style.overflow = "hidden";
    }

    function closeReviewModal() {
        if (!reviewModal) return;
        reviewModal.classList.remove("is-active");
        reviewModal.style.display = "";
        reviewModal.setAttribute("aria-hidden", "true");
        document.body.style.overflow = "initial";
    }

    if (openReviewModalBtn) {
        openReviewModalBtn.addEventListener("click", function (event) {
            event.preventDefault();
            openReviewModal();
        });
    }

    if (closeReviewModalBtn) {
        closeReviewModalBtn.addEventListener("click", closeReviewModal);
    }

    if (reviewModal) {
        reviewModal.addEventListener("click", function (event) {
            const modalWindow = reviewModal.querySelector(".modal-window");
            if (modalWindow && !modalWindow.contains(event.target)) {
                closeReviewModal();
            }
        });
    }

    document.addEventListener("keydown", function (event) {
        if (event.key === "Escape" && reviewModal && reviewModal.classList.contains("is-active")) {
            closeReviewModal();
        }
    });

    publicReviewForm?.addEventListener("submit", async (event) => {
        event.preventDefault();

        const avatarInput = document.getElementById("pubRevAvatar");
        const avatarFile = avatarInput?.files?.[0];
        if (!avatarFile) {
            showToast("Please choose an image for your review.", "error");
            return;
        }

        const formData = new FormData();
        formData.append("authorName", document.getElementById("pubRevName").value.trim());
        formData.append("authorRole", document.getElementById("pubRevRole").value.trim());
        formData.append("quote", document.getElementById("pubRevQuote").value.trim());
        formData.append("avatar", avatarFile);

        setFormSubmitting(publicReviewForm, true, "Submitting Review...");

        try {
            const response = await fetch(`${API_BASE_URL}/api/reviews`, {
                method: "POST",
                body: formData
            });

            const result = await response.json().catch(() => ({}));

            if (!response.ok || !result.ok) {
                showToast(result.message || "Could not submit your review.", "error");
                return;
            }

            showToast(
                result.message || "Thank you! Your review has been sent to the admin team.",
                "success"
            );
            publicReviewForm.reset();
            closeReviewModal();
        } catch (err) {
            console.error("Public review submit error:", err);
            showToast("Could not reach the server. Please try again.", "error");
        } finally {
            setFormSubmitting(publicReviewForm, false);
        }
    });

    bindModalTriggers();
});























// document.addEventListener("DOMContentLoaded", async function () {
//     const API_BASE_URL =
//         window.location.port === "5000"
//             ? ""
//             : "http://localhost:5000";

//     // --- 1. MOBILE MENU DRAWER CONTROLLER ---
//     const hamburgerBtn = document.getElementById("hamburgerBtn");
//     const navMenu = document.getElementById("navMenu");
//     const navLinks = document.querySelectorAll(".nav-link, .nav-btn-mobile");

//     if (hamburgerBtn && navMenu) {
//         hamburgerBtn.addEventListener("click", function () {
//             hamburgerBtn.classList.toggle("is-active");
//             navMenu.classList.toggle("is-active");
//             document.body.style.overflow = navMenu.classList.contains("is-active") ? "hidden" : "initial";
//         });

//         navLinks.forEach((link) => {
//             link.addEventListener("click", function () {
//                 hamburgerBtn.classList.remove("is-active");
//                 navMenu.classList.remove("is-active");
//                 document.body.style.overflow = "initial";
//             });
//         });

//         document.addEventListener("click", function (event) {
//             if (navMenu.classList.contains("is-active")) {
//                 if (!navMenu.contains(event.target) && !hamburgerBtn.contains(event.target)) {
//                     hamburgerBtn.classList.remove("is-active");
//                     navMenu.classList.remove("is-active");
//                     document.body.style.overflow = "initial";
//                 }
//             }
//         });
//     }

//     initContinuousMarquee("clientsTrack", 95, "--clients-marquee-duration");
//     initContinuousMarquee("reviewsTrack", 85, "--marquee-duration");

//     // --- 2. HYDRATE DYNAMIC PORTFOLIO, REVIEWS & FAQS FROM BACKEND ---
//     function escapeHtml(value = "") {
//         return String(value)
//             .replace(/&/g, "&amp;")
//             .replace(/</g, "&lt;")
//             .replace(/>/g, "&gt;")
//             .replace(/"/g, "&quot;")
//             .replace(/'/g, "&#39;");
//     }

//     function toBrowserSafeImageUrl(url = "") {
//         return String(url).replace(/\.heic(\?.*)?$/i, ".jpg$1");
//     }

//    async function initContinuousMarquee(trackId, pixelsPerSecond = 85, durationVar = "--marquee-duration") {
//         const track = document.getElementById(trackId);
//         const viewport = track ? track.parentElement : null;
//         if (!track || !viewport) return;

//         const originalCards = Array.from(track.children);
//         if (originalCards.length === 0) return;

//         // Wait briefly for newly hydrated images so scrollWidth isn't under-measured
//         const imgs = Array.from(track.querySelectorAll("img"));
//         await Promise.all(
//             imgs.map((img) =>
//                 img.complete
//                     ? Promise.resolve()
//                     : new Promise((resolve) => {
//                           img.addEventListener("load", resolve, { once: true });
//                           img.addEventListener("error", resolve, { once: true });
//                           setTimeout(resolve, 1500);
//                       })
//             )
//         );

//         const containerWidth = viewport.clientWidth || window.innerWidth;
//         track.innerHTML = "";
//         originalCards.forEach((card) => track.appendChild(card.cloneNode(true)));

//         while (track.scrollWidth < containerWidth * 1.5) {
//             originalCards.forEach((card) => {
//                 track.appendChild(card.cloneNode(true));
//             });
//         }

//         const baseCards = Array.from(track.children);
//         baseCards.forEach((card) => {
//             const clone = card.cloneNode(true);
//             clone.setAttribute("aria-hidden", "true");
//             track.appendChild(clone);
//         });

//         const halfTrackWidth = track.scrollWidth / 2;
//         const rawSeconds = halfTrackWidth / pixelsPerSecond;
//         const durationSeconds = Math.min(45, Math.max(16, Math.round(rawSeconds)));
//         track.style.setProperty(durationVar, `${durationSeconds}s`);
//     }

//     async function hydratePublicContent() {
//         try {
//            const [portfolioRes, reviewsRes, faqsRes, clientsRes] = await Promise.all([
//                 fetch(`${API_BASE_URL}/api/portfolio`).then((r) => r.json()).catch(() => null),
//                 fetch(`${API_BASE_URL}/api/reviews`).then((r) => r.json()).catch(() => null),
//                 fetch(`${API_BASE_URL}/api/faqs`).then((r) => r.json()).catch(() => null),
//                 fetch(`${API_BASE_URL}/api/clients`).then((r) => r.json()).catch(() => null)
//             ]);

//             const clientsTrackEl = document.getElementById("clientsTrack");
//             if (clientsTrackEl && clientsRes?.ok && Array.isArray(clientsRes.items)) {
//                 if (clientsRes.items.length === 0) {
//                     clientsTrackEl.innerHTML = `
//                         <div class="client-logo-card">
//                             <span class="client-placeholder-name">Client logos will appear here as soon as they are published.</span>
//                         </div>
//                     `;
//                 } else {
//                     clientsTrackEl.innerHTML = clientsRes.items
//                         .map((client) => {
//                             const safeName = escapeHtml(client.name);
//                             const safeLogo = escapeHtml(toBrowserSafeImageUrl(client.logoUrl));
//                             const hasUrl = Boolean(client.websiteUrl && /^https?:\/\//i.test(client.websiteUrl));
//                             const inner = `<img src="${safeLogo}" alt="${safeName} logo" loading="lazy">`;

//                             return hasUrl
//                                 ? `<a href="${escapeHtml(client.websiteUrl)}" target="_blank" rel="noopener noreferrer" class="client-logo-card" title="${safeName}">${inner}</a>`
//                                 : `<div class="client-logo-card" title="${safeName}">${inner}</div>`;
//                         })
//                         .join("");
//                 }
//             }

//             // Portfolio (show up to 6 featured items on landing page; full list + categories on portfolio.html)
//             const portfolioGrid = document.querySelector(".portfolio-grid");
//             if (portfolioGrid && portfolioRes?.ok && Array.isArray(portfolioRes.items) && portfolioRes.items.length > 0) {
//                 const featuredItems = portfolioRes.items.slice(0, 6);
//                 portfolioGrid.innerHTML = featuredItems
//                     .map((item) => {
//                         const safeTitle = escapeHtml(item.title);
//                         const safeTagline = escapeHtml(item.tagline);
//                         const safeImage = escapeHtml(item.imageUrl);
//                         const hasExternalUrl = Boolean(item.projectUrl && /^https?:\/\//i.test(item.projectUrl));
//                         const hrefAttr = hasExternalUrl ? escapeHtml(item.projectUrl) : "#contact";
//                         const targetAttr = hasExternalUrl ? 'target="_blank" rel="noopener noreferrer"' : "";
//                         const triggerClass = hasExternalUrl ? "" : "contact-trigger";

//                         return `
//                             <div class="project-card">
//                                 <div class="project-card-header">
//                                     <div class="project-meta">
//                                         <h3 class="project-name">${safeTitle}</h3>
//                                         <span class="project-tagline">${safeTagline}</span>
//                                     </div>
//                                     <a href="${hrefAttr}" ${targetAttr} class="project-arrow-btn ${triggerClass}" aria-label="View ${safeTitle}">↗</a>
//                                 </div>
//                                 <div class="project-image-frame">
//                                     <img src="${safeImage}" alt="${safeTitle}" class="project-display-img">
//                                 </div>
//                             </div>
//                         `;
//                     })
//                     .join("");
//             }

//             // Reviews Marquee
//             const reviewsTrackEl = document.getElementById("reviewsTrack");
//             if (reviewsTrackEl && reviewsRes?.ok && Array.isArray(reviewsRes.items) && reviewsRes.items.length > 0) {
//                 reviewsTrackEl.innerHTML = reviewsRes.items
//                     .map((rev) => {
//                         const safeName = escapeHtml(rev.authorName);
//                         const safeRole = escapeHtml(rev.authorRole);
//                         const safeQuote = escapeHtml(rev.quote);
//                         const safeAvatar = escapeHtml(rev.avatarUrl);

//                         return `
//                             <article class="review-card">
//                                 <div class="review-card-top">
//                                     <img src="${safeAvatar}" alt="${safeName}" class="review-avatar">
//                                     <div class="review-author-meta">
//                                         <h4 class="author-name">${safeName}</h4>
//                                         <span class="author-role">${safeRole}</span>
//                                     </div>
//                                     <span class="review-quote-mark" aria-hidden="true">“</span>
//                                 </div>
//                                 <p class="review-quote-text">${safeQuote}</p>
//                             </article>
//                         `;
//                     })
//                     .join("");
//             }

//             // FAQs Accordion
//             const faqAccordion = document.querySelector(".faq-accordion");
//             if (faqAccordion && faqsRes?.ok && Array.isArray(faqsRes.items) && faqsRes.items.length > 0) {
//                 faqAccordion.innerHTML = faqsRes.items
//                     .map((faq) => {
//                         const safeQ = escapeHtml(faq.question);
//                         const safeA = escapeHtml(faq.answer);

//                         return `
//                             <div class="faq-item">
//                                 <button class="faq-trigger" type="button">
//                                     <span>${safeQ}</span>
//                                     <svg class="faq-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
//                                 </button>
//                                 <div class="faq-content">
//                                     <div class="faq-inner">
//                                         <p>${safeA}</p>
//                                     </div>
//                                 </div>
//                             </div>
//                         `;
//                     })
//                     .join("");
//             }
//         } catch (err) {
//             console.warn("Could not hydrate dynamic content from API; keeping fallback items:", err);
//         }
//     }

//     await hydratePublicContent();

//     // --- 3. SCROLL-FADE IN & OUT CONTROLLER ---
//     const animatedSections = document.querySelectorAll(".scroll-fade");

//     const fadeOptions = {
//         root: null,
//         rootMargin: "0px",
//         threshold: 0.15
//     };

//     const scrollFadeObserver = new IntersectionObserver((entries) => {
//         entries.forEach((entry) => {
//             if (entry.isIntersecting) {
//                 entry.target.classList.add("is-visible");
//             } else {
//                 entry.target.classList.remove("is-visible");
//             }
//         });
//     }, fadeOptions);

//     animatedSections.forEach((section) => {
//         scrollFadeObserver.observe(section);
//     });

//     // --- 4. SCROLL TO TOP BUTTON CONTROLLER ---
//     const scrollTopBtn = document.getElementById("scrollToTopBtn");

//     if (scrollTopBtn) {
//         window.addEventListener("scroll", function () {
//             if (window.scrollY > 400) {
//                 scrollTopBtn.classList.add("is-visible");
//             } else {
//                 scrollTopBtn.classList.remove("is-visible");
//             }
//         });

//         scrollTopBtn.addEventListener("click", function () {
//             window.scrollTo({
//                 top: 0,
//                 behavior: "smooth"
//             });
//         });
//     }

//     // --- 5. HERO BUTTON TO SERVICES SCROLL TRIGGER ---
//     const heroCtaBtn = document.getElementById("heroCtaBtn");
//     const servicesSection = document.getElementById("services");

//     if (heroCtaBtn && servicesSection) {
//         heroCtaBtn.addEventListener("click", function (event) {
//             event.preventDefault();
//             servicesSection.scrollIntoView({
//                 behavior: "smooth",
//                 block: "start"
//             });
//         });
//     }

//     // --- SMOOTH ANCHOR SCROLL FOR HREFS ---
//     document.querySelectorAll('a[href^="#"]').forEach((anchor) => {
//         anchor.addEventListener("click", function (event) {
//             const targetId = this.getAttribute("href");
//             if (this.classList.contains("contact-trigger") || this.classList.contains("support-trigger")) return;

//             if (targetId === "#") {
//                 event.preventDefault();
//                 window.scrollTo({ top: 0, behavior: "smooth" });
//                 return;
//             }

//             const targetEl = document.querySelector(targetId);
//             if (targetEl) {
//                 event.preventDefault();
//                 targetEl.scrollIntoView({ behavior: "smooth", block: "start" });
//             }
//         });
//     });

//     // --- SCROLL-SPY ACTIVE NAVBAR LINK CONTROLLER ---
//     const spyLinks = Array.from(document.querySelectorAll('.nav-menu .nav-link[href^="#"]'));
//     const spySections = spyLinks
//         .map((link) => {
//             const id = link.getAttribute("href");
//             const section = id && id.length > 1 ? document.querySelector(id) : null;
//             return section ? { id, link, section } : null;
//         })
//         .filter(Boolean);

//     function setActiveNavLink(targetId) {
//         spyLinks.forEach((link) => {
//             link.classList.toggle("active", link.getAttribute("href") === targetId);
//         });
//     }

//     function updateScrollSpy() {
//         if (spySections.length === 0) return;

//         const triggerPosition = window.scrollY + 140;
//         let currentId = spySections[0].id;

//         for (const item of spySections) {
//             if (item.section.offsetTop <= triggerPosition) {
//                 currentId = item.id;
//             }
//         }

//         const nearBottom =
//             window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 20;
//         if (nearBottom) {
//             currentId = spySections[spySections.length - 1].id;
//         }

//         setActiveNavLink(currentId);
//     }

//     if (spySections.length > 0) {
//         spyLinks.forEach((link) => {
//             link.addEventListener("click", () => {
//                 setActiveNavLink(link.getAttribute("href"));
//             });
//         });

//         let spyTicking = false;
//         window.addEventListener(
//             "scroll",
//             () => {
//                 if (!spyTicking) {
//                     window.requestAnimationFrame(() => {
//                         updateScrollSpy();
//                         spyTicking = false;
//                     });
//                     spyTicking = true;
//                 }
//             },
//             { passive: true }
//         );

//         window.addEventListener("resize", updateScrollSpy, { passive: true });
//         updateScrollSpy();
//     }

//     // --- CONTINUOUS REVIEWS MARQUEE CONTROLLER ---
//     const reviewsTrack = document.getElementById("reviewsTrack");
//     const reviewsMarquee = reviewsTrack ? reviewsTrack.closest(".reviews-marquee") : null;

//     if (reviewsTrack && reviewsMarquee) {
//         const originalCards = Array.from(reviewsTrack.children);

//         if (originalCards.length > 0) {
//             const containerWidth = reviewsMarquee.clientWidth || window.innerWidth;
//             let baseSet = originalCards.map((card) => card.cloneNode(true));

//             reviewsTrack.innerHTML = "";
//             baseSet.forEach((card) => reviewsTrack.appendChild(card));

//             while (reviewsTrack.scrollWidth < containerWidth * 1.5) {
//                 originalCards.forEach((card) => {
//                     const extra = card.cloneNode(true);
//                     reviewsTrack.appendChild(extra);
//                     baseSet.push(extra);
//                 });
//             }

//             const currentSet = Array.from(reviewsTrack.children);
//             currentSet.forEach((card) => {
//                 const clone = card.cloneNode(true);
//                 clone.setAttribute("aria-hidden", "true");
//                 reviewsTrack.appendChild(clone);
//             });

//             const halfTrackWidth = reviewsTrack.scrollWidth / 2;
//             const pixelsPerSecond = 55;
//             const durationSeconds = Math.max(16, Math.round(halfTrackWidth / pixelsPerSecond));
//             reviewsTrack.style.setProperty("--marquee-duration", `${durationSeconds}s`);
//         }
//     }

//     // --- 6. FAQ ACCORDION CONTROLLER ---
//     const faqItems = document.querySelectorAll(".faq-item");

//     faqItems.forEach((item) => {
//         const trigger = item.querySelector(".faq-trigger");
//         const content = item.querySelector(".faq-content");

//         if (trigger && content) {
//             trigger.addEventListener("click", function () {
//                 const isOpen = item.classList.contains("is-open");

//                 faqItems.forEach((otherItem) => {
//                     if (otherItem !== item && otherItem.classList.contains("is-open")) {
//                         otherItem.classList.remove("is-open");
//                         otherItem.querySelector(".faq-content").style.maxHeight = "0px";
//                     }
//                 });

//                 if (isOpen) {
//                     item.classList.remove("is-open");
//                     content.style.maxHeight = "0px";
//                 } else {
//                     item.classList.add("is-open");
//                     content.style.maxHeight = content.scrollHeight + "px";
//                 }
//             });
//         }
//     });

//     // --- TOAST NOTIFICATION HELPER ---
//     function showToast(message, type = "success", duration = 4200) {
//         let container = document.getElementById("toastContainer");
//         if (!container) {
//             container = document.createElement("div");
//             container.id = "toastContainer";
//             container.className = "toast-container";
//             container.setAttribute("aria-live", "polite");
//             container.setAttribute("aria-atomic", "true");
//             document.body.appendChild(container);
//         }

//         const toast = document.createElement("div");
//         toast.className = `toast-item toast-${type}`;
//         toast.setAttribute("role", "status");

//         const iconClass = type === "success" ? "fa-solid fa-circle-check" : "fa-solid fa-circle-exclamation";

//         toast.innerHTML = `
//             <i class="${iconClass} toast-icon" aria-hidden="true"></i>
//             <span class="toast-message"></span>
//             <button type="button" class="toast-close" aria-label="Dismiss notification">&times;</button>
//         `;
//         toast.querySelector(".toast-message").textContent = message;

//         const removeToast = () => {
//             toast.classList.remove("is-visible");
//             setTimeout(() => toast.remove(), 280);
//         };

//         toast.querySelector(".toast-close").addEventListener("click", removeToast);
//         container.appendChild(toast);

//         requestAnimationFrame(() => toast.classList.add("is-visible"));
//         if (duration > 0) setTimeout(removeToast, duration);
//     }

//     function setFormSubmitting(form, isSubmitting, loadingText = "Sending...") {
//         const submitBtn = form ? form.querySelector('button[type="submit"]') : null;
//         if (!submitBtn) return;

//         if (!submitBtn.dataset.defaultText) {
//             submitBtn.dataset.defaultText = submitBtn.textContent.trim();
//         }

//         submitBtn.disabled = isSubmitting;
//         if (isSubmitting) {
//             submitBtn.innerHTML = `<span class="btn-spinner" aria-hidden="true"></span><span>${loadingText}</span>`;
//         } else {
//             submitBtn.textContent = submitBtn.dataset.defaultText;
//         }
//     }

//     // --- 7. CONTACT FORM MODAL CONTROLLER ---
//     const contactModal = document.getElementById("contactModal");
//     const closeFormBtn = document.getElementById("modalCloseBtn");
//     const contactForm = document.getElementById("contactForm");

//     function bindModalTriggers() {
//         document.querySelectorAll(".contact-trigger").forEach((trigger) => {
//             if (trigger.dataset.contactBound) return;
//             trigger.dataset.contactBound = "true";
//             trigger.addEventListener("click", function (event) {
//                 event.preventDefault();
//                 event.stopPropagation();
//                 if (contactModal) {
//                     contactModal.classList.add("is-active");
//                     document.body.style.overflow = "hidden";
//                 }
//             });
//         });
//     }

//     bindModalTriggers();

//     if (closeFormBtn) {
//         closeFormBtn.addEventListener("click", function () {
//             contactModal.classList.remove("is-active");
//             document.body.style.overflow = "initial";
//         });
//     }

//     document.addEventListener("click", function (event) {
//         if (contactModal && contactModal.classList.contains("is-active")) {
//             if (!contactModal.querySelector(".modal-window").contains(event.target)) {
//                 contactModal.classList.remove("is-active");
//                 document.body.style.overflow = "initial";
//             }
//         }
//     });

//     if (contactForm) {
//         contactForm.addEventListener("submit", async function (event) {
//             event.preventDefault();

//             const serviceSelect = document.getElementById("formService");
//             const selectedOption = serviceSelect.options[serviceSelect.selectedIndex];

//             const payload = {
//                 name: document.getElementById("formName").value.trim(),
//                 email: document.getElementById("formEmail").value.trim(),
//                 phone: document.getElementById("formPhone").value.trim(),
//                 service: serviceSelect.value,
//                 serviceText: selectedOption ? selectedOption.text.trim() : serviceSelect.value
//             };

//             setFormSubmitting(contactForm, true, "Sending Request...");

//             try {
//                 const response = await fetch(`${API_BASE_URL}/api/contact`, {
//                     method: "POST",
//                     headers: { "Content-Type": "application/json" },
//                     body: JSON.stringify(payload)
//                 });

//                 const result = await response.json().catch(() => ({}));

//                 if (!response.ok || !result.ok) {
//                     showToast(result.message || "Unable to send your request. Please try again.", "error");
//                     return;
//                 }

//                 showToast(`Thank you, ${payload.name}! Your request for ${payload.serviceText} has been sent.`, "success");
//                 contactForm.reset();
//                 contactModal.classList.remove("is-active");
//                 document.body.style.overflow = "initial";
//             } catch (error) {
//                 console.error("Contact form network error:", error);
//                 showToast("Could not reach the server. Please check your connection and try again.", "error");
//             } finally {
//                 setFormSubmitting(contactForm, false);
//             }
//         });
//     }

//     // --- 8. SUPPORT MODAL CONTROLLER ---
//     const supportModal = document.getElementById("supportModal");
//     const closeSupportBtn = document.getElementById("supportModalCloseBtn");
//     const supportForm = document.getElementById("supportForm");
//     const supportTriggers = document.querySelectorAll(".support-trigger");

//     function closeSupportModal() {
//         if (!supportModal) return;
//         supportModal.classList.remove("is-active");
//         supportModal.setAttribute("aria-hidden", "true");
//         document.body.style.overflow = "initial";
//     }

//     supportTriggers.forEach((trigger) => {
//         trigger.addEventListener("click", function (event) {
//             event.preventDefault();
//             event.stopPropagation();

//             if (contactModal && contactModal.classList.contains("is-active")) {
//                 contactModal.classList.remove("is-active");
//             }

//             if (supportModal) {
//                 supportModal.classList.add("is-active");
//                 supportModal.setAttribute("aria-hidden", "false");
//                 document.body.style.overflow = "hidden";
//             }
//         });
//     });

//     if (closeSupportBtn) {
//         closeSupportBtn.addEventListener("click", closeSupportModal);
//     }

//     document.addEventListener("click", function (event) {
//         if (supportModal && supportModal.classList.contains("is-active")) {
//             if (!supportModal.querySelector(".modal-window").contains(event.target)) {
//                 closeSupportModal();
//             }
//         }
//     });

//     document.addEventListener("keydown", function (event) {
//         if (event.key === "Escape" && supportModal && supportModal.classList.contains("is-active")) {
//             closeSupportModal();
//         }
//     });

//     if (supportForm) {
//         supportForm.addEventListener("submit", async function (event) {
//             event.preventDefault();

//             const supportData = {
//                 name: document.getElementById("supportName").value.trim(),
//                 email: document.getElementById("supportEmail").value.trim(),
//                 message: document.getElementById("supportMessage").value.trim()
//             };

//             setFormSubmitting(supportForm, true, "Sending Message...");

//             try {
//                 const response = await fetch(`${API_BASE_URL}/api/support`, {
//                     method: "POST",
//                     headers: { "Content-Type": "application/json" },
//                     body: JSON.stringify(supportData)
//                 });

//                 const result = await response.json().catch(() => ({}));

//                 if (!response.ok || !result.ok) {
//                     showToast(result.message || "Unable to send your support message. Please try again.", "error");
//                     return;
//                 }

//                 showToast(`Thank you, ${supportData.name}! Your support message has been sent to our team.`, "success");
//                 supportForm.reset();
//                 closeSupportModal();
//             } catch (error) {
//                 console.error("Support form network error:", error);
//                 showToast("Could not reach the server. Please check your connection and try again.", "error");
//             } finally {
//                 setFormSubmitting(supportForm, false);
//             }
//         });
//     }

//     // --- 9. LEGAL MODAL & SIDE-BY-SIDE TAB SWITCHER ---
//     const legalModal = document.getElementById("legalModal");
//     const closeLegalBtn = document.getElementById("legalModalCloseBtn");
//     const legalTriggers = document.querySelectorAll(".legal-trigger");
//     const legalTabs = document.querySelectorAll(".legal-tab");
//     const legalPanels = document.querySelectorAll(".legal-panel");
//     const legalPanelsContainer = document.querySelector(".legal-panels");

//     function switchLegalTab(tabName) {
//         const selectedTab = tabName === "privacy" ? "privacy" : "terms";

//         legalTabs.forEach((tab) => {
//             const isMatch = tab.getAttribute("data-tab") === selectedTab;
//             tab.classList.toggle("is-active", isMatch);
//             tab.setAttribute("aria-selected", String(isMatch));
//         });

//         legalPanels.forEach((panel) => {
//             const isMatch = panel.id === (selectedTab === "privacy" ? "panelPrivacy" : "panelTerms");
//             panel.classList.toggle("is-active", isMatch);
//         });

//         if (legalPanelsContainer) {
//             legalPanelsContainer.scrollTop = 0;
//         }
//     }

//     function openLegalModal(initialTab) {
//         if (!legalModal) return;

//         if (contactModal && contactModal.classList.contains("is-active")) {
//             contactModal.classList.remove("is-active");
//         }
//         if (supportModal && supportModal.classList.contains("is-active")) {
//             supportModal.classList.remove("is-active");
//             supportModal.setAttribute("aria-hidden", "true");
//         }

//         switchLegalTab(initialTab);
//         legalModal.classList.add("is-active");
//         legalModal.setAttribute("aria-hidden", "false");
//         document.body.style.overflow = "hidden";
//     }

//     function closeLegalModal() {
//         if (!legalModal) return;
//         legalModal.classList.remove("is-active");
//         legalModal.setAttribute("aria-hidden", "true");
//         document.body.style.overflow = "initial";
//     }

//     legalTriggers.forEach((trigger) => {
//         trigger.addEventListener("click", function (event) {
//             event.preventDefault();
//             event.stopPropagation();
//             const targetTab = this.getAttribute("data-legal-tab") || "terms";
//             openLegalModal(targetTab);
//         });
//     });

//     legalTabs.forEach((tab) => {
//         tab.addEventListener("click", function () {
//             const targetTab = this.getAttribute("data-tab") || "terms";
//             switchLegalTab(targetTab);
//         });
//     });

//     if (closeLegalBtn) {
//         closeLegalBtn.addEventListener("click", closeLegalModal);
//     }

//     document.addEventListener("click", function (event) {
//         if (legalModal && legalModal.classList.contains("is-active")) {
//             if (!legalModal.querySelector(".modal-window").contains(event.target)) {
//                 closeLegalModal();
//             }
//         }
//     });

//     document.addEventListener("keydown", function (event) {
//         if (event.key === "Escape" && legalModal && legalModal.classList.contains("is-active")) {
//             closeLegalModal();
//         }
//     });

//     // --- PUBLIC REVIEW MODAL CONTROLLER ---
//    const reviewModal = document.getElementById("reviewModal");
//     const openReviewModalBtn = document.getElementById("openReviewModalBtn");
//     const closeReviewModalBtn = document.getElementById("reviewModalCloseBtn");
//     const publicReviewForm = document.getElementById("publicReviewForm");

//     function openReviewModal() {
//         if (!reviewModal) return;
//         reviewModal.classList.add("is-active");
//         reviewModal.style.display = "flex";
//         reviewModal.setAttribute("aria-hidden", "false");
//         document.body.style.overflow = "hidden";
//     }

//     function closeReviewModal() {
//         if (!reviewModal) return;
//         reviewModal.classList.remove("is-active");
//         reviewModal.style.display = "";
//         reviewModal.setAttribute("aria-hidden", "true");
//         document.body.style.overflow = "initial";
//     }

//     if (openReviewModalBtn) {
//         openReviewModalBtn.addEventListener("click", function (event) {
//             event.preventDefault();
//             openReviewModal();
//         });
//     }

//     if (closeReviewModalBtn) {
//         closeReviewModalBtn.addEventListener("click", closeReviewModal);
//     }

//     if (reviewModal) {
//         reviewModal.addEventListener("click", function (event) {
//             const modalWindow = reviewModal.querySelector(".modal-window");
//             if (modalWindow && !modalWindow.contains(event.target)) {
//                 closeReviewModal();
//             }
//         });
//     }

//     document.addEventListener("keydown", function (event) {
//         if (event.key === "Escape" && reviewModal && reviewModal.classList.contains("is-active")) {
//             closeReviewModal();
//         }
//     });

//     publicReviewForm?.addEventListener("submit", async (event) => {
//         event.preventDefault();

//         const avatarInput = document.getElementById("pubRevAvatar");
//         const avatarFile = avatarInput?.files?.[0];
//         if (!avatarFile) {
//             showToast("Please choose an image for your review.", "error");
//             return;
//         }

//         const formData = new FormData();
//         formData.append("authorName", document.getElementById("pubRevName").value.trim());
//         formData.append("authorRole", document.getElementById("pubRevRole").value.trim());
//         formData.append("quote", document.getElementById("pubRevQuote").value.trim());
//         formData.append("avatar", avatarFile);

//         setFormSubmitting(publicReviewForm, true, "Submitting Review...");

//         try {
//             const response = await fetch(`${API_BASE_URL}/api/reviews`, {
//                 method: "POST",
//                 body: formData
//             });

//             const result = await response.json().catch(() => ({}));

//             if (!response.ok || !result.ok) {
//                 showToast(result.message || "Could not submit your review.", "error");
//                 return;
//             }

//             showToast(
//                 result.message || "Thank you! Your review has been sent to the admin team.",
//                 "success"
//             );
//             publicReviewForm.reset();
//             closeReviewModal();
//         } catch (err) {
//             console.error("Public review submit error:", err);
//             showToast("Could not reach the server. Please try again.", "error");
//         } finally {
//             setFormSubmitting(publicReviewForm, false);
//         }
//     });
// });