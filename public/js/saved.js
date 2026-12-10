const currentUser =
    JSON.parse(
        localStorage.getItem("manufaCurrentUser")
    );

if (!currentUser) {
    window.location.href = "login.html";
} else if (currentUser.accountType !== "brand") {
    window.location.href = "manufacturer-dashboard.html";
}

const savedList = document.querySelector("#saved-list");

async function displaySavedManufacturers() {

    let manufacturers = [];

    try {
        const data = await api("/saved");
        manufacturers = data.manufacturers;
    } catch (error) {
        alert(error.message);
    }

    savedList.innerHTML = "";

    if (manufacturers.length === 0) {

        savedList.innerHTML = `
            <div class="empty-state">
                <h3>No saved manufacturers yet</h3>
                <p>
                    Tap Save on a manufacturer in the marketplace
                    and it will appear here.
                </p>
                <a href="marketplace.html" class="find-button">
                    Browse Manufacturers
                </a>
            </div>
        `;

        return;
    }

    manufacturers.forEach(function (manufacturer) {

        const card = document.createElement("div");
        card.classList.add("saved-card");

        card.innerHTML = `
            <h3>${escapeHtml(manufacturer.name)}</h3>
            <p class="saved-location">${escapeHtml(manufacturer.location)}</p>
            <div class="saved-info">
                <div>
                    <span>MOQ</span>
                    <strong>${manufacturer.moq}</strong>
                </div>
                <div>
                    <span>Starting Price</span>
                    <strong>₦${Number(manufacturer.price).toLocaleString()}</strong>
                </div>
                <div>
                    <span>Years</span>
                    <strong>${manufacturer.years}</strong>
                </div>
            </div>
            <div class="saved-actions">
                <a href="manufacturer.html?id=${manufacturer.id}" class="view-button">
                    View Manufacturer
                </a>
                <a href="messages.html?with=${manufacturer.id}" class="view-button">
                    Message
                </a>
                <button class="remove-button" data-id="${manufacturer.id}">
                    Remove
                </button>
            </div>
        `;

        card.querySelector(".remove-button").addEventListener("click", async function () {

            try {
                await api("/saved/" + manufacturer.id, { method: "DELETE" });
                displaySavedManufacturers();
            } catch (error) {
                alert(error.message);
            }

        });

        savedList.appendChild(card);
    });
}

displaySavedManufacturers();
