/* =========================
   CHECK LOGIN
========================= */

const currentUser =
    JSON.parse(
        localStorage.getItem("manufaCurrentUser")
    );

if (!currentUser) {
    window.location.href = "login.html";
} else if (currentUser.accountType !== "manufacturer") {
    window.location.href = "brand-profile.html";
}


/* =========================
   GET FORM
========================= */

const profileForm =
    document.querySelector("#profile-form");


/* =========================
   PROFILE IMAGE
========================= */

const profileImageInput =
    document.querySelector("#profile-image");

const profileImagePreview =
    document.querySelector("#profile-image-preview");

const profileImagePlaceholder =
    document.querySelector("#profile-image-placeholder");

// Either a path already saved on the server ("/uploads/...")
// or a new picture the user just chose (a data URL).
let profileImage = "";

profileImageInput.addEventListener("change", async function () {

    let file = profileImageInput.files[0];

    if (!file) {
        return;
    }

    try { file = await window.manufaPrepareImage(file); } catch (error) { alert(error.message); profileImageInput.value = ""; return; }

    if (file.size > 2 * 1024 * 1024) {
        alert("Profile picture must be smaller than 2MB.");
        profileImageInput.value = "";
        return;
    }

    const reader = new FileReader();

    reader.onload = function (event) {
        profileImage = event.target.result;
        profileImagePreview.src = profileImage;
        profileImagePreview.classList.add("has-image");
        profileImagePlaceholder.style.display = "none";
    };

    reader.readAsDataURL(file);

});


/* =========================
   FORM FIELDS
========================= */

const businessNameInput = document.querySelector("#business-name");
const yearsInput = document.querySelector("#years");
const descriptionInput = document.querySelector("#description");
const categoryInputs = document.querySelectorAll('input[name="category"]');
const moqInput = document.querySelector("#moq");
const priceInput = document.querySelector("#price");
const countryInput = document.querySelector("#country");
const cityInput = document.querySelector("#city");
const addressInput = document.querySelector("#address");
const instagramInput = document.querySelector("#instagram");
const tiktokInput = document.querySelector("#tiktok");

function savedSocialUsername(value) {
    if (!value) return "";
    try {
        const url = new URL(value);
        const username = url.pathname.split("/").filter(Boolean)[0] || "";
        return username ? "@" + username.replace(/^@/, "") : value;
    } catch (error) {
        return value;
    }
}


/* =========================
   LOAD EXISTING PROFILE
========================= */

async function loadProfile() {

    try {

        const data = await api("/manufacturers/me");
        const saved = data.profile;

        if (!saved) {
            return;
        }

        if (saved.profileImage) {
            profileImage = saved.profileImage;
            profileImagePreview.src = profileImage;
            profileImagePreview.classList.add("has-image");
            profileImagePlaceholder.style.display = "none";
        }

        businessNameInput.value = saved.name || "";
        yearsInput.value = saved.years ?? "";
        descriptionInput.value = saved.description || "";

        categoryInputs.forEach(function (input) {
            input.checked = (saved.categories || []).includes(input.value);
        });

        moqInput.value = saved.moq ?? "";
        priceInput.value = saved.price ?? "";
        countryInput.value = saved.country || "";
        cityInput.value = saved.city || "";
        addressInput.value = saved.address || "";
        instagramInput.value = savedSocialUsername(saved.instagram);
        tiktokInput.value = savedSocialUsername(saved.tiktok);

    } catch (error) {

        alert(error.message);

    }

}

loadProfile();


/* =========================
   SAVE PROFILE
========================= */

profileForm.addEventListener("submit", async function (event) {

    event.preventDefault();

    const categories = [];

    categoryInputs.forEach(function (input) {
        if (input.checked) {
            categories.push(input.value);
        }
    });

    const body = {
        name: businessNameInput.value.trim(),
        years: yearsInput.value,
        description: descriptionInput.value.trim(),
        categories: categories,
        moq: moqInput.value,
        price: priceInput.value,
        country: countryInput.value,
        city: cityInput.value.trim(),
        address: addressInput.value.trim(),
        instagram: instagramInput.value.trim(),
        tiktok: tiktokInput.value.trim(),
        profileImage: profileImage
    };

    if (
        !body.name ||
        !body.years ||
        !body.description ||
        categories.length === 0 ||
        !body.moq ||
        !body.price ||
        !body.country ||
        !body.city
    ) {
        alert("Please complete all required fields.");
        return;
    }

    const button = profileForm.querySelector('button[type="submit"]');
    button.disabled = true;

    try {

        const data = await api("/manufacturers/me", {
            method: "PUT",
            body: body
        });

        saveUser(data.user);

        flash(
            data.created
                ? "Your manufacturer profile has been created successfully."
                : "Your manufacturer profile has been updated successfully."
        );

        window.location.href = "index.html";

    } catch (error) {

        alert(error.message);
        button.disabled = false;

    }

});
