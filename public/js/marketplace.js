// ===============================
// HEADER AUTHIGATION
// ===============================

const headerActions =
    document.querySelector("#header-actions");

const currentUser =
    JSON.parse(
        localStorage.getItem("manufaCurrentUser")
    );


if (headerActions) {

    // ===============================
    // LOGGED OUT
    // ===============================

    if (!currentUser) {

        headerActions.innerHTML = `

            <a href="login.html">
                Login
            </a>

            <a
                href="signup.html"
                class="signup-btn"
            >
                Sign Up
            </a>

        `;

    }


    // ===============================
    // LOGGED IN
    // ===============================

    else {

        const dashboardPage =
            currentUser.accountType === "brand"
                ? "brand-dashboard.html"
                : "manufacturer-dashboard.html";

        const profilePage =
            currentUser.accountType === "brand"
                ? "brand-profile.html"
                : "manufacturer-profile.html";


        headerActions.innerHTML = `

            <a href="${dashboardPage}">
                Dashboard
            </a>

            <a
                href="${profilePage}"
                class="signup-btn"
            >
                Profile
            </a>

        `;

    }

}
// ===============================
// MANUFACTURER DATA (from the server)
// ===============================

let manufacturers = [];

// Authenticated brands and manufacturers can save manufacturers.
const marketViewer = JSON.parse(localStorage.getItem("manufaCurrentUser"));
const viewerCanSave = !!marketViewer && ["brand", "manufacturer"].includes(marketViewer.accountType) && !!getToken();
const savedIds = new Set();

function saveButtonHtml(manufacturer) {

    if (!viewerCanSave) {
        return "";
    }

    const saved = savedIds.has(manufacturer.id);

    return `
        <button
            type="button"
            class="save-manufacturer${saved ? " is-saved" : ""}"
            data-id="${manufacturer.id}"
        >${saved ? "♥ Saved" : "♡ Save"}</button>
    `;
}

// Arriving from the home page: ?search=...&category=hoodies
function applyUrlFilters() {

    const params = new URLSearchParams(window.location.search);

    const search = params.get("search");
    const category = (params.get("category") || "").toLowerCase();

    if (search) {
        searchInput.value = search;
    }

    if (category) {
        categoryFilters.forEach(function (filter) {
            if (filter.value === category) {
                filter.checked = true;
            }
        });
    }
    syncCategoryChips();
}

function syncCategoryChips() {
    const selected = Array.from(categoryFilters).filter(function (filter) { return filter.checked; });
    categoryChips.forEach(function (chip) {
        const active = selected.length === 1
            ? chip.dataset.category === selected[0].value
            : selected.length === 0 && chip.dataset.category === "";
        chip.classList.toggle("active", active);
        chip.setAttribute("aria-pressed", String(active));
    });
}

async function loadManufacturers() {

    try {

        const data = await api("/manufacturers");

        manufacturers =
            data.manufacturers.map(function(profile) {

                return {
                    id: profile.id,
                    userId: profile.userId,
                    name: profile.name,
                    location: profile.location,
                    categories: profile.categories.length
                        ? profile.categories
                        : ["General Manufacturing"],
                    moq: profile.moq || 0,
                    price: profile.price || 0,
                    rating: profile.rating || 0,
                    verified: profile.verified === true,
                    responseRate: profile.responseRate || 0,
                    years: profile.years || 0,
                    profileImage: profile.profileImage || ""
                };

            });

        if (viewerCanSave) {

            try {
                const savedData = await api("/saved/ids");
                savedData.ids.forEach(function (id) { savedIds.add(id); });
            } catch (error) { /* saving is optional */ }

        }

        applyUrlFilters();

        filterManufacturers();

    } catch (error) {

        manufacturerList.innerHTML = `
            <div class="no-results">
                Could not load manufacturers. Please refresh the page.
            </div>
        `;

    }

}


// ===============================
// SELECT HTML ELEMENTS
// ===============================

const manufacturerList =
    document.querySelector("#manufacturer-list");

const resultsCount =
    document.querySelector("#results-count");

const searchInput =
    document.querySelector("#manufacturer-search");

const searchForm =
    document.querySelector("#marketplace-search-form");

const categoryChips =
    document.querySelectorAll(".market-category-chip");

const categoryFilters =
    document.querySelectorAll(
        '.filter-group input[type="checkbox"][value]'
    );

const locationFilter =
    document.querySelector("#location-filter");

const moqFilter =
    document.querySelector("#moq-filter");

const verifiedFilter =
    document.querySelector("#verified-filter");

const resetFilters =
    document.querySelector("#reset-filters");

const sortManufacturersBy =
    document.querySelector("#sort-manufacturers");


// ===============================
// DISPLAY MANUFACTURERS
// ===============================

function displayManufacturers(list) {

    manufacturerList.innerHTML = "";

    if (list.length === 0) {

        manufacturerList.innerHTML = `
            <div class="no-results">
                No manufacturers found.
            </div>
        `;

        resultsCount.textContent = "Showing 0 manufacturers";

        return;
    }


    resultsCount.textContent =
        `Showing ${list.length} manufacturer${list.length > 1 ? "s" : ""}`;


    list.forEach(function(manufacturer) {

        const card = document.createElement("div");

        card.classList.add("manufacturer-card");


        card.innerHTML = `

           <div class="manufacturer-image">

    ${
        manufacturer.profileImage
        ? `<img
            src="${escapeHtml(manufacturer.profileImage)}"
            alt="${escapeHtml(manufacturer.name)}"
        >`
        : "Manufacturer Image"
    }

</div>
            <div class="manufacturer-info">

                <div class="manufacturer-name">

                    <h3>${escapeHtml(manufacturer.name)}</h3>

                    ${
                        manufacturer.verified
                        ? `<span class="verified-badge" title="MANUFA Verified: This business has undergone MANUFA's verification review based on submitted business information and supporting evidence. Verification does not guarantee individual transactions, product quality or order fulfilment.">✓ Verified</span>`
                        : ""
                    }
                    ${manufacturer.premium ? `<span class="premium-badge">Premium</span>` : ""}

                </div>


                <p class="manufacturer-location">
                    📍 ${escapeHtml(manufacturer.location)}
                </p>


                <div class="manufacturer-details">

                    <div class="detail">
                        <span>MOQ</span>
                        <strong>${manufacturer.moq} pieces</strong>
                    </div>


                    <div class="detail">
                        <span>Starting Price</span>
                        <strong>₦${manufacturer.price.toLocaleString()}</strong>
                    </div>


                    <div class="detail">
                        <span>Rating</span>
                        <strong>⭐ ${manufacturer.rating}</strong>
                    </div>


                    <div class="detail">
                        <span>Response Rate</span>
                        <strong>${manufacturer.responseRate}%</strong>
                    </div>

                </div>


                <div class="manufacturer-extra">

                    <span>
                        🏭 ${manufacturer.years} years
                    </span>

                    <span>
                        ${escapeHtml(manufacturer.categories.join(" • "))}
                    </span>

                </div>

                    <button
                          class="view-manufacturer"
                          data-id="${manufacturer.id}"
                        >
                            View Manufacturer
                    </button>

                    ${saveButtonHtml(manufacturer)}

                </div>
        `;


        manufacturerList.appendChild(card);

    });
}



// ===============================
// SEARCH MANUFACTURERS
// ===============================

function filterManufacturers() {

    const searchTerm =
        searchInput.value.toLowerCase().trim();


    // Get selected categories
    const selectedCategories = [];

    categoryFilters.forEach(function(filter) {

        if (filter.checked) {
            selectedCategories.push(filter.value);
        }

    });


    // Get selected location
    const selectedLocation =
        locationFilter.value;


    // Get selected MOQ
    const selectedMoq =
        moqFilter.value;


    // Check verification
    const onlyVerified =
        verifiedFilter.checked;


    const filteredManufacturers =
        manufacturers.filter(function(manufacturer) {

            // SEARCH
            const matchesSearch =
    manufacturer.name
        .toLowerCase()
        .includes(searchTerm)

    ||

    manufacturer.location
        .toLowerCase()
        .includes(searchTerm)

    ||

    manufacturer.categories.some(
        function(category) {

            return category
                .toLowerCase()
                .includes(searchTerm);

        }
    );

            // CATEGORY
            const matchesCategory =
              selectedCategories.length === 0 ||
              selectedCategories.some(function(category) {

               return manufacturer.categories.some(function(item) {
                    return item.toLowerCase() === category;
                });

    });


            // LOCATION
            const matchesLocation =
                selectedLocation === "all" ||
                manufacturer.location
                    .toLowerCase()
                    .includes(selectedLocation);


            // MOQ
            const matchesMoq =
                selectedMoq === "all" ||
                manufacturer.moq <= Number(selectedMoq);


            // VERIFIED
            const matchesVerified =
                !onlyVerified ||
                manufacturer.verified === true;


            return (
                matchesSearch &&
                matchesCategory &&
                matchesLocation &&
                matchesMoq &&
                matchesVerified
            );

        });


    const sortedManufacturers = filteredManufacturers.slice();
    switch (sortManufacturersBy.value) {
        case "price-low": sortedManufacturers.sort(function (a, b) { return a.price - b.price; }); break;
        case "moq-low": sortedManufacturers.sort(function (a, b) { return a.moq - b.moq; }); break;
        case "rating-high": sortedManufacturers.sort(function (a, b) { return b.rating - a.rating; }); break;
    }
    displayManufacturers(sortedManufacturers);
}


// ===============================
// SEARCH FORM
// ===============================

searchForm.addEventListener("submit", function(event) {
    event.preventDefault();
    filterManufacturers();
});

categoryFilters.forEach(function(filter) {

    filter.addEventListener("change", function() {
        syncCategoryChips();
        filterManufacturers();
    });

});

categoryChips.forEach(function(chip) {
    chip.addEventListener("click", function() {
        categoryFilters.forEach(function(filter) {
            filter.checked = chip.dataset.category !== "" && filter.value === chip.dataset.category;
        });
        syncCategoryChips();
        filterManufacturers();
    });
});


locationFilter.addEventListener("change", function() {

    filterManufacturers();

});


moqFilter.addEventListener("change", function() {

    filterManufacturers();

});


verifiedFilter.addEventListener("change", function() {

    filterManufacturers();

});

sortManufacturersBy.addEventListener("change", filterManufacturers);

resetFilters.addEventListener("click", function() {

    searchInput.value = "";

    categoryFilters.forEach(function(filter) {

        filter.checked = false;

    });

    syncCategoryChips();

    locationFilter.value = "all";

    moqFilter.value = "all";

    verifiedFilter.checked = false;

    filterManufacturers();

});
manufacturerList.addEventListener("click", function(event) {

    const button = event.target.closest(".view-manufacturer");

    if (!button) {
        return;
    }

    const manufacturerId = button.dataset.id;

    window.location.href =
        `manufacturer.html?id=${manufacturerId}`;

});


// ===============================
// LOAD ON PAGE OPEN
// ===============================

loadManufacturers();


// ===============================
// SAVE / UNSAVE A MANUFACTURER
// ===============================

manufacturerList.addEventListener("click", async function(event) {

    const button = event.target.closest(".save-manufacturer");

    if (!button) {
        return;
    }

    const id = Number(button.dataset.id);
    const wasSaved = savedIds.has(id);

    button.disabled = true;

    try {

        await api("/saved/" + id, { method: wasSaved ? "DELETE" : "PUT" });

        if (wasSaved) {
            savedIds.delete(id);
        } else {
            savedIds.add(id);
        }

        button.classList.toggle("is-saved", !wasSaved);
        button.textContent = wasSaved ? "♡ Save" : "♥ Saved";

    } catch (error) {

        alert(error.message);

    } finally {

        button.disabled = false;

    }

});

// Mobile filter drawer controls (filters themselves remain the existing live filters).
(function () {
  const open = document.getElementById("filter-open");
  const close = document.getElementById("filter-close");
  const overlay = document.getElementById("filter-overlay");
  if (!open) return;
  function setOpen(value) {
    document.body.classList.toggle("filters-open", value);
    open.setAttribute("aria-expanded", value ? "true" : "false");
  }
  open.addEventListener("click", () => setOpen(true));
  [close, overlay].forEach(el => el && el.addEventListener("click", () => setOpen(false)));
  document.addEventListener("keydown", e => { if (e.key === "Escape") setOpen(false); });
  document.getElementById("apply-filters")?.addEventListener("click", () => setOpen(false));
})();
