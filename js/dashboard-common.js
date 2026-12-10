// Draws the "Recent Conversations" cards on both dashboards.
function renderConversationCards(container, conversations, openLink, emptyTitle, emptyText) {

    container.innerHTML = "";

    if (conversations.length === 0) {

        const card = document.createElement("div");
        card.className = "request-card";

        const box = document.createElement("div");
        box.className = "request-info";

        const title = document.createElement("h3");
        title.textContent = emptyTitle;

        const text = document.createElement("p");
        text.textContent = emptyText;

        box.appendChild(title);
        box.appendChild(text);
        card.appendChild(box);
        container.appendChild(card);

        return;
    }

    conversations.slice(0, 5).forEach(function (conversation) {

        const card = document.createElement("div");
        card.className = "request-card";

        const info = document.createElement("div");
        info.className = "request-info";

        const name = document.createElement("h3");
        name.textContent = conversation.name;

        const preview = document.createElement("p");
        preview.textContent = conversation.lastMessage || "";

        info.appendChild(name);
        info.appendChild(preview);

        const side = document.createElement("div");

        if (conversation.unread > 0) {
            const badge = document.createElement("div");
            badge.className = "request-status";
            badge.textContent = conversation.unread + " new";
            side.appendChild(badge);
        }

        const link = document.createElement("a");
        link.className = "view-request";
        link.href = openLink(conversation);
        link.textContent = "Open chat →";
        side.appendChild(link);

        card.appendChild(info);
        card.appendChild(side);
        container.appendChild(card);
    });
}
