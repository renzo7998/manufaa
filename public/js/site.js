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

    function notificationPreferences() {
        try { return Object.assign({ messages: true, sound: true, vibration: true }, JSON.parse(localStorage.getItem("manufaNotificationPreferences") || "{}")); }
        catch (error) { return { messages: true, sound: true, vibration: true }; }
    }

    function saveNotificationPreferences(prefs) {
        try { localStorage.setItem("manufaNotificationPreferences", JSON.stringify(prefs)); } catch (error) { /* browser storage unavailable */ }
    }

    function installNotificationSettings() {
        if (!role || !user || file !== "messages.html") return;
        var host = document.querySelector(".conversation-filters");
        if (!host || host.querySelector(".site-notification-settings")) return;
        var prefs = notificationPreferences();
        var details = element("details", "site-notification-settings");
        var summary = document.createElement("summary");
        summary.setAttribute("aria-label", "Message notification settings");
        summary.title = "Message notification settings";
        summary.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.09a2 2 0 0 1 1 1.72v.5a2 2 0 0 1-1 1.74l-.15.08a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.38a2 2 0 0 0-.73-2.73l-.15-.09a2 2 0 0 1-1-1.72v-.5a2 2 0 0 1 1-1.74l.15-.08a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2Z"/><circle cx="12" cy="12" r="3"/></svg>';
        details.appendChild(summary);
        var popover = element("div", "site-notification-popover");
        [["messages", "Message notifications"], ["sound", "Sound"], ["vibration", "Vibration"]].forEach(function (item) {
            var label = element("label", "site-notification-option");
            var checkbox = document.createElement("input");
            checkbox.type = "checkbox"; checkbox.checked = !!prefs[item[0]];
            checkbox.addEventListener("change", function () { prefs[item[0]] = checkbox.checked; saveNotificationPreferences(prefs); });
            label.append(checkbox, document.createTextNode(item[1])); popover.appendChild(label);
        });
        var permissionButton = element("button", "site-notification-permission", "Enable browser notifications");
        permissionButton.type = "button";
        permissionButton.addEventListener("click", async function () {
            if (!("Notification" in window)) { permissionButton.textContent = "Browser notifications unavailable"; return; }
            if (Notification.permission === "denied") { permissionButton.textContent = "Allowed in browser settings"; return; }
            try {
                var permission = Notification.permission === "granted" ? "granted" : await Notification.requestPermission();
                permissionButton.textContent = permission === "granted" ? "Browser notifications enabled" : "Permission not granted";
            } catch (error) { permissionButton.textContent = "In-app notifications remain on"; }
        });
        popover.appendChild(permissionButton);
        details.appendChild(popover);
        details.addEventListener("click", function (event) { event.stopPropagation(); });
        document.addEventListener("click", function (event) { if (!details.contains(event.target)) details.open = false; });
        document.addEventListener("keydown", function (event) {
            if (event.key === "Escape" && details.open) { details.open = false; summary.focus(); }
        });
        host.appendChild(details);
    }

    function connectMessageNotifications() {
        if (!role || !user || !token || !["brand", "manufacturer"].includes(user.accountType)) return;
        var backend = location.hostname === "localhost" || location.hostname === "127.0.0.1" ? "http://localhost:3000" : "https://manufa-backend.onrender.com";
        function attach() {
            if (typeof window.io !== "function") { if (window.MANUFA_SOCKET_READY_RESOLVE) window.MANUFA_SOCKET_READY_RESOLVE(null); return null; }
            var socket = window.MANUFA_SOCKET;
            if (!socket) {
                socket = window.io(backend, { auth: { token: token } });
                window.MANUFA_SOCKET = socket;
            }
            if (socket.__manufaNotificationListener) { if (window.MANUFA_SOCKET_READY_RESOLVE) window.MANUFA_SOCKET_READY_RESOLVE(socket); return socket; }
            socket.__manufaNotificationListener = true;
            var audioContext = null;
            var audioUnlocked = false;
            document.addEventListener("pointerdown", function unlockAudio() {
                var Audio = window.AudioContext || window.webkitAudioContext;
                if (Audio && !audioContext) { try { audioContext = new Audio(); } catch (error) {} }
                if (audioContext && audioContext.state === "suspended") audioContext.resume().then(function () { audioUnlocked = true; }).catch(function () {});
                else if (audioContext) audioUnlocked = true;
            }, { once: true, passive: true });
            function playSound() {
                if (!audioContext || !audioUnlocked || audioContext.state !== "running") return;
                try {
                    var oscillator = audioContext.createOscillator();
                    var gain = audioContext.createGain();
                    var now = audioContext.currentTime;
                    oscillator.type = "sine"; oscillator.frequency.setValueAtTime(660, now); oscillator.frequency.setValueAtTime(820, now + .11);
                    gain.gain.setValueAtTime(.0001, now); gain.gain.exponentialRampToValueAtTime(.045, now + .015); gain.gain.exponentialRampToValueAtTime(.0001, now + .25);
                    oscillator.connect(gain); gain.connect(audioContext.destination); oscillator.start(now); oscillator.stop(now + .26);
                } catch (error) { /* audio is optional */ }
            }
            function notificationAlreadyShown(id) {
                try {
                    var saved = JSON.parse(localStorage.getItem("manufaNotifiedMessageIds") || "[]");
                    if (saved.includes(String(id))) return true;
                    saved.push(String(id)); localStorage.setItem("manufaNotifiedMessageIds", JSON.stringify(saved.slice(-80)));
                } catch (error) { return false; }
                return false;
            }
            function showPopup(message, senderName, preview, senderImage) {
                var root = document.getElementById("manufa-message-notifications");
                if (!root) { root = element("div", "manufa-message-notifications"); root.id = "manufa-message-notifications"; root.setAttribute("aria-live", "polite"); document.body.appendChild(root); }
                var link = element("a", "manufa-message-popup");
                link.href = "messages.html?open=" + encodeURIComponent(message.conversationId);
                var avatar = senderImage ? document.createElement("img") : element("span", "manufa-message-avatar", String(senderName || "M").split(/\s+/).map(function (part) { return part[0] || ""; }).slice(0, 2).join("").toUpperCase());
                if (senderImage) { avatar.className = "manufa-message-avatar"; avatar.src = senderImage; avatar.alt = ""; avatar.onerror = function () { avatar.remove(); }; }
                var copy = element("span", "manufa-message-copy");
                copy.appendChild(element("strong", "", senderName || "New message"));
                copy.appendChild(element("span", "", preview || "You received a new message."));
                copy.appendChild(element("small", "", "New message · Open conversation"));
                var dismiss = element("button", "manufa-message-dismiss", "×"); dismiss.type = "button"; dismiss.setAttribute("aria-label", "Dismiss notification");
                dismiss.addEventListener("click", function (event) { event.preventDefault(); event.stopPropagation(); link.remove(); });
                link.append(avatar, copy, dismiss); root.appendChild(link);
                window.setTimeout(function () { link.remove(); }, 6500);
            }
            socket.on("message", function (message) {
                if (!message || !message.id || Number(message.senderId) === Number(user.id)) return;
                if (notificationAlreadyShown(message.id)) return;
                if (file === "messages.html" && !document.hidden && Number(window.MANUFA_ACTIVE_CONVERSATION_ID) === Number(message.conversationId)) return;
                var prefs = notificationPreferences();
                if (!prefs.messages) return;
                var senderName = message.notification?.senderName || "MANUFA member";
                var preview = message.notification?.preview || (message.imageUrl ? "Sent a photo" : message.text || "You received a new message.");
                if (prefs.sound) playSound();
                if (prefs.vibration && typeof navigator.vibrate === "function") { try { navigator.vibrate([35, 35, 35]); } catch (error) {} }
                if (document.hidden && "Notification" in window && Notification.permission === "granted") {
                    try {
                        var nativeNotice = new Notification("New message from " + senderName, { body: preview.slice(0, 140), icon: message.notification?.senderImage || undefined, tag: "manufa-message-" + message.id, renotify: false });
                        nativeNotice.onclick = function () { window.focus(); location.href = "messages.html?open=" + encodeURIComponent(message.conversationId); nativeNotice.close(); };
                    } catch (error) { showPopup(message, senderName, preview, message.notification?.senderImage || ""); }
                } else if (!document.hidden) showPopup(message, senderName, preview, message.notification?.senderImage || "");
            });
            if (window.MANUFA_SOCKET_READY_RESOLVE) window.MANUFA_SOCKET_READY_RESOLVE(socket);
            return socket;
        }
        if (window.MANUFA_SOCKET || typeof window.io === "function") { window.MANUFA_SOCKET_READY = Promise.resolve(attach()); return; }
        if (document.querySelector("script[data-manufa-socket-client]")) return;
        window.MANUFA_SOCKET_READY = new Promise(function (resolve) { window.MANUFA_SOCKET_READY_RESOLVE = resolve; });
        var script = document.createElement("script");
        script.src = backend + "/socket.io/socket.io.js"; script.async = true; script.dataset.manufaSocketClient = "true";
        script.onload = attach; script.onerror = function () { if (window.MANUFA_SOCKET_READY_RESOLVE) window.MANUFA_SOCKET_READY_RESOLVE(null); };
        document.head.appendChild(script);
    }


    /* =========================
       NAVIGATION
    ========================= */

    var user = getUser();
    var file = location.pathname.split("/").pop() || "index.html";
    // Cloudflare Pages may serve the same HTML page from an extensionless route.
    if (file && !file.includes(".")) file += ".html";
    var token = localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_KEY);
    // The existing homepage is shared by guests, brands and manufacturers.
    var role = user && token && ["brand", "manufacturer"].includes(user.accountType)
        ? user.accountType
        : null;

    var publicPages = ["index.html", "login.html", "signup.html"];
    var brandOnlyPages = ["brand-dashboard.html", "brand-profile.html"];
    var manufacturerOnlyPages = ["manufacturer-dashboard.html", "manufacturer-profile.html", "manufacturer-products.html", "manufacturer-plans.html"];
    var protectedPages = ["marketplace.html", "product.html", "brand-dashboard.html", "brand-profile.html", "saved.html", "messages.html", "manufacturer-dashboard.html", "manufacturer-profile.html", "manufacturer-products.html", "manufacturer-plans.html", "manufacturer-messages.html", "requests.html", "request-details.html", "contact.html"];

    // Block direct navigation to app pages unless a session exists.
    // Role checks keep brands and manufacturers in their own workspaces.
    if (!publicPages.includes(file)) {
        if (protectedPages.includes(file) && !token) {
            location.replace("login.html?next=" + encodeURIComponent(file + location.search));
        } else if (brandOnlyPages.includes(file) && user && user.accountType !== "brand") {
            location.replace("index.html");
        } else if (manufacturerOnlyPages.includes(file) && user && user.accountType !== "manufacturer") {
            location.replace("index.html");
        } else if (file === "messages.html" && user && !["brand", "manufacturer"].includes(user.accountType)) {
            location.replace("login.html");
        }
    }

    var NAV = {
        brand: {
            home: "index.html",
            links: [
                { label: "Home", href: "index.html", match: ["index.html", ""] },
                { label: "Find Manufacturers", href: "marketplace.html", match: ["marketplace.html", "manufacturer.html", "product.html"] },
                { label: "Messages", href: "messages.html", match: ["messages.html"], badge: true },
                { label: "Saved", href: "saved.html", match: ["saved.html"] }
            ],
            actions: [{ label: "Edit Profile", href: "brand-profile.html" }]
        },
        manufacturer: {
            home: "index.html",
            links: [
                { label: "Home", href: "index.html", match: ["index.html", "", "manufacturer-dashboard.html"] },
                { label: "My Products", href: "manufacturer-products.html", match: ["manufacturer-products.html"] },
                { label: "Messages", href: "messages.html", match: ["messages.html", "manufacturer-messages.html"], badge: true },
                { label: "Public Page", href: "manufacturer-profile.html", match: ["manufacturer.html"], manufacturerPublic: true },
                { label: "Saved", href: "saved.html", match: ["saved.html"] },
                { label: "Plans & Verification", href: "manufacturer-plans.html", match: ["manufacturer-plans.html"], navSection: "ACCOUNT", icon: "verified" }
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

    function brandSymbol() {
        var svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
        svg.setAttribute("viewBox", "0 0 100 100");
        svg.setAttribute("aria-hidden", "true");
        svg.classList.add("brand-symbol");
        var path = document.createElementNS("http://www.w3.org/2000/svg", "path");
        path.setAttribute("d", "M0 0L43 19L50 31L57 19L100 0V100L57 78L50 68L43 78L0 100Z");
        svg.appendChild(path);
        return svg;
    }

    function appendNavContent(link, item) {
        if (item.icon === "verified") {
            var icon = element("span", "site-nav-link-icon");
            icon.setAttribute("aria-hidden", "true");
            icon.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3 19 6v5c0 4.4-2.8 7.8-7 10-4.2-2.2-7-5.6-7-10V6l7-3Z"/><path d="m9 12 2 2 4-4"/></svg>';
            link.appendChild(icon);
        }
        link.appendChild(document.createTextNode(item.label));
    }

    function buildHeader() {

        var config = NAV[role] || NAV.guest;

        var header = element("header", "site-header");

       var brandRow = element("div", "site-brand-row");

var logo = element("a", "site-logo");
logo.href = config.home;
logo.appendChild(brandSymbol());
logo.appendChild(document.createTextNode(" MANUFA"));
brandRow.appendChild(logo);

if (role && user && user.name) {
    var topGreeting = element("span", "site-greeting site-top-greeting", "Welcome back, ");
    topGreeting.appendChild(element("strong", "site-greeting-name", user.name));
    brandRow.appendChild(topGreeting);
}

header.appendChild(brandRow);

        var toggle = element("button", "site-toggle");
        toggle.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18M3 12h18M3 18h18"/></svg>';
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

var drawerBrand = element("div", "site-drawer-brand");
drawerBrand.appendChild(element("strong", "site-nav-title", "MANUFA"));

if (role && user && user.name) {
    var drawerGreeting = element("span", "site-greeting site-drawer-greeting", "Welcome back, ");
    drawerGreeting.appendChild(element("strong", "site-greeting-name", user.name));
    drawerBrand.appendChild(drawerGreeting);
}

drawerHead.appendChild(drawerBrand);

var closeButton = element("button", "site-nav-close", "×");
closeButton.type = "button";
closeButton.setAttribute("aria-label", "Close menu");
closeButton.addEventListener("click", closeMenu);
drawerHead.appendChild(closeButton);

nav.appendChild(drawerHead);


        config.links.forEach(function (item) {
            if (item.navSection) nav.appendChild(element("div", "site-nav-section", item.navSection));
            var link = element("a", "", "");
            appendNavContent(link, item);
            link.href = item.href;
            if (item.manufacturerPublic) link.classList.add("site-public-page-link");

            if (item.match.indexOf(file) !== -1) {
                link.classList.add("active");
                link.setAttribute("aria-current", "page");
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
                if (item.href === file) {
                    link.classList.add("active");
                    link.setAttribute("aria-current", "page");
                }
                link.addEventListener("click", closeMenu);
                actions.appendChild(link);
            });

            var logout = element("button", "site-btn", "Log out");
            logout.type = "button";
            logout.addEventListener("click", function () {
                if (typeof clearSession === "function") {
                    clearSession();
                } else {
                    localStorage.removeItem(TOKEN_KEY);
                    sessionStorage.removeItem(TOKEN_KEY);
                    localStorage.removeItem(USER_KEY);
                }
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

        // Keep the original homepage header and content, updating only its navigation
        // and account actions for authenticated visitors.
        if (file === "index.html" || file === "") {
            installHomeNavigation();
            return;
        }

        var header = buildHeader();
        var old = document.querySelector(
            "header.navbar, header.marketplace-header, header.manufacturer-header, body > header"
        );

        if (old) {
            old.replaceWith(header);
        } else {
            document.body.insertBefore(header, document.body.firstChild);
        }
        if (role === "manufacturer") wireManufacturerPublicPageLinks(header);
        if (header._manufaOverlay) document.body.appendChild(header._manufaOverlay);
    }

    function installHomeNavigation() {
        var nav = document.getElementById("home-navigation");
        var actions = document.getElementById("header-actions");
        if (!nav || !actions) return;
        if (nav.dataset.homeNavigationBound === "true") return;
        nav.dataset.homeNavigationBound = "true";

        var config = NAV[role] || NAV.guest;

        // Match the shared mobile drawer: brand header, navigation, and account
        // actions anchored at the bottom. Desktop continues to use header actions.
        var drawerHead = element("div", "home-drawer-head");
        var drawerBrand = element("div", "home-drawer-brand");
        drawerBrand.appendChild(element("strong", "home-drawer-title", "MANUFA"));
        if (role && user && user.name) {
            var mobileGreeting = element("span", "home-drawer-greeting", "Welcome back, ");
            mobileGreeting.appendChild(element("strong", "home-greeting-name", user.name));
            drawerBrand.appendChild(mobileGreeting);
        }
        drawerHead.appendChild(drawerBrand);
        var close = element("button", "home-drawer-close", "×");
        close.type = "button";
        close.setAttribute("aria-label", "Close navigation");
        drawerHead.appendChild(close);
        nav.appendChild(drawerHead);

        // Working mobile drawer controls for the homepage (the shared app
        // header is generated separately on all other pages).
        var homeHeader = document.querySelector(".home-page .navbar");
        var homeToggle = document.getElementById("home-menu-toggle");
        var homeOverlay = document.createElement("button");
        homeOverlay.type = "button";
        homeOverlay.className = "home-nav-overlay";
        homeOverlay.setAttribute("aria-label", "Close navigation");
        document.body.appendChild(homeOverlay);

        function setHomeMenuOpen(isOpen) {
            if (!homeHeader) return;
            homeHeader.classList.toggle("menu-open", isOpen);
            document.body.classList.toggle("home-nav-open", isOpen);
            if (homeToggle) {
                homeToggle.setAttribute("aria-expanded", String(isOpen));
                homeToggle.setAttribute("aria-label", isOpen ? "Close navigation" : "Open navigation");
                homeToggle.setAttribute("title", isOpen ? "Close navigation" : "Open navigation");
                homeToggle.innerHTML = isOpen
                    ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>'
                    : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg>';
            }
        }
        homeToggle && homeToggle.addEventListener("click", function () {
            setHomeMenuOpen(!(homeHeader && homeHeader.classList.contains("menu-open")));
        });
        homeOverlay.addEventListener("click", function (event) {
            event.preventDefault();
            event.stopPropagation();
            setHomeMenuOpen(false);
        });
        close.addEventListener("click", function () { setHomeMenuOpen(false); });
        document.addEventListener("keydown", function (event) {
            if (event.key === "Escape") setHomeMenuOpen(false);
        });
        nav.addEventListener("click", function (event) {
            if (event.target.closest("a")) setHomeMenuOpen(false);
        });
        window.addEventListener("resize", function () {
            if (window.matchMedia("(min-width: 881px)").matches) setHomeMenuOpen(false);
        });
        setHomeMenuOpen(false);

        var drawerActions = element("div", "home-drawer-actions");
        if (role) {
            var drawerProfile = element("a", "home-drawer-account", "Edit Profile");
            drawerProfile.href = config.actions[0].href;
            drawerActions.appendChild(drawerProfile);

            var drawerLogout = element("button", "home-drawer-account", "Log out");
            drawerLogout.type = "button";
            drawerLogout.addEventListener("click", function () {
                clearSession();
                flash("You have been logged out.", "success");
                window.location.href = "index.html";
            });
            drawerActions.appendChild(drawerLogout);
        } else {
            var drawerLogin = element("a", "home-drawer-account", "Sign in");
            drawerLogin.href = "login.html";
            var drawerJoin = element("a", "home-drawer-account home-drawer-primary", "Get started");
            drawerJoin.href = "signup.html";
            drawerActions.append(drawerLogin, drawerJoin);
        }
        nav.appendChild(drawerActions);

        var greeting = document.getElementById("home-greeting");
        if (role && !greeting) {
            greeting = element("span", "home-greeting", "Welcome back, ");
            greeting.id = "home-greeting";
            greeting.appendChild(element("strong", "home-greeting-name", user.name || ""));
            drawerHead.insertAdjacentElement("afterend", greeting);
        }

        // Rebuild links between the persistent drawer header and account footer.
        Array.from(nav.querySelectorAll(":scope > a, :scope > .home-drawer-actions")).forEach(function (node) { node.remove(); });
        config.links.forEach(function (item) {
            if (item.navSection) nav.appendChild(element("div", "home-nav-section", item.navSection));
            var link = element("a", "", "");
            appendNavContent(link, item);
            link.href = item.href;
            if (item.manufacturerPublic) link.classList.add("home-public-page-link");
            if (item.match.indexOf(file) !== -1) {
                link.classList.add("active");
                link.setAttribute("aria-current", "page");
            }
            if (item.badge) {
                var badge = element("span", "nav-badge", "0");
                badge.id = "nav-unread-badge";
                badge.hidden = true;
                link.appendChild(badge);
            }
            nav.appendChild(link);
        });
        nav.appendChild(drawerActions);
        if (role === "manufacturer") wireManufacturerPublicPageLinks(nav);

        actions.replaceChildren();
        if (role) {
            var profile = element("a", "home-profile-link", "Profile");
            profile.href = config.actions[0].href;
            var logout = element("button", "join-btn home-logout", "Log out");
            logout.type = "button";
            logout.addEventListener("click", function () {
                clearSession();
                flash("You have been logged out.", "success");
                window.location.href = "index.html";
            });
            actions.append(profile, logout);
        } else {
            var signIn = element("a", "login-btn", "Sign in");
            signIn.href = "login.html";
            var getStarted = element("a", "join-btn", "Get started");
            getStarted.href = "signup.html";
            actions.append(signIn, getStarted);
        }

        var marketplaceCta = role === "manufacturer" ? "Explore the marketplace" : "Find manufacturers";
        var joinCta = document.querySelector(".why-section .join-btn");
        if (joinCta) {
            joinCta.href = "marketplace.html";
            joinCta.firstChild.nodeValue = marketplaceCta + " ";
        }

        var makerLink = Array.from(document.querySelectorAll(".home-footer a"))
            .find(function (link) { return link.getAttribute("href") === "signup.html" && link.textContent.trim() === "Join as a maker"; });
        if (makerLink) {
            makerLink.href = role === "manufacturer" ? "manufacturer-products.html" : "brand-profile.html";
            makerLink.textContent = role === "manufacturer" ? "Manage products" : "Edit profile";
        }
        var footerCta = document.querySelector(".home-footer .footer-cta");
        if (footerCta) {
            footerCta.href = "messages.html";
            footerCta.textContent = "Open messages ↗︎";
        }
    }

    function wireManufacturerPublicPageLinks(root) {
        var links = root.querySelectorAll(".site-public-page-link, .home-public-page-link");
        if (!links.length || typeof api !== "function") return;
        api("/manufacturers/me").then(function (data) {
            if (!data.profile || !data.profile.id) return;
            var href = "manufacturer.html?id=" + encodeURIComponent(data.profile.id);
            links.forEach(function (link) {
                link.href = href;
                if (file === "manufacturer.html") {
                    link.classList.add("active");
                    link.setAttribute("aria-current", "page");
                }
            });
        }).catch(function (error) { console.warn("Could not load manufacturer public page link:", error.message); });
    }


    /* =========================
       UNREAD MESSAGES BADGE
    ========================= */

    window.refreshNavBadge = function () {

        var badge = document.getElementById("nav-unread-badge");
        var token = localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_KEY);

        if (!badge || !token) return;

        fetch(API_BASE_URL + "/api/dashboard", { headers: { Authorization: "Bearer " + token } })
            .then(function (response) {
                if (response.status === 401) {
                    // This badge is optional UI; only an auth-aware API call may clear a session.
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
        if (role === "manufacturer") document.body.classList.add("manufacturer-navigation");
        installHeader();
        installNotificationSettings();
        connectMessageNotifications();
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
