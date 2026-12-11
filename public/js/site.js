// =====================================================
// MANUFA shared behaviour, loaded on every page:
//   - one consistent navigation bar (changes with login/role)
//   - friendly pop-up notifications instead of alert() boxes
// =====================================================

(function () {

    "use strict";

    var TOKEN_KEY = "manfaToken";
    var USER_KEY = "manufaCurrentUser";
    var FLASH_KEY = "manfaFlash";

    function getUser() {
        try {
            return JSON.parse(localStorage.getItem(USER_KEY));
        } catch (error) {
            return null;
        }
    }


    /* =========================
       NOTIFICATIONS
    ========================= */

    function guessType(message) {
        return /please|could not|couldn't|incorrect|invalid|already|too large|larger than|not allowed|expired|wrong|failed|maximum|must|error|something went|not found/i
            .test(message) ? "error" : "success";
    }

    function showToast(message, type) {

        var root = document.getElementById("toast-root");

        if (!root) {
            root = document.createElement("div");
            root.id = "toast-root";
            document.body.appendChild(root);
        }

        var toast = document.createElement("div");
        toast.className = "toast toast-" + (type || "success");
        toast.setAttribute("role", "status");
        toast.textContent = message;

        function dismiss() {
            toast.classList.add("leaving");
            setTimeout(function () { toast.remove(); }, 260);
        }

        toast.addEventListener("click", dismiss);
        root.appendChild(toast);
        setTimeout(dismiss, 4500);
    }

    // Every existing alert("...") in the site now shows as a pop-up note
    window.alert = function (message) {
        message = String(message);
        showToast(message, guessType(message));
    };

    window.showToast = showToast;

    // For messages that must survive a page change (e.g. "Profile saved")
    window.flash = function (message, type) {
        try {
            sessionStorage.setItem(
                FLASH_KEY,
                JSON.stringify({ message: message, type: type || guessType(message) })
            );
        } catch (error) { /* storage unavailable */ }
    };

    function showPendingFlash() {
        try {
            var raw = sessionStorage.getItem(FLASH_KEY);
            if (!raw) return;
            sessionStorage.removeItem(FLASH_KEY);
            var data = JSON.parse(raw);
            showToast(data.message, data.type);
        } catch (error) { /* ignore */ }
    }


    /* =========================
       NAVIGATION
    ========================= */

    var user = getUser();
    var file = location.pathname.split("/").pop() || "index.html";
    var token = localStorage.getItem(TOKEN_KEY);
    // The landing page is always the public welcome page, with Login / Join.
    // A saved session is still available for protected pages until the user logs out.
    var role = file === "index.html" ? null : (user && token ? user.accountType : null);

    var publicPages = ["index.html", "login.html", "signup.html"];
    var brandOnlyPages = ["brand-dashboard.html", "brand-profile.html", "saved.html"];
    var manufacturerOnlyPages = ["manufacturer-dashboard.html", "manufacturer-profile.html", "manufacturer-products.html"];
    var protectedPages = ["marketplace.html", "product.html", "brand-dashboard.html", "brand-profile.html", "saved.html", "messages.html", "manufacturer-dashboard.html", "manufacturer-profile.html", "manufacturer-products.html", "manufacturer-messages.html", "requests.html", "request-details.html", "contact.html"];

    // Block direct navigation to app pages unless a session exists.
    // Role checks keep brands and manufacturers in their own workspaces.
    if (!publicPages.includes(file)) {
        if (protectedPages.includes(file) && !token) {
            location.replace("login.html?next=" + encodeURIComponent(file + location.search));
        } else if (brandOnlyPages.includes(file) && user && user.accountType !== "brand") {
            location.replace("manufacturer-dashboard.html");
        } else if (manufacturerOnlyPages.includes(file) && user && user.accountType !== "manufacturer") {
            location.replace("brand-dashboard.html");
        } else if (file === "messages.html" && user && !["brand", "manufacturer"].includes(user.accountType)) {
            location.replace("login.html");
        } else if (file === "marketplace.html" && user && user.accountType === "manufacturer") {
            location.replace("manufacturer-dashboard.html");
        }
    }

    var NAV = {
        brand: {
            home: "brand-dashboard.html",
            links: [
                { label: "Dashboard", href: "brand-dashboard.html", match: ["brand-dashboard.html"] },
                { label: "Find Manufacturers", href: "marketplace.html", match: ["marketplace.html", "manufacturer.html", "product.html"] },
                { label: "Messages", href: "messages.html", match: ["messages.html"], badge: true },
                { label: "Saved", href: "saved.html", match: ["saved.html"] }
            ],
            actions: [{ label: "Edit Profile", href: "brand-profile.html" }]
        },
        manufacturer: {
            home: "manufacturer-dashboard.html",
            links: [
                { label: "Dashboard", href: "manufacturer-dashboard.html", match: ["manufacturer-dashboard.html"] },
                { label: "My Products", href: "manufacturer-products.html", match: ["manufacturer-products.html"] },
                { label: "Messages", href: "messages.html", match: ["messages.html", "manufacturer-messages.html"], badge: true },
                { label: "Public Page", href: "manufacturer.html", match: ["manufacturer.html", "product.html"] }
            ],
            actions: [{ label: "Edit Profile", href: "manufacturer-profile.html" }]
        },
        guest: {
            home: "index.html",
            links: [
                { label: "Home", href: "index.html", match: ["index.html", ""] },
                { label: "Manufacturers", href: "marketplace.html", match: ["marketplace.html", "manufacturer.html", "product.html"] }
            ],
            actions: []
        }
    };

    function element(tag, className, text) {
        var node = document.createElement(tag);
        if (className) node.className = className;
        if (text) node.textContent = text;
        return node;
    }

    function buildHeader() {

        var config = NAV[role] || NAV.guest;

        var header = element("header", "site-header");

        var logo = element("a", "site-logo");
        logo.href = config.home;
        logo.appendChild(element("span", "", "M"));
        logo.appendChild(document.createTextNode(" MANUFA"));
        header.appendChild(logo);

        var toggle = element("button", "site-toggle", "☰");
        toggle.type = "button";
        toggle.setAttribute("aria-label", "Open menu");
        function closeMenu() {
            header.classList.remove("open");
            toggle.setAttribute("aria-expanded", "false");
        }

        toggle.addEventListener("click", function (event) {
            event.stopPropagation();
            var open = header.classList.toggle("open");
            toggle.setAttribute("aria-expanded", open ? "true" : "false");
            toggle.setAttribute("aria-label", open ? "Menu open" : "Open menu");
        });

        // On mobile, tapping outside the menu or scrolling closes it.
        document.addEventListener("click", function (event) {
            if (header.classList.contains("open") && !header.contains(event.target)) {
                closeMenu();
            }
        });
        document.addEventListener("touchstart", function (event) {
            if (header.classList.contains("open") && !header.contains(event.target)) {
                closeMenu();
            }
        }, { passive: true });
        window.addEventListener("scroll", function () {
            if (header.classList.contains("open")) closeMenu();
        }, { passive: true });

        header.appendChild(toggle);

        var overlay = element("button", "site-nav-overlay");
        overlay.type = "button";
        overlay.setAttribute("aria-label", "Close navigation");
        overlay.addEventListener("click", closeMenu);
        header._manufaOverlay = overlay;

        var nav = element("nav", "site-nav");
        nav.setAttribute("aria-label", "Main navigation");

        var drawerHead = element("div", "site-nav-head");
        drawerHead.appendChild(element("strong", "site-nav-title", "MANUFA"));
        var closeButton = element("button", "site-nav-close", "×");
        closeButton.type = "button";
        closeButton.setAttribute("aria-label", "Close menu");
        closeButton.addEventListener("click", closeMenu);
        drawerHead.appendChild(closeButton);
        nav.appendChild(drawerHead);

        config.links.forEach(function (item) {

            var link = element("a", "", item.label);
            link.href = item.href;

            if (item.match.indexOf(file) !== -1) {
                link.classList.add("active");
            }

            if (item.badge) {
                var badge = element("span", "nav-badge", "0");
                badge.id = "nav-unread-badge";
                badge.hidden = true;
                link.appendChild(badge);
            }

            link.addEventListener("click", closeMenu);
            nav.appendChild(link);
        });

        var actions = element("div", "site-actions");

        if (role) {

            config.actions.forEach(function (item) {
                var link = element("a", "site-btn", item.label);
                link.href = item.href;
                link.addEventListener("click", closeMenu);
                actions.appendChild(link);
            });

            var logout = element("button", "site-btn", "Log out");
            logout.type = "button";
            logout.addEventListener("click", function () {
                localStorage.removeItem(TOKEN_KEY);
                localStorage.removeItem(USER_KEY);
                flash("You have been logged out.", "success");
                window.location.href = "index.html";
            });
            actions.appendChild(logout);

        } else {

            var login = element("a", "site-btn", "Log in");
            login.href = "login.html";
            var join = element("a", "site-btn site-btn-primary", "Join");
            join.href = "signup.html";
            actions.appendChild(login);
            actions.appendChild(join);
        }

        nav.appendChild(actions);
        header.appendChild(nav);

        return header;
    }

    function installHeader() {

        // Login and signup pages keep their own simple layout
        if (file === "login.html" || file === "signup.html") return;

        var header = buildHeader();
        var old = document.querySelector(
            "header.navbar, header.marketplace-header, header.manufacturer-header, body > header"
        );

        if (old) {
            old.replaceWith(header);
        } else {
            document.body.insertBefore(header, document.body.firstChild);
        }
        if (header._manufaOverlay) document.body.appendChild(header._manufaOverlay);
    }


    /* =========================
       UNREAD MESSAGES BADGE
    ========================= */

    window.refreshNavBadge = function () {

        var badge = document.getElementById("nav-unread-badge");
        var token = localStorage.getItem(TOKEN_KEY);

        if (!badge || !token) return;

        fetch(API_BASE_URL + "/api/dashboard", { headers: { Authorization: "Bearer " + token } })
            .then(function (response) {
                if (response.status === 401) {
                    localStorage.removeItem(TOKEN_KEY);
                    localStorage.removeItem(USER_KEY);
                    return null;
                }
                return response.ok ? response.json() : null;
            })
            .then(function (data) {
                if (!data) return;
                badge.textContent = data.unread;
                badge.hidden = !data.unread;
            })
            .catch(function () { /* offline: leave as is */ });
    };


    /* =========================
       START
    ========================= */

    function start() {
        installHeader();
        showPendingFlash();
        refreshNavBadge();
        setInterval(refreshNavBadge, 20000);
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", start);
    } else {
        start();
    }

})();
