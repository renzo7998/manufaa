/* =========================
   CURRENT USER
========================= */

const currentUser =
    JSON.parse(
        localStorage.getItem("manufaCurrentUser")
    );

if (!currentUser) {

    window.location.href =
        "login.html";

}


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


/* =========================
   DISPLAY NAME
========================= */

if (nameElement) {

    nameElement.textContent =
        currentProfile.name;

}


/* =========================
   DISPLAY PROFILE IMAGE
========================= */

if (
    profileImageElement &&
    currentProfile.profileImage
) {

    profileImageElement.src =
        currentProfile.profileImage;

}


/* =========================
   DISPLAY LOCATION
========================= */

if (locationElement) {

    locationElement.textContent =
        `📍 ${
            currentProfile.location ||
            `${currentProfile.city}, ${currentProfile.country}`
        }`;

}


/* =========================
   DISPLAY DESCRIPTION
========================= */

if (descriptionElement) {

    descriptionElement.textContent =
        currentProfile.description ||
        "Professional clothing manufacturer.";

}


/* =========================
   DISPLAY ABOUT
========================= */

if (aboutElement) {

    aboutElement.textContent =
        currentProfile.description ||
        "Professional clothing manufacturer.";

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


/* =========================
   DISPLAY RATING
========================= */

if (ratingElement) {

    ratingElement.textContent =
        currentProfile.rating ||
        "0";

}


/* =========================
   VERIFIED BADGE
========================= */

if (verifiedBadge) {

    if (currentProfile.verified) {

        verifiedBadge.style.display =
            "inline-block";

    } else {

        verifiedBadge.style.display =
            "none";

    }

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


/* =========================
   SPECIALTIES
========================= */

const specialtyList =
    document.querySelector(
        "#specialty-list"
    );


if (specialtyList) {

    specialtyList.innerHTML = "";


    (currentProfile.categories && currentProfile.categories.length
        ? currentProfile.categories
        : ["Clothing Manufacturing"]
    ).forEach(function(category) {

        const specialty = document.createElement("span");
        specialty.textContent = category;
        specialtyList.appendChild(specialty);

    });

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

                        ${product.productionType}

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

if (contactButton) {

    /*
        ONLY BRANDS CAN CONTACT
        MANUFACTURERS
    */

    if (
        currentUser.accountType ===
        "brand"
    ) {

        contactButton.style.display =
            "block";


        contactButton.addEventListener(
            "click",
            function() {

                window.location.href =
                    `messages.html?with=${currentProfile.id}`;

            }
        );


        /* SAVE BUTTON (brands only) */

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

        api("/saved/ids")
            .then(function(data) {
                isSaved = data.ids.includes(currentProfile.id);
                showSaved();
            })
            .catch(function() {});

        saveButton.addEventListener("click", async function() {

            saveButton.disabled = true;

            try {

                await api("/saved/" + currentProfile.id, {
                    method: isSaved ? "DELETE" : "PUT"
                });

                isSaved = !isSaved;
                showSaved();

            } catch (error) {

                alert(error.message);

            } finally {

                saveButton.disabled = false;

            }

        });


    } else {

        /*
            MANUFACTURERS DO NOT
            NEED TO CONTACT
            THEMSELVES
        */

        contactButton.style.display =
            "none";

    }

}

})();
