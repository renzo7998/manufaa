/* =========================
   GET PRODUCT ID
========================= */

const urlParams =
    new URLSearchParams(
        window.location.search
    );

const productId =
    Number(
        urlParams.get("id")
    );


(async function () {

/* =========================
   LOAD PRODUCT FROM SERVER
========================= */

let product = null;

try {

    const data = await api("/products/" + productId);

    product = data.product;

    product.manufacturerName = product.manufacturer.name;

} catch (error) {

    product = null;

}

if (!product) {

    flash("Product could not be found.", "error");

    window.location.href = "marketplace.html";

    return;

}

/* =========================
   PRODUCT ELEMENTS
========================= */

const productImage =
    document.querySelector(
        "#product-image"
    );

const productName =
    document.querySelector(
        "#product-name"
    );

const productCategory =
    document.querySelector(
        "#product-category"
    );

const productDescription =
    document.querySelector(
        "#product-description"
    );

const productMoq =
    document.querySelector(
        "#product-moq"
    );

const productPrice =
    document.querySelector(
        "#product-price"
    );

const productProduction =
    document.querySelector(
        "#product-production"
    );

const manufacturerName =
    document.querySelector(
        "#manufacturer-name"
    );

const manufacturerLocation =
    document.querySelector(
        "#manufacturer-location"
    );

const fullDescription =
    document.querySelector(
        "#full-description"
    );

const manufacturerLink =
    document.querySelector(
        "#manufacturer-link"
    );


/* =========================
   GALLERY ELEMENTS
========================= */

const previousButton =
    document.querySelector(
        "#gallery-prev"
    );

const nextButton =
    document.querySelector(
        "#gallery-next"
    );

const thumbnailsContainer =
    document.querySelector(
        "#product-thumbnails"
    );


/* =========================
   PRODUCT IMAGES
========================= */

/*
   New products have:
   product.images

   Older products only have:
   product.image
*/

const productImages =
    product.images &&
    product.images.length
        ? product.images
        : [product.image];


let currentImageIndex = 0;


/* =========================
   SHOW IMAGE
========================= */

function showImage(index) {

    if (!productImages.length) {
        return;
    }


    currentImageIndex =
        index;


    productImage.src =
        productImages[currentImageIndex];


    productImage.alt =
        `${product.name} image ${
            currentImageIndex + 1
        }`;


    updateThumbnails();

}


/* =========================
   UPDATE THUMBNAILS
========================= */

function updateThumbnails() {

    const thumbnails =
        document.querySelectorAll(
            ".product-thumbnail"
        );


    thumbnails.forEach(
        function(thumbnail, index) {

            if (
                index ===
                currentImageIndex
            ) {

                thumbnail.classList.add(
                    "active"
                );

            } else {

                thumbnail.classList.remove(
                    "active"
                );

            }

        }
    );

}


/* =========================
   CREATE THUMBNAILS
========================= */

if (thumbnailsContainer) {

    thumbnailsContainer.innerHTML = "";


    productImages.forEach(
        function(image, index) {

            const thumbnail =
                document.createElement(
                    "button"
                );


            thumbnail.type =
                "button";


            thumbnail.className =
                "product-thumbnail";


            thumbnail.innerHTML = `
                <img
                    src="${escapeHtml(image)}"
                    alt="${escapeHtml(product.name)} image ${index + 1}"
                >
            `;


            thumbnail.addEventListener(
                "click",
                function() {

                    showImage(index);

                }
            );


            thumbnailsContainer.appendChild(
                thumbnail
            );

        }
    );

}


/* =========================
   PREVIOUS IMAGE
========================= */

if (previousButton) {

    previousButton.addEventListener(
        "click",
        function() {

            let newIndex =
                currentImageIndex - 1;


            if (newIndex < 0) {

                newIndex =
                    productImages.length - 1;

            }


            showImage(newIndex);

        }
    );

}


/* =========================
   NEXT IMAGE
========================= */

if (nextButton) {

    nextButton.addEventListener(
        "click",
        function() {

            let newIndex =
                currentImageIndex + 1;


            if (
                newIndex >=
                productImages.length
            ) {

                newIndex = 0;

            }


            showImage(newIndex);

        }
    );

}


/* =========================
   DISPLAY PRODUCT
========================= */

if (product) {

    productName.textContent =
        product.name;


    productCategory.textContent =
        product.category;


    productDescription.textContent =
        product.description;


    productMoq.textContent =
        `${product.moq} pieces`;


    productPrice.textContent =
        `₦${product.price.toLocaleString()}`;


    productProduction.textContent =
        product.productionType;


    manufacturerName.textContent =
        product.manufacturerName;
    const makerInline = document.querySelector("#product-maker-inline");
    const makerVerifiedInline = document.querySelector("#product-maker-verified");
    const locationInline = document.querySelector("#product-location-inline");
    const breadcrumbCategory = document.querySelector("#breadcrumb-category");
    const breadcrumbName = document.querySelector("#breadcrumb-name");
    if (makerInline) makerInline.textContent = product.manufacturerName;
    if (makerVerifiedInline) makerVerifiedInline.hidden = !product.manufacturer.verified;
    if (locationInline) locationInline.textContent = product.manufacturer.location || "Location not available";
    if (breadcrumbCategory) breadcrumbCategory.textContent = product.category || "Products";
    if (breadcrumbName) breadcrumbName.textContent = product.name;
    const manufacturerVerified = document.querySelector("#manufacturer-verified");
    if (manufacturerVerified) manufacturerVerified.hidden = !product.manufacturer.verified;


    fullDescription.textContent =
        product.description;


    /* =========================
       FIND MANUFACTURER
    ========================= */

    const manufacturer = {
        location: product.manufacturer.location,
        id: product.manufacturer.id
    };

    /* =========================
       MESSAGE BUTTON
    ========================= */

    const messageButton = document.querySelector("#message-button");

    if (messageButton) {

        const viewer = JSON.parse(localStorage.getItem("manufaCurrentUser"));

        if (!viewer || !getToken()) {

            messageButton.textContent = "Log in to message this manufacturer";
            messageButton.href = "login.html";

        } else if (viewer.accountType === "brand" || (viewer.accountType === "manufacturer" && Number(product.manufacturer.userId) !== Number(viewer.id))) {

            messageButton.href =
                "messages.html?with=" + product.manufacturer.id +
                "&product=" + encodeURIComponent(product.name);

        } else {

            // Manufacturers cannot start a conversation with themselves.
            messageButton.style.display = "none";

        }
    }


    if (manufacturer) {

        manufacturerLocation.textContent =
            manufacturer.location;


        manufacturerLink.href =
            `manufacturer.html?id=${manufacturer.id}`;

    } else {

        manufacturerLocation.textContent =
            "Location not available";

        manufacturerLink.style.display =
            "none";

    }


    /* =========================
       SHOW FIRST IMAGE
    ========================= */

    showImage(0);

}

})();
