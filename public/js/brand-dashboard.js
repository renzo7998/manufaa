const currentUser =
    JSON.parse(
        localStorage.getItem("manufaCurrentUser")
    );

if (!currentUser) {
    window.location.href = "login.html";
} else if (currentUser.accountType !== "brand") {
    window.location.href = "manufacturer-dashboard.html";
}


/* =========================
   BRAND NAME
========================= */

const currentUserName =
    document.querySelector("#current-user-name");

if (currentUserName) {

    currentUserName.textContent = currentUser.name;

    api("/brands/me")
        .then(function (data) {

            if (data.profile && data.profile.brandName) {
                currentUserName.textContent = data.profile.brandName;
            }

        })
        .catch(function () {
            /* keep the account name */
        });

}


/* =========================
   NUMBERS (from the database)
========================= */

const requestCount = document.querySelector("#request-count");
const messageCount = document.querySelector("#message-count");

api("/dashboard")
    .then(function (stats) {

        if (requestCount) {
            requestCount.textContent = stats.conversations;
        }

        if (messageCount) {
            messageCount.textContent = stats.unread;
        }

    })
    .catch(function () {
        /* leave the zeros */
    });

const quoteCount = document.querySelector("#quote-count");
if (quoteCount) {
    api("/quotes")
        .then(function (data) { quoteCount.textContent = (data.quotes || []).length; })
        .catch(function () { quoteCount.textContent = "—"; });
}


/* =========================
   RECENT CONVERSATIONS
========================= */

const conversationCards = document.querySelector(".request-list");

if (conversationCards) {

    api("/conversations")
        .then(function (data) {

            renderConversationCards(
                conversationCards,
                data.conversations,
                function (conversation) {
                    return "messages.html?open=" + conversation.id;
                },
                "No conversations yet",
                "Find a manufacturer and tap Contact Manufacturer to start chatting."
            );

        })
        .catch(function () {
            conversationCards.innerHTML = "";
        });

}
