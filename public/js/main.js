// =====================================================
// HOME PAGE
// =====================================================

/* ---------- hero search sends people to the marketplace ---------- */

const heroSearch = document.querySelector("#hero-search");
const homeSessionToken = localStorage.getItem("manfaToken") || sessionStorage.getItem("manfaToken");
let homeUser = null;
try { homeUser = JSON.parse(localStorage.getItem("manufaCurrentUser") || "null"); } catch (error) { homeUser = null; }
const homeIsAuthenticated = !!homeSessionToken && !!homeUser && ["brand", "manufacturer"].includes(homeUser.accountType);

if (heroSearch) {

    heroSearch.addEventListener("submit", function (event) {

        event.preventDefault();

        const params = new URLSearchParams();

        const query = document.querySelector("#hero-query").value.trim();
        const category = document.querySelector("#hero-category").value;

        if (query) params.set("search", query);
        if (category) params.set("category", category);

        const text = params.toString();

        window.location.href = "marketplace.html" + (text ? "?" + text : "");
    });
}

function goToMarketplaceSearch(query) {
    const params = new URLSearchParams();
    if (query && query.trim()) params.set("search", query.trim());
    const text = params.toString();
    window.location.href = "marketplace.html" + (text ? "?" + text : "");
}

const homeNavSearch = document.querySelector("#home-nav-search");
if (homeNavSearch) {
    homeNavSearch.addEventListener("submit", function (event) {
        event.preventDefault();
        goToMarketplaceSearch(document.querySelector("#home-nav-query").value);
    });
}

const homeMenuToggle = document.querySelector("#home-menu-toggle");
const homeHeader = document.querySelector(".home-page .navbar");
if (homeMenuToggle && homeHeader) {
    const homeNav = homeHeader.querySelector("nav");
    homeMenuToggle.setAttribute("aria-controls", "home-navigation");
    let homeNavOverlay = document.querySelector("#home-nav-overlay");
    if (!homeNavOverlay) {
        homeNavOverlay = document.createElement("button");
        homeNavOverlay.id = "home-nav-overlay";
        homeNavOverlay.className = "home-nav-overlay";
        homeNavOverlay.type = "button";
        homeNavOverlay.setAttribute("aria-label", "Close navigation");
        homeHeader.insertAdjacentElement("afterend", homeNavOverlay);
    }

    function closeHomeNavigation() {
        homeHeader.classList.remove("open");
        document.body.classList.remove("home-nav-open");
        homeMenuToggle.setAttribute("aria-expanded", "false");
        homeMenuToggle.setAttribute("aria-label", "Open navigation");
        homeMenuToggle.textContent = "☰";
    }

    homeMenuToggle.addEventListener("click", function () {
        const isOpen = !homeHeader.classList.contains("open");
        if (isOpen) {
            homeHeader.classList.add("open");
            document.body.classList.add("home-nav-open");
        } else {
            closeHomeNavigation();
        }
        homeMenuToggle.setAttribute("aria-expanded", String(isOpen));
        homeMenuToggle.setAttribute("aria-label", isOpen ? "Close navigation" : "Open navigation");
        homeMenuToggle.textContent = isOpen ? "×" : "☰";
    });
    homeNavOverlay.addEventListener("click", closeHomeNavigation);
    homeHeader.addEventListener("click", function (event) {
        if (event.target.closest(".home-drawer-close")) closeHomeNavigation();
    });
    homeNav?.addEventListener("click", function (event) {
        if (event.target.closest("a")) closeHomeNavigation();
    });
    document.addEventListener("keydown", function (event) {
        if (event.key === "Escape" && homeHeader.classList.contains("open")) closeHomeNavigation();
    });
}


/* ---------- featured manufacturers (real ones only) ---------- */

const featured = document.querySelector("#featured-manufacturers");

function featuredCard(manufacturer) {

    const card = document.createElement("div");
    card.className = "manufacturer-card";

    const image = document.createElement("div");
    image.className = "factory-image";

    if (manufacturer.profileImage) {
        const img = document.createElement("img");
        img.src = manufacturer.profileImage;
        img.alt = manufacturer.name;
        image.appendChild(img);
    } else {
        image.textContent = manufacturer.name.charAt(0).toUpperCase();
    }

    const info = document.createElement("div");
    info.className = "manufacturer-info";

    if (manufacturer.verified) {
        const badge = document.createElement("div");
        badge.className = "verified";
        badge.textContent = "✓ Verified";
        info.appendChild(badge);
    }

    const name = document.createElement("h3");
    name.textContent = manufacturer.name;
    info.appendChild(name);

    const place = document.createElement("p");
    place.textContent = manufacturer.location;
    info.appendChild(place);

    if (manufacturer.categories.length) {
        const categories = document.createElement("p");
        categories.textContent = manufacturer.categories.join(" • ");
        info.appendChild(categories);
    }

    const moq = document.createElement("p");
    moq.textContent = "MOQ: " + manufacturer.moq + " pieces";
    info.appendChild(moq);

    const button = document.createElement("button");
    button.type = "button";
    button.textContent = "View Profile";
    button.addEventListener("click", function () {
        window.location.href = "manufacturer.html?id=" + manufacturer.id;
    });
    info.appendChild(button);

    card.appendChild(image);
    card.appendChild(info);

    return card;
}

if (featured) {

    api("/manufacturers")
        .then(function (data) {

            featured.innerHTML = "";

            if (data.manufacturers.length === 0) {

                featured.innerHTML = `
                    <div class="empty-featured">
                        <h3>No manufacturers have joined yet</h3>
                        <p>
                            MANUFA is brand new. Be one of the first
                            manufacturers to list your factory.
                        </p>
                        <a href="${homeIsAuthenticated ? (homeUser.accountType === "manufacturer" ? "manufacturer-products.html" : "marketplace.html") : "signup.html"}">${homeIsAuthenticated ? (homeUser.accountType === "manufacturer" ? "Manage your products" : "Explore the marketplace") : "Join as a manufacturer"}</a>
                    </div>
                `;

                return;
            }

            data.manufacturers.slice(0, 4).forEach(function (manufacturer) {
                featured.appendChild(featuredCard(manufacturer));
            });

        })
        .catch(function () {
            featured.innerHTML = "";
        });
}

// Featured products come from the public catalog; never show invented inventory.
const featuredProducts = document.querySelector("#featured-products");
if (featuredProducts) {
    api("/products")
        .then(function (data) {
            featuredProducts.replaceChildren();
            const products = (data.products || []).slice(0, 3);
            if (!products.length) {
                featuredProducts.innerHTML = homeIsAuthenticated
                    ? '<div class="featured-placeholder">New product listings are on the way. <a href="marketplace.html">Explore the marketplace</a> while manufacturers prepare their next releases.</div>'
                    : '<div class="featured-placeholder">New product listings are on the way. <a href="signup.html">Join MANUFA</a> to get started.</div>';
                return;
            }
            products.forEach(function (product) {
                const card = document.createElement("a");
                card.className = "home-product-card";
                card.href = "product.html?id=" + encodeURIComponent(product.id);
                if (product.image) {
                    const image = document.createElement("img");
                    image.src = product.image;
                    image.alt = product.name;
                    image.loading = "lazy";
                    card.appendChild(image);
                } else {
                    const image = document.createElement("div");
                    image.className = "home-product-placeholder";
                    image.textContent = "MANUFA";
                    card.appendChild(image);
                }
                const category = document.createElement("span");
                category.textContent = product.category || "MADE TO ORDER";
                const name = document.createElement("b");
                name.textContent = product.name;
                const details = document.createElement("small");
                details.textContent = "MOQ: " + (product.moq || "Ask manufacturer");
                card.append(category, name, details);
                featuredProducts.appendChild(card);
            });
        })
        .catch(function () {
            featuredProducts.innerHTML = '<div class="featured-placeholder">Explore the marketplace to discover available products.</div>';
        });
}
