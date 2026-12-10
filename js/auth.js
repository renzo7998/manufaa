function redirectAfterAuth(user) {
    const requested = new URLSearchParams(window.location.search).get("next");
    const allowedNext = [
        "marketplace.html", "brand-dashboard.html", "manufacturer-dashboard.html",
        "manufacturer-products.html", "messages.html", "manufacturer-messages.html",
        "saved.html", "brand-profile.html", "manufacturer-profile.html"
    ];
    if (requested && allowedNext.includes(requested.split("?")[0])) {
        const destination = requested.split("?")[0];
        const isBrandDestination = ["marketplace.html", "brand-dashboard.html", "messages.html", "saved.html", "brand-profile.html"].includes(destination);
        const isManufacturerDestination = ["manufacturer-dashboard.html", "manufacturer-products.html", "manufacturer-messages.html", "manufacturer-profile.html"].includes(destination);
        if ((!isBrandDestination || user.accountType === "brand") && (!isManufacturerDestination || user.accountType === "manufacturer")) {
            window.location.href = requested;
            return;
        }
    }

    if (user.profileComplete === true) {

        if (user.accountType === "brand") {
            window.location.href = "brand-dashboard.html";
        } else {
            window.location.href = "manufacturer-dashboard.html";
        }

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

            saveSession(data.token, data.user);

            redirectAfterAuth(data.user);

        } catch (error) {

            alert(error.message);

            if (button) button.disabled = false;

        }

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