/* =========================
   CHECK LOGIN
========================= */

const currentUser =
    JSON.parse(
        localStorage.getItem("manufaCurrentUser")
    );

if (!currentUser) {
    window.location.href = "login.html";
} else if (currentUser.accountType !== "brand") {
    window.location.href = "manufacturer-profile.html";
}


/* =========================
   GET FORM
========================= */

const profileForm = document.querySelector("#brand-profile-form");
const brandNameInput = document.querySelector("#brand-name");
const brandCategoryInput = document.querySelector("#brand-category");
const descriptionInput = document.querySelector("#description");
const countryInput = document.querySelector("#country");
const cityInput = document.querySelector("#city");
const websiteInput = document.querySelector("#website");
const instagramInput = document.querySelector("#instagram");
const tiktokInput = document.querySelector("#tiktok");


/* =========================
   LOAD PROFILE
========================= */

async function loadProfile() {

    try {

        const data = await api("/brands/me");
        const saved = data.profile;

        if (!saved) {
            return;
        }

        brandNameInput.value = saved.brandName || "";
        brandCategoryInput.value = saved.category || "";
        descriptionInput.value = saved.description || "";
        countryInput.value = saved.country || "";
        cityInput.value = saved.city || "";
        websiteInput.value = saved.website || "";
        instagramInput.value = saved.instagram || "";
        tiktokInput.value = saved.tiktok || "";

    } catch (error) {

        alert(error.message);

    }

}

loadProfile();


/* =========================
   SUBMIT PROFILE
========================= */

profileForm.addEventListener("submit", async function (event) {

    event.preventDefault();

    const body = {
        brandName: brandNameInput.value.trim(),
        category: brandCategoryInput.value,
        description: descriptionInput.value.trim(),
        country: countryInput.value,
        city: cityInput.value.trim(),
        website: websiteInput.value.trim(),
        instagram: instagramInput.value.trim(),
        tiktok: tiktokInput.value.trim()
    };

    if (
        !body.brandName ||
        !body.category ||
        !body.description ||
        !body.country ||
        !body.city
    ) {
        alert("Please complete all required fields.");
        return;
    }

    const button = profileForm.querySelector('button[type="submit"]');
    if (button) button.disabled = true;

    try {

        const data = await api("/brands/me", {
            method: "PUT",
            body: body
        });

        saveUser(data.user);

        flash("Brand profile saved successfully.");

        window.location.href = "index.html";

    } catch (error) {

        alert(error.message);

        if (button) button.disabled = false;

    }

});
