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

const manufacturerQuoteCount = document.querySelector("#manufacturer-quote-count");
if (manufacturerQuoteCount) {
    api("/quotes")
        .then(function (data) { manufacturerQuoteCount.textContent = (data.quotes || []).length; })
        .catch(function () { manufacturerQuoteCount.textContent = "—"; });
}

api("/manufacturers/me")
    .then(function (data) {
        const profile = data.profile || {};
        const responseRate = document.querySelector("#manufacturer-response-rate");
        const rating = document.querySelector("#manufacturer-dashboard-rating");
        if (responseRate) responseRate.textContent = Number(profile.responseRate || 0) + "%";
        if (rating) rating.textContent = Number(profile.rating || 0).toFixed(1);
    })
    .catch(function () {});

api("/manufacturer-plans/me")
    .then(function (data) {
        const name=document.querySelector("#manufacturer-plan-name");
        const detail=document.querySelector("#manufacturer-plan-detail");
        if(!name||!detail)return;
        const plan=(data.currentPlan||"starter").replace(/^./,letter=>letter.toUpperCase());
        name.textContent=plan;
        const verification=data.verification?.status;
        const expiration=data.subscription?.ends_at||data.verification?.expiresAt;
        const expiryText=expiration?new Date(String(expiration).replace(" ","T")+"Z").toLocaleDateString():"No expiry";
        const days=data.remainingDays==null?"":` · ${data.remainingDays} days left`;
        const status=data.currentPlan==="starter"?(data.subscriptionStatus==="expired"?"Expired · Starter restored":"Free plan"):data.subscriptionStatus==="active"?(verification==="pending"&&data.currentPlan==="verified"?"Paid · verification under review":"Active"):data.subscriptionStatus;
        detail.textContent=`${status} · Expires ${expiryText}${days} →`;
    })
    .catch(function () {
        const detail=document.querySelector("#manufacturer-plan-detail");
        if(detail)detail.textContent="View plan status and features →";
    });


/* =========================
   RECENT CONVERSATIONS
========================= */

const requestList = document.querySelector("#request-list");

if (requestList) {
    function refreshRecentConversations() {
        return api("/conversations")
            .then(function (data) {
            renderConversationCards(
                requestList,
                data.conversations || [],
                function (conversation) {
                    return "messages.html?open=" + conversation.id;
                },
                "No conversations yet",
                "When a brand messages you, it will appear here."
            );
        })
        .catch(function (error) {
            const card = document.createElement("div");
            card.className = "request-card";
            const info = document.createElement("div");
            info.className = "request-info";
            const title = document.createElement("h3");
            title.textContent = "Messages could not be loaded";
            const detail = document.createElement("p");
            detail.textContent = error.message || "Check your connection and try again.";
            info.append(title, detail);
            card.appendChild(info);
            requestList.replaceChildren(card);
        });
    }

    refreshRecentConversations();
    window.addEventListener("focus", refreshRecentConversations);
    document.addEventListener("visibilitychange", function () {
        if (document.visibilityState === "visible") refreshRecentConversations();
    });
    window.setInterval(function () {
        if (document.visibilityState === "visible") refreshRecentConversations();
    }, 15000);

    if (typeof io === "function") {
        const socket = window.MANUFA_SOCKET || (window.MANUFA_SOCKET = io(API_BASE_URL, { auth: { token: getToken() } }));
        socket.on("message", refreshRecentConversations);
    }

}
