/* =========================
   CURRENT USER
========================= */

const currentUser =
    JSON.parse(
        localStorage.getItem("manufaCurrentUser")
    );
const hasAuthToken = typeof getToken === "function"
    ? !!getToken()
    : !!(localStorage.getItem("manfaToken") || sessionStorage.getItem("manfaToken"));

document.querySelectorAll(".profile-tabs a").forEach(link => {
    link.addEventListener("click", () => {
        document.querySelectorAll(".profile-tabs a").forEach(item => item.classList.remove("active"));
        link.classList.add("active");
    });
});



/* =========================
   GET MANUFACTURER ID
   FROM URL
========================= */

const urlParams =
    new URLSearchParams(
        window.location.search
    );

const manufacturerId =
    urlParams.get("id");


(async function () {

/* =========================
   LOAD PROFILE FROM SERVER
========================= */

let currentProfile = null;

try {

    const data = manufacturerId
        ? await api("/manufacturers/" + encodeURIComponent(manufacturerId))
        : await api("/manufacturers/me");

    currentProfile = data.profile;

} catch (error) {

    currentProfile = null;

}

if (!currentProfile) {

    window.location.href = manufacturerId
        ? "marketplace.html"
        : "manufacturer-profile.html";

    return;

}

/* =========================
   PROFILE ELEMENTS
========================= */

const nameElement =
    document.querySelector(
        "#manufacturer-name"
    );

const profileImageElement =
    document.querySelector(
        "#manufacturer-profile-image"
    );

const locationElement =
    document.querySelector(
        "#manufacturer-location"
    );

const descriptionElement =
    document.querySelector(
        "#manufacturer-description"
    );

const aboutElement =
    document.querySelector(
        "#manufacturer-about"
    );

const yearsElement =
    document.querySelector(
        "#manufacturer-years"
    );

const contactButton =
    document.querySelector(
        "#contact-button"
    );
const contactSidebarButton = document.querySelector("#contact-sidebar-button");

const moqElement =
    document.querySelector(
        "#manufacturer-moq"
    );

const priceElement =
    document.querySelector(
        "#manufacturer-price"
    );

const responseElement =
    document.querySelector(
        "#manufacturer-response"
    );

const ratingElement =
    document.querySelector(
        "#manufacturer-rating"
    );

const verifiedBadge =
    document.querySelector(
        "#verified-badge"
    );
const premiumBadge = document.querySelector("#premium-badge");
const verificationAction = document.querySelector("#verification-action");
const verificationModal = document.querySelector("#verification-modal");
const verificationForm = document.querySelector("#verification-form");
const verificationFeedback = document.querySelector("#verification-feedback");


/* =========================
   DISPLAY NAME
========================= */

if (nameElement) {

    nameElement.textContent =
        currentProfile.name;

}
const aboutNameElement = document.querySelector("#about-manufacturer-name");
if (aboutNameElement) aboutNameElement.textContent = currentProfile.name || "the manufacturer";


/* =========================
   DISPLAY PROFILE IMAGE
========================= */

if (
    profileImageElement &&
    currentProfile.profileImage
) {

    profileImageElement.hidden = false;
    profileImageElement.src =
        currentProfile.profileImage;

}
if (profileImageElement && !currentProfile.profileImage) {
    profileImageElement.hidden = true;
    const fallback = document.createElement("span");
    fallback.className = "manufacturer-profile-initial";
    fallback.textContent = (currentProfile.name || "M").trim().charAt(0).toUpperCase();
    profileImageElement.parentElement.appendChild(fallback);
}


/* =========================
   DISPLAY LOCATION
========================= */

if (locationElement) {
    locationElement.textContent = currentProfile.location || [currentProfile.city, currentProfile.country].filter(Boolean).join(", ") || "Location not specified";
}
const profileLocation = currentProfile.location || [currentProfile.city, currentProfile.country].filter(Boolean).join(", ");
const factLocation = document.querySelector("#manufacturer-fact-location");
if (factLocation) factLocation.textContent = profileLocation || "Not specified";


/* =========================
   DISPLAY DESCRIPTION
========================= */

if (descriptionElement) {

    descriptionElement.textContent =
        currentProfile.description ||
        "No description provided yet.";

}


/* =========================
   DISPLAY ABOUT
========================= */

if (aboutElement) {

    aboutElement.textContent =
        currentProfile.description ||
        "No description provided yet.";

}


/* =========================
   DISPLAY EXPERIENCE
========================= */

if (yearsElement) {

    yearsElement.textContent =
        currentProfile.years
            ? `${currentProfile.years} years`
            : "Not specified";

}
const factYears = document.querySelector("#manufacturer-fact-years");
if (factYears && yearsElement) factYears.textContent = yearsElement.textContent;


/* =========================
   DISPLAY RATING
========================= */

if (ratingElement) {

    ratingElement.textContent =
        currentProfile.rating ||
        "0";

}
const profileStars = document.querySelector(".profile-stars");
if (profileStars) {
    const score = Math.max(0, Math.min(5, Math.round(Number(currentProfile.rating) || 0)));
    profileStars.textContent = `${"★".repeat(score)}${"☆".repeat(5 - score)}`;
}


/* =========================
   VERIFIED BADGE
========================= */

if (verifiedBadge) verifiedBadge.hidden = currentProfile.verified !== true;
const verifiedExplanation = document.querySelector("#verified-explanation");
if (verifiedBadge && verifiedExplanation) {
    verifiedBadge.addEventListener("click", () => {
        const expanded = verifiedBadge.getAttribute("aria-expanded") === "true";
        verifiedBadge.setAttribute("aria-expanded", String(!expanded));
        verifiedExplanation.hidden = expanded;
    });
    document.addEventListener("click", event => {
        if (event.target !== verifiedBadge && !verifiedExplanation.contains(event.target)) {
            verifiedBadge.setAttribute("aria-expanded", "false");
            verifiedExplanation.hidden = true;
        }
    });
    document.addEventListener("keydown", event => {
        if (event.key === "Escape") {
            verifiedBadge.setAttribute("aria-expanded", "false");
            verifiedExplanation.hidden = true;
        }
    });
}
if (premiumBadge) premiumBadge.hidden = currentProfile.premium !== true;
const verificationSummary = document.querySelector("#verification-summary");
const verificationStatusLabel = document.querySelector("#verification-status-label");
if (verificationSummary) verificationSummary.textContent = currentProfile.verified === true
    ? "This business has undergone MANUFA's verification review based on submitted business information and supporting evidence. Verification does not guarantee individual transactions, product quality or order fulfilment."
    : "This manufacturer has not completed MANUFA verification yet.";
if (verificationStatusLabel) verificationStatusLabel.textContent = currentProfile.verified === true ? "✓ MANUFA Verified" : "Not verified";
if (verificationStatusLabel) verificationStatusLabel.classList.toggle("is-verified", currentProfile.verified === true);
if (verificationAction) {
    const isOwnProfile = !!currentUser && Number(currentUser.id) === Number(currentProfile.userId);
    verificationAction.hidden = !isOwnProfile || currentProfile.verified === true;
    if (isOwnProfile && currentProfile.verified !== true) loadVerificationAction();
}


/* =========================
   MOQ
========================= */

if (moqElement) {

    if (currentProfile.moq) {

        moqElement.textContent =
            `${currentProfile.moq} pieces`;

    } else {

        moqElement.textContent =
            "Not specified";

    }

}
const factMoq = document.querySelector("#manufacturer-fact-moq");
if (factMoq && moqElement) factMoq.textContent = moqElement.textContent;


/* =========================
   PRICE
========================= */

if (priceElement) {

    if (currentProfile.price) {

        priceElement.textContent =
            `₦${Number(
                currentProfile.price
            ).toLocaleString()}`;

    } else {

        priceElement.textContent =
            "Contact for price";

    }

}


/* =========================
   RESPONSE RATE
========================= */

if (responseElement) {

    if (currentProfile.responseRate) {

        responseElement.textContent =
            `${currentProfile.responseRate}%`;

    } else {

        responseElement.textContent =
            "New";

    }

}
const factResponse = document.querySelector("#manufacturer-fact-response");
if (factResponse && responseElement) factResponse.textContent = responseElement.textContent;
const factCategories = document.querySelector("#manufacturer-fact-categories");
if (factCategories) factCategories.textContent = (currentProfile.categories || []).join(", ") || "Not specified";

const socialLinksContainer = document.querySelector("#manufacturer-social-links");
if (socialLinksContainer) {
    const heading = document.createElement("h3");
    heading.className = "manufacturer-social-heading";
    heading.textContent = "Social Profiles";
    socialLinksContainer.appendChild(heading);

    const socialProfiles = [
        { label: "Instagram", value: currentProfile.instagram, host: "instagram.com", icon: "◎" },
        { label: "TikTok", value: currentProfile.tiktok, host: "tiktok.com", icon: "♪" }
    ];

    socialProfiles.forEach(function (social) {
        if (!social.value) return;

        let profileUrl;
        try {
            profileUrl = new URL(social.value);
        } catch (error) {
            return;
        }

        const host = profileUrl.hostname.toLowerCase();
        if (profileUrl.protocol !== "https:" ||
            (host !== social.host && !host.endsWith("." + social.host)) ||
            !profileUrl.pathname.split("/").filter(Boolean).length) return;

        const link = document.createElement("a");
        link.className = "manufacturer-social-link";
        link.href = profileUrl.href;
        link.target = "_blank";
        link.rel = "noopener noreferrer";

        const icon = document.createElement("span");
        icon.className = "manufacturer-social-icon";
        icon.setAttribute("aria-hidden", "true");
        icon.textContent = social.icon;

        const label = document.createElement("span");
        label.textContent = social.label;

        const arrow = document.createElement("span");
        arrow.className = "manufacturer-social-arrow";
        arrow.setAttribute("aria-hidden", "true");
        arrow.textContent = "↗︎";

        link.append(icon, label, arrow);
        socialLinksContainer.appendChild(link);
    });

    socialLinksContainer.hidden = socialLinksContainer.querySelectorAll(".manufacturer-social-link").length === 0;
}


/* =========================
   SPECIALTIES
========================= */

const specialtyList =
    document.querySelector(
        "#specialty-list"
    );


if (specialtyList) {

    specialtyList.innerHTML = "";

    if (currentProfile.categories && currentProfile.categories.length) currentProfile.categories.forEach(function(category) {

        const specialty = document.createElement("span");
        specialty.textContent = category;
        specialtyList.appendChild(specialty);

    });
    else {
        const empty = document.createElement("p");
        empty.className = "reviews-empty";
        empty.textContent = "No manufacturing capabilities listed yet.";
        specialtyList.appendChild(empty);
    }

}

const reviewsContainer = document.querySelector("#manufacturer-reviews");
const reviewCount = document.querySelector("#review-count");
const reviewCountLabel = document.querySelector("#review-count-label");
if (reviewsContainer) {
    try {
        const reviewData = await api(`/platform/reviews/${encodeURIComponent(currentProfile.id)}`);
        const reviews = Array.isArray(reviewData.reviews) ? reviewData.reviews : [];
        if (reviewCount) reviewCount.textContent = `${reviews.length} ${reviews.length === 1 ? "review" : "reviews"}`;
        if (reviewCountLabel) reviewCountLabel.textContent = `${reviews.length} ${reviews.length === 1 ? "review" : "reviews"}`;
        if (reviews.length) {
            reviewsContainer.replaceChildren(...reviews.map(review => {
                const card = document.createElement("article");
                card.className = "manufacturer-review-card";
                const heading = document.createElement("div");
                heading.className = "manufacturer-review-heading";
                const name = document.createElement("strong");
                name.textContent = review.brand_name || "MANUFA customer";
                const stars = document.createElement("span");
                const score = Math.max(0, Math.min(5, Number(review.rating) || 0));
                stars.className = "manufacturer-review-stars";
                stars.textContent = `${"★".repeat(score)}${"☆".repeat(5 - score)}`;
                stars.setAttribute("aria-label", `${score} out of 5 stars`);
                heading.append(name, stars);
                const comment = document.createElement("p");
                comment.textContent = review.comment || "";
                card.append(heading, comment);
                return card;
            }));
        } else {
            if (reviewCountLabel) reviewCountLabel.textContent = "No reviews yet";
            reviewsContainer.innerHTML = '<p class="reviews-empty">No customer reviews yet.</p>';
        }
    } catch (error) {
        if (reviewCount) reviewCount.textContent = "Reviews unavailable";
        reviewsContainer.innerHTML = '<p class="reviews-empty">Customer reviews could not be loaded right now.</p>';
    }
}


/* =========================
   PRODUCTS
========================= */

const productGrid =
    document.querySelector(
        "#product-grid"
    );

const productCount =
    document.querySelector(
        "#product-count"
    );


/* GET PRODUCTS FROM THE SERVER */

let manufacturerProducts = [];

try {

    const productData =
        await api("/products?manufacturerId=" + currentProfile.id);

    manufacturerProducts = productData.products;

} catch (error) {

    manufacturerProducts = [];

}


/* =========================
   PRODUCT COUNT
========================= */

if (productCount) {

    productCount.textContent =
        `${manufacturerProducts.length} ${
            manufacturerProducts.length === 1
                ? "product"
                : "products"
        }`;

}


/* =========================
   DISPLAY PRODUCTS
========================= */

if (productGrid) {

    productGrid.innerHTML = "";


    if (
        manufacturerProducts.length ===
        0
    ) {

        productGrid.innerHTML = `

            <div class="empty-products">

                <p>
                    No products added yet.
                </p>

            </div>

        `;

    }


    manufacturerProducts.forEach(
        function(product) {

            const productCard =
                document.createElement(
                    "div"
                );


            productCard.className =
                "product-card";


            productCard.style.cursor =
                "pointer";


            productCard.addEventListener(
                "click",
                function() {

                    window.location.href =
                        `product.html?id=${product.id}`;

                }
            );


            productCard.innerHTML = `

                <div class="product-image">

                    <img
                        src="${escapeHtml(product.image)}"
                        alt="${escapeHtml(product.name)}"
                    >

                </div>


                <div class="product-content">

                    <span class="product-category">
                        ${escapeHtml(product.category)}
                    </span>


                    <h3>
                        ${escapeHtml(product.name)}
                    </h3>


                    <p>
                        ${escapeHtml(product.description)}
                    </p>


                    <div class="product-details">

                        <div>

                            <span>
                                MOQ
                            </span>

                            <strong>
                                ${product.moq} pieces
                            </strong>

                        </div>


                        <div>

                            <span>
                                Starting Price
                            </span>

                            <strong>
                                ₦${Number(
                                    product.price
                                ).toLocaleString()}
                            </strong>

                        </div>

                    </div>


                    <div class="production-type">

                        ${escapeHtml(product.productionType)}

                    </div>

                </div>

            `;


            productGrid.appendChild(
                productCard
            );

        }
    );

}


/* =========================
   CONTACT BUTTON
========================= */

const isManufacturerViewer = currentUser?.accountType === "manufacturer";
const canViewContact = !!currentUser && hasAuthToken
    && (currentUser.accountType === "brand" || (isManufacturerViewer && Number(currentProfile.userId) !== Number(currentUser.id)));
const canSaveProfile = !!currentUser && hasAuthToken
    && ["brand", "manufacturer"].includes(currentUser.accountType)
    && Number(currentProfile.userId) !== Number(currentUser.id);

if (contactButton) {
    if (canViewContact) {
        contactButton.style.display = "block";
        contactButton.textContent = isManufacturerViewer ? "Message Manufacturer" : "Contact Manufacturer";
        contactButton.addEventListener("click", function() {
            window.location.href = `messages.html?with=${encodeURIComponent(currentProfile.id)}`;
        });
    } else if (!currentUser || !hasAuthToken) {
        contactButton.style.display = "block";
        contactButton.textContent = "Log in to contact manufacturer";
        contactButton.addEventListener("click", () => { location.href = "login.html"; });
    } else {
        contactButton.style.display = "none";
    }
}

if (contactSidebarButton) {
    const needsLogin = !currentUser || !hasAuthToken;
    contactSidebarButton.style.display = canViewContact || needsLogin ? "block" : "none";
    contactSidebarButton.textContent = needsLogin
        ? "Log in to contact manufacturer"
        : (isManufacturerViewer ? "Message Manufacturer" : "Contact Manufacturer");
    if (needsLogin) contactSidebarButton.addEventListener("click", () => { location.href = "login.html"; });
    else if (canViewContact) contactSidebarButton.addEventListener("click", () => { location.href = `messages.html?with=${encodeURIComponent(currentProfile.id)}`; });
}

if (canSaveProfile && contactButton) {
    const saveButton = document.createElement("button");
    saveButton.type = "button";
    saveButton.className = "save-profile-button";
    saveButton.textContent = "♡ Save";
    contactButton.insertAdjacentElement("afterend", saveButton);
    let isSaved = false;

    function showSaved() {
        saveButton.textContent = isSaved ? "♥ Saved" : "♡ Save";
        saveButton.classList.toggle("is-saved", isSaved);
    }

    api("/saved/ids").then(function(data) {
        isSaved = data.ids.includes(currentProfile.id);
        showSaved();
    }).catch(function() {});

    saveButton.addEventListener("click", async function() {
        saveButton.disabled = true;
        try {
            await api("/saved/" + currentProfile.id, { method: isSaved ? "DELETE" : "PUT" });
            isSaved = !isSaved;
            showSaved();
        } catch (error) {
            alert(error.message);
        } finally {
            saveButton.disabled = false;
        }
    });
}


async function loadVerificationAction(){
  if(!verificationAction) return;
  try{
    const data=await api("/manufacturer-plans/me");
    const sub=data.verification;
    if(data.verified){verificationAction.hidden=true;if(verifiedBadge)verifiedBadge.hidden=false;return;}
    verificationAction.hidden=false;verificationAction.textContent=sub && ["pending","payment_pending"].includes(sub.status)?"Verification Pending":"Get Verified";
    verificationAction.disabled=sub && ["pending","payment_pending"].includes(sub.status);
    if(sub && sub.adminNotes) verificationFeedback.textContent="Previous review: "+sub.adminNotes;
  }catch(e){verificationAction.textContent="Get Verified";}
}
verificationAction?.addEventListener("click",()=>{location.href="manufacturer-plans.html";});
})();
