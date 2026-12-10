// =====================================================
// HOME PAGE
// =====================================================

/* ---------- hero search sends people to the marketplace ---------- */

const heroSearch = document.querySelector("#hero-search");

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
                        <a href="signup.html">Join as a manufacturer</a>
                    </div>
                `;

                return;
            }

            data.manufacturers.slice(0, 3).forEach(function (manufacturer) {
                featured.appendChild(featuredCard(manufacturer));
            });

        })
        .catch(function () {
            featured.innerHTML = "";
        });
}
