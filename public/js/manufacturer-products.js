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
    window.location.href = "brand-dashboard.html";
}


/* =========================
   FORM
========================= */

const productForm = document.querySelector("#product-form");
const productNameInput = document.querySelector("#product-name");
const categoryInput = document.querySelector("#category");
const descriptionInput = document.querySelector("#description");
const imageInput = document.querySelector("#product-image");
const moqInput = document.querySelector("#moq");
const priceInput = document.querySelector("#price");
const productionTypeInput = document.querySelector("#production-type");
const imagePreviews = document.querySelector("#image-previews");

const MAX_IMAGES = 6;
const MAX_IMAGE_SIZE = 2 * 1024 * 1024;


/* =========================
   SELECTED IMAGES
   Every new selection is ADDED to the ones
   already chosen (up to 6), not replaced.
========================= */

let selectedImages = [];   // { key, dataUrl }

function readFile(file) {

    return new Promise(function (resolve, reject) {

        const reader = new FileReader();

        reader.onload = function (event) {
            resolve(event.target.result);
        };

        reader.onerror = function () {
            reject(new Error("Could not read image."));
        };

        reader.readAsDataURL(file);

    });

}

function renderImagePreviews() {

    imagePreviews.innerHTML = "";

    selectedImages.forEach(function (image, index) {

        const box = document.createElement("div");
        box.className = "image-preview";

        const img = document.createElement("img");
        img.src = image.dataUrl;
        img.alt = "Selected image " + (index + 1);

        const remove = document.createElement("button");
        remove.type = "button";
        remove.className = "image-remove";
        remove.setAttribute("aria-label", "Remove image");
        remove.textContent = "×";
        remove.addEventListener("click", function () {
            selectedImages.splice(index, 1);
            renderImagePreviews();
        });

        box.appendChild(img);
        box.appendChild(remove);

        if (index === 0) {
            const label = document.createElement("span");
            label.className = "image-main-label";
            label.textContent = "Main";
            box.appendChild(label);
        }

        imagePreviews.appendChild(box);

    });

    const note = document.querySelector("#image-count-note");

    if (note) {
        note.textContent =
            selectedImages.length + " of " + MAX_IMAGES + " images selected";
    }

}

imageInput.addEventListener("change", async function () {

    const files = Array.from(imageInput.files);

    imageInput.value = "";   // so picking the same file again still works

    for (let file of files) {

        try { file = await window.manufaPrepareImage(file); } catch (error) { alert(error.message); continue; }

        if (selectedImages.length >= MAX_IMAGES) {
            alert("You can upload a maximum of " + MAX_IMAGES + " images.");
            break;
        }

        if (!/^image\/(png|jpeg|webp|gif)$/i.test(file.type)) {
            alert('"' + file.name + '" is not a valid image.');
            continue;
        }

        if (file.size > MAX_IMAGE_SIZE) {
            alert('"' + file.name + '" is larger than 2MB.');
            continue;
        }

        const key = file.name + "|" + file.size + "|" + file.lastModified;

        if (selectedImages.some(function (image) { return image.key === key; })) {
            continue;   // already added
        }

        try {
            selectedImages.push({ key: key, dataUrl: await readFile(file) });
        } catch (error) {
            alert(error.message);
        }

    }

    renderImagePreviews();

});

renderImagePreviews();


/* =========================
   PRODUCT DISPLAY (MY CATALOG)
========================= */

const productsList = document.querySelector("#products-list");
const productCount = document.querySelector("#product-count");

function addText(parent, tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    element.textContent = text;
    parent.appendChild(element);
    return element;
}

function detailLine(label, value) {
    const span = document.createElement("span");
    span.appendChild(document.createTextNode(label + " "));
    const strong = document.createElement("strong");
    strong.textContent = value;
    span.appendChild(strong);
    return span;
}

async function displayProducts() {

    let products = [];

    try {
        const data = await api("/products/mine");
        products = data.products;
    } catch (error) {
        alert(error.message);
    }

    if (productCount) {
        productCount.textContent =
            products.length + (products.length === 1 ? " product" : " products");
    }

    productsList.innerHTML = "";

    if (products.length === 0) {

        productsList.innerHTML = `
            <div class="empty-products">
                <h3>No products yet</h3>
                <p>
                    Add your first product above
                    to showcase your manufacturing services.
                </p>
            </div>
        `;

        return;
    }

    products.forEach(function (product) {

        const card = document.createElement("div");
        card.className = "managed-product-card";
        card.dataset.id = product.id;
        card.tabIndex = 0;
        card.setAttribute("role", "link");
        card.setAttribute("aria-label", "View " + product.name);
        const openProduct = function () {
            window.location.href = "product.html?id=" + encodeURIComponent(product.id);
        };
        card.addEventListener("click", function (event) {
            if (event.target.closest("button, a")) return;
            openProduct();
        });
        card.addEventListener("keydown", function (event) {
            if ((event.key === "Enter" || event.key === " ") && event.target === card) {
                event.preventDefault();
                openProduct();
            }
        });

        const imageBox = document.createElement("div");
        imageBox.className = "managed-product-image";
        const img = document.createElement("img");
        img.src = product.image;
        img.alt = product.name;
        imageBox.appendChild(img);

        const info = document.createElement("div");
        info.className = "managed-product-info";

        addText(info, "span", "managed-product-category", product.category);
        addText(info, "h3", "", product.name);
        addText(info, "p", "", product.description);

        const details = document.createElement("div");
        details.className = "managed-product-details";
        details.appendChild(detailLine("MOQ:", String(product.moq)));
        details.appendChild(detailLine("From:", "₦" + product.price.toLocaleString()));
        info.appendChild(details);

        const actions = document.createElement("div");
        actions.className = "managed-product-actions";

        const deleteButton = document.createElement("button");
        deleteButton.type = "button";
        deleteButton.className = "delete-product";
        deleteButton.textContent = "Delete";

        deleteButton.addEventListener("click", async function () {

            if (!confirm("Are you sure you want to delete this product?")) {
                return;
            }

            try {
                await api("/products/" + product.id, { method: "DELETE" });
                displayProducts();
            } catch (error) {
                alert(error.message);
            }

        });

        const viewLink = document.createElement("a");
        viewLink.className = "managed-product-view";
        viewLink.href = "product.html?id=" + encodeURIComponent(product.id);
        viewLink.textContent = "View product";
        actions.appendChild(viewLink);
        actions.appendChild(deleteButton);
        info.appendChild(actions);

        card.appendChild(imageBox);
        card.appendChild(info);
        productsList.appendChild(card);

    });

}



/* =========================
   CATALOG / ADD PRODUCT VIEWS
========================= */
const addProductPanel = document.querySelector("#add-product-panel");
const openAddProductButton = document.querySelector("#open-add-product");
const cancelAddProductButton = document.querySelector("#cancel-add-product");
const catalogSection = document.querySelector("#catalog");

function showCatalog() {
    addProductPanel.hidden = true;
    catalogSection.hidden = false;
    window.scrollTo({ top: 0, behavior: "smooth" });
}

function showAddProductForm() {
    catalogSection.hidden = true;
    addProductPanel.hidden = false;
    window.scrollTo({ top: 0, behavior: "smooth" });
    productNameInput.focus();
}

openAddProductButton.addEventListener("click", showAddProductForm);
cancelAddProductButton.addEventListener("click", showCatalog);


/* =========================
   ADD PRODUCT
========================= */

productForm.addEventListener("submit", async function (event) {

    event.preventDefault();

    const body = {
        name: productNameInput.value.trim(),
        category: categoryInput.value.trim(),
        description: descriptionInput.value.trim(),
        moq: moqInput.value.trim(),
        price: priceInput.value.trim(),
        productionType: productionTypeInput.value.trim(),
        images: selectedImages.map(function (image) { return image.dataUrl; })
    };

    if (
        !body.name ||
        !body.category ||
        !body.description ||
        !body.moq ||
        !body.price ||
        !body.productionType
    ) {
        alert("Please fill in all fields.");
        return;
    }

    if (body.images.length === 0) {
        alert("Please select at least one product image.");
        return;
    }

    const button = productForm.querySelector('button[type="submit"]');
    button.disabled = true;

    try {

        const data = await api("/products", {
            method: "POST",
            body: body
        });

        productForm.reset();
        selectedImages = [];
        renderImagePreviews();

        await displayProducts();

        // Return to the catalog after a successful save.
        showCatalog();

        const newCard = productsList.querySelector(
            '[data-id="' + data.product.id + '"]'
        );

        if (newCard) {
            newCard.classList.add("just-added");
        }

    } catch (error) {

        alert(error.message);

    } finally {

        button.disabled = false;

    }

});


/* =========================
   LOAD PRODUCTS
========================= */

displayProducts();
