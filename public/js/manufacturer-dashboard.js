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
   BUSINESS NAME
========================= */

const currentManufacturerName =
    document.querySelector("#current-manufacturer-name");

if (currentManufacturerName) {

    currentManufacturerName.textContent = currentUser.name;

    api("/manufacturers/me")
        .then(function (data) {

            if (data.profile && data.profile.name) {
                currentManufacturerName.textContent = data.profile.name;
            }

        })
        .catch(function () {
            /* keep the account name */
        });

}


/* =========================
   NUMBERS (from the database)
========================= */

const newRequestCount = document.querySelector("#new-request-count");
const activeRequestCount = document.querySelector("#active-request-count");
const productCount = document.querySelector("#product-count");

api("/dashboard")
    .then(function (stats) {

        if (newRequestCount) {
            newRequestCount.textContent = stats.unread;
        }

        if (activeRequestCount) {
            activeRequestCount.textContent = stats.conversations;
        }

        if (productCount) {
            productCount.textContent = stats.products;
        }

    })
    .catch(function () {
        /* leave the zeros */
    });


/* =========================
   RECENT CONVERSATIONS
========================= */

const requestList = document.querySelector("#request-list");

if (requestList) {

    api("/conversations")
        .then(function (data) {

            renderConversationCards(
                requestList,
                data.conversations,
                function (conversation) {
                    return "manufacturer-messages.html?open=" + conversation.id;
                },
                "No conversations yet",
                "When a brand messages you, it will appear here."
            );

        })
        .catch(function () {
            requestList.innerHTML = "";
        });

}
