function redirectAfterAuth(user) {
    const requested = new URLSearchParams(window.location.search).get("next");
    const allowedNext = [
        "marketplace.html", "index.html", "admin.html", "brand-dashboard.html", "manufacturer-dashboard.html", "manufacturer-plans.html",
        "manufacturer-products.html", "messages.html", "manufacturer-messages.html",
        "saved.html", "brand-profile.html", "manufacturer-profile.html"
    ];
    if (requested && allowedNext.includes(requested.split("?")[0])) {
        const destination = requested.split("?")[0];
        const isBrandDestination = ["brand-dashboard.html", "brand-profile.html"].includes(destination);
        const isManufacturerDestination = ["manufacturer-dashboard.html", "manufacturer-products.html", "manufacturer-messages.html", "manufacturer-profile.html", "manufacturer-plans.html"].includes(destination);
        if ((!isBrandDestination || user.accountType === "brand") && (!isManufacturerDestination || user.accountType === "manufacturer")) {
            window.location.href = requested;
            return;
        }
    }

    if (user.profileComplete === true) {

        window.location.href = "index.html";

    } else {

        if (user.accountType === "brand") {
            window.location.href = "brand-profile.html";
        } else {
            window.location.href = "manufacturer-profile.html";
        }

    }
}
const signupForm =
    document.querySelector("#signup-form");

const loginForm =
    document.querySelector("#login-form");


/* =========================
   SIGN UP
========================= */

if (signupForm) {

    signupForm.addEventListener("submit", async function(event) {

        event.preventDefault();

        const name =
            document.querySelector("#name").value.trim();

        const email =
            document.querySelector("#signup-email").value
                .trim()
                .toLowerCase();

        const password =
            document.querySelector("#signup-password").value;

        const accountType =
            document.querySelector(
                'input[name="account-type"]:checked'
            )?.value;

        const terms =
            document.querySelector("#terms").checked;

        if (!name || !email || !password || !accountType || !terms) {
            alert("Please complete all required fields.");
            return;
        }

        if (password.length < 6) {
            alert("Password must be at least 6 characters.");
            return;
        }

        const button = signupForm.querySelector('button[type="submit"]');
        if (button) button.disabled = true;

        try {

            const data = await api("/auth/signup", {
                method: "POST",
                body: { name, email, password, accountType }
            });

            saveSession(data.token, data.user);

            flash("Account created successfully.");

            redirectAfterAuth(data.user);

        } catch (error) {

            alert(error.message);

            if (button) button.disabled = false;

        }

    });

}


/* =========================
   LOGIN
========================= */

if (loginForm) {

    loginForm.addEventListener("submit", async function(event) {

        event.preventDefault();

        const email =
            document.querySelector("#email").value
                .trim()
                .toLowerCase();

        const password =
            document.querySelector("#password").value;

        const remember = document.querySelector("#remember")?.checked === true;

        if (!email || !password) {
            alert("Please enter your email and password.");
            return;
        }

        const button = loginForm.querySelector('button[type="submit"]');
        if (button) button.disabled = true;

        try {

            const data = await api("/auth/login", {
                method: "POST",
                body: { email, password }
            });

            saveSession(data.token, data.user, remember);

            redirectAfterAuth(data.user);

        } catch (error) {

            alert(error.message);

            if (button) button.disabled = false;

        }

    });

}


/* =========================
   GOOGLE SIGN IN / SIGN UP
========================= */

const googleAuthButton = document.querySelector("#google-auth-button");
const googleAuthStatus = document.querySelector("#google-auth-status");
let googleAuthPopup = null;
let googlePopupPoll = null;

if (googleAuthButton) {
    googleAuthButton.addEventListener("click", function () {
        const mode = signupForm ? "signup" : "login";
        const params = new URLSearchParams({ mode, origin: window.location.origin });

        if (mode === "signup") {
            const accountType = document.querySelector('input[name="account-type"]:checked')?.value;
            if (!accountType) {
                googleAuthStatus.textContent = "Choose Brand or Manufacturer before continuing.";
                document.querySelector('input[name="account-type"]')?.focus();
                return;
            }
            if (!document.querySelector("#terms")?.checked) {
                googleAuthStatus.textContent = "Accept MANUFA's terms before creating your account.";
                document.querySelector("#terms")?.focus();
                return;
            }
            params.set("accountType", accountType);
            params.set("terms", "1");
        } else {
            params.set("remember", document.querySelector("#remember")?.checked ? "1" : "0");
        }

        googleAuthStatus.textContent = "Continue in the Google sign-in window…";
        googleAuthButton.disabled = true;
        googleAuthButton.classList.add("is-loading");
        googleAuthPopup = window.open(
            `${API_BASE_URL}/api/auth/google?${params.toString()}`,
            "manufa-google-auth",
            "popup,width=520,height=680,resizable=yes,scrollbars=yes"
        );

        if (!googleAuthPopup) {
            googleAuthStatus.textContent = "Your browser blocked the sign-in window. Allow popups for MANUFA and try again.";
            googleAuthButton.disabled = false;
            googleAuthButton.classList.remove("is-loading");
            return;
        }

        clearInterval(googlePopupPoll);
        googlePopupPoll = setInterval(() => {
            if (googleAuthPopup && googleAuthPopup.closed) {
                clearInterval(googlePopupPoll);
                googleAuthPopup = null;
                googleAuthStatus.textContent = "Google sign-in window closed. You can try again.";
                googleAuthButton.disabled = false;
                googleAuthButton.classList.remove("is-loading");
            }
        }, 700);
    });

    window.addEventListener("message", function (event) {
        if (event.origin !== new URL(API_BASE_URL).origin || event.source !== googleAuthPopup) return;
        const result = event.data;
        if (!result || result.type !== "MANUFA_GOOGLE_AUTH") return;

        clearInterval(googlePopupPoll);
        googleAuthPopup = null;
        googleAuthButton.disabled = false;
        googleAuthButton.classList.remove("is-loading");

        if (result.error) {
            googleAuthStatus.textContent = result.error;
            return;
        }
        if (!result.token || !result.user) {
            googleAuthStatus.textContent = "Google sign-in did not return a MANUFA session. Please try again.";
            return;
        }

        saveSession(result.token, result.user, result.remember === true);
        redirectAfterAuth(result.user);
    });
}


/* =========================
   SHOW / HIDE PASSWORD
========================= */

const showPasswordButtons =
    document.querySelectorAll(".show-password");


showPasswordButtons.forEach(function(button) {

    button.addEventListener("click", function() {

        const targetId =
            button.dataset.target;

        const passwordInput =
            document.querySelector(`#${targetId}`);


        if (passwordInput.type === "password") {

            passwordInput.type = "text";

            button.textContent = "Hide";

        } else {

            passwordInput.type = "password";

            button.textContent = "Show";

        }

    });

});
