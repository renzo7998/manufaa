const currentUser = JSON.parse(localStorage.getItem("manufaCurrentUser"));

if (!currentUser) {
    window.location.href = "login.html";
} else if (!["brand", "manufacturer"].includes(currentUser.accountType)) {
    window.location.href = "index.html";
}

const savedList = document.querySelector("#saved-list");
const savedCount = document.querySelector("#saved-count");
const searchInput = document.querySelector("#saved-search");
const locationFilter = document.querySelector("#saved-location-filter");
const categoryFilter = document.querySelector("#saved-category-filter");
let savedManufacturers = [];

function manufacturerCategories(manufacturer) {
    if (Array.isArray(manufacturer.categories)) return manufacturer.categories.filter(Boolean);
    if (typeof manufacturer.categories === "string") return manufacturer.categories.split(/[•,]/).map(value => value.trim()).filter(Boolean);
    return [];
}

function setupFilterOptions(select, values, label) {
    const previous = select.value;
    const uniqueValues = [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b));
    select.replaceChildren(new Option(`All ${label}`, "all"));
    uniqueValues.forEach(value => select.add(new Option(value, value)));
    select.value = uniqueValues.includes(previous) ? previous : "all";
}

function renderSavedManufacturers() {
    const query = (searchInput?.value || "").trim().toLocaleLowerCase();
    const selectedLocation = locationFilter?.value || "all";
    const selectedCategory = categoryFilter?.value || "all";
    const filtered = savedManufacturers.filter(manufacturer => {
        const categories = manufacturerCategories(manufacturer);
        const searchText = [manufacturer.name, manufacturer.location, ...categories].join(" ").toLocaleLowerCase();
        return (!query || searchText.includes(query))
            && (selectedLocation === "all" || manufacturer.location === selectedLocation)
            && (selectedCategory === "all" || categories.includes(selectedCategory));
    });

    if (savedCount) savedCount.textContent = savedManufacturers.length.toLocaleString();
    savedList.replaceChildren();

    if (savedManufacturers.length === 0) {
        savedList.innerHTML = `
            <div class="empty-state">
                <span class="saved-empty-icon" aria-hidden="true">♡</span>
                <h3>No saved manufacturers yet</h3>
                <p>Save a manufacturer from the marketplace to keep it on your shortlist.</p>
                <a href="marketplace.html" class="find-button">Browse Manufacturers <span>→</span></a>
            </div>`;
        return;
    }

    if (filtered.length === 0) {
        savedList.innerHTML = `<div class="empty-state saved-no-match"><h3>No matches found</h3><p>Try another name, location, or category filter.</p></div>`;
        return;
    }

    filtered.forEach(manufacturer => {
        const categories = manufacturerCategories(manufacturer);
        const card = document.createElement("article");
        card.className = "saved-card";
        const image = manufacturer.profileImage || "";
        const name = escapeHtml(manufacturer.name || "Manufacturer");
        const location = escapeHtml(manufacturer.location || "Location not available");
        const verified = manufacturer.verified === true;
        card.innerHTML = `
            <div class="saved-card-visual ${image ? "has-image" : "no-image"}">
                ${image ? `<img src="${escapeHtml(image)}" alt="${name}" loading="lazy">` : `<span class="saved-monogram" aria-hidden="true">${name.trim().charAt(0).toUpperCase()}</span>`}
                ${verified ? `<span class="saved-verified" title="MANUFA Verified: This business has undergone MANUFA's verification review based on submitted business information and supporting evidence. Verification does not guarantee individual transactions, product quality or order fulfilment.">✓ Verified</span>` : ""}
                <button type="button" class="saved-remove" aria-label="Remove ${name} from saved manufacturers" title="Remove from saved" data-id="${Number(manufacturer.id)}">♡</button>
            </div>
            <div class="saved-card-content">
                <div class="saved-card-heading"><div><h2>${name}</h2><p class="saved-location">⌖ ${location}</p></div>${verified ? `<span class="saved-verified-inline" title="MANUFA Verified: This business has undergone MANUFA's verification review based on submitted business information and supporting evidence. Verification does not guarantee individual transactions, product quality or order fulfilment.">✓</span>` : ""}</div>
                <div class="saved-info">
                    <div><span>MINIMUM ORDER</span><strong>${escapeHtml(String(manufacturer.moq ?? "—"))} pcs</strong></div>
                    <div><span>STARTING PRICE</span><strong>${manufacturer.price == null ? "—" : `₦${Number(manufacturer.price).toLocaleString()}`}</strong></div>
                    <div><span>EXPERIENCE</span><strong>${manufacturer.years == null ? "—" : `${escapeHtml(String(manufacturer.years))} yrs`}</strong></div>
                </div>
                ${categories.length ? `<p class="saved-categories">${categories.map(category => `<span>${escapeHtml(category)}</span>`).join("")}</p>` : ""}
                <div class="saved-actions">
                    <a href="manufacturer.html?id=${encodeURIComponent(manufacturer.id)}" class="view-button">View Profile <span>→</span></a>
                    <a href="messages.html?with=${encodeURIComponent(manufacturer.id)}" class="message-saved">Message <span>↗︎</span></a>
                </div>
            </div>`;

        card.querySelector(".saved-remove").addEventListener("click", async function () {
            this.disabled = true;
            try {
                await api("/saved/" + encodeURIComponent(manufacturer.id), { method: "DELETE" });
                savedManufacturers = savedManufacturers.filter(item => Number(item.id) !== Number(manufacturer.id));
                renderSavedManufacturers();
            } catch (error) {
                alert(error.message);
                this.disabled = false;
            }
        });

        savedList.appendChild(card);
    });
}

async function displaySavedManufacturers() {
    try {
        const data = await api("/saved");
        savedManufacturers = data.manufacturers || [];
        setupFilterOptions(locationFilter, savedManufacturers.map(item => item.location), "locations");
        setupFilterOptions(categoryFilter, savedManufacturers.flatMap(manufacturerCategories), "categories");
        renderSavedManufacturers();
    } catch (error) {
        savedList.innerHTML = `<div class="empty-state"><h3>Saved manufacturers couldn’t be loaded</h3><p>${escapeHtml(error.message || "Please try again.")}</p><button type="button" class="find-button" id="retry-saved">Try again</button></div>`;
        document.querySelector("#retry-saved")?.addEventListener("click", displaySavedManufacturers);
    }
}

searchInput?.addEventListener("input", renderSavedManufacturers);
locationFilter?.addEventListener("change", renderSavedManufacturers);
categoryFilter?.addEventListener("change", renderSavedManufacturers);
displaySavedManufacturers();
