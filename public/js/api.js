// ===============================
// API HELPER
// All pages talk to the live backend through this file.
// ===============================

const API_BASE_URL = (location.hostname === "localhost" || location.hostname === "127.0.0.1")
    ? "http://localhost:3000"
    : "https://manufa-backend.onrender.com";

const TOKEN_KEY = "manfaToken";
const ADMIN_TOKEN_KEY = "manufaAdminToken";
const USER_KEY = "manufaCurrentUser"; // kept so existing pages keep working

function getToken() {
    return localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_KEY);
}

function getAdminToken() {
    return localStorage.getItem(ADMIN_TOKEN_KEY) || sessionStorage.getItem(ADMIN_TOKEN_KEY);
}

function saveAdminSession(token, remember = true) {
    if (remember) {
        localStorage.setItem(ADMIN_TOKEN_KEY, token);
        sessionStorage.removeItem(ADMIN_TOKEN_KEY);
    } else {
        localStorage.removeItem(ADMIN_TOKEN_KEY);
        sessionStorage.setItem(ADMIN_TOKEN_KEY, token);
    }
}

function clearAdminSession() {
    localStorage.removeItem(ADMIN_TOKEN_KEY);
    sessionStorage.removeItem(ADMIN_TOKEN_KEY);
}

function isAdminPage() {
    return /(?:^|\/)admin(?:\.html)?$/.test(location.pathname) || /(?:^|\/)admin-login\.html$/.test(location.pathname);
}

function saveSession(token, user, remember = true) {
    if (remember) {
        localStorage.setItem(TOKEN_KEY, token);
        sessionStorage.removeItem(TOKEN_KEY);
    } else {
        localStorage.removeItem(TOKEN_KEY);
        sessionStorage.setItem(TOKEN_KEY, token);
    }
    localStorage.setItem(USER_KEY, JSON.stringify(user));
}

function saveUser(user) {
    localStorage.setItem(USER_KEY, JSON.stringify(user));
}

function clearSession() {
    localStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
}

async function api(path, options = {}) {
    const headers = { "Content-Type": "application/json" };
    const token = isAdminPage() ? getAdminToken() : getToken();
    if (token) headers.Authorization = "Bearer " + token;

    const response = await fetch(API_BASE_URL + "/api" + path, {
        method: options.method || "GET",
        headers: headers,
        body: options.body ? JSON.stringify(options.body) : undefined,
    });

    let data = {};
    try {
        data = await response.json();
    } catch (e) {
        /* empty or non-JSON response */
    }

    const authSessionRejected = response.status === 401 && token && (
        data.error === "Please log in." ||
        data.error === "Account not found." ||
        /session has been revoked|session has expired/i.test(data.error || "")
    );
    if (authSessionRejected) {
        // Session expired or invalid: send the user back to login
        if (isAdminPage()) clearAdminSession();
        else clearSession();
        if (isAdminPage()) {
            if (!location.pathname.endsWith("admin-login.html")) {
                location.href = "admin-login.html";
            }
        } else if (!location.pathname.endsWith("login.html")) {
            const page = location.pathname.split("/").pop() || "index.html";
            const next = page + location.search + location.hash;
            location.href = "login.html?next=" + encodeURIComponent(next);
        }
    }

    if (!response.ok) {
        throw new Error(data.error || "Something went wrong. Please try again.");
    }

    return data;
}

function logout() {
    clearSession();
    window.location.href = "login.html";
}

function adminLogout() {
    clearAdminSession();
    window.location.replace("admin-login.html?loggedout=1");
}


// Use this whenever text typed by a user is placed inside an HTML template string.
function escapeHtml(value) {
    return String(value == null ? "" : value)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}
