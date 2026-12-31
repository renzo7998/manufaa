// Shared Brand / Manufacturer messaging UI.
function initChat() {
  const currentUser = JSON.parse(localStorage.getItem("manufaCurrentUser") || "null");
  if (!currentUser) { location.href = "login.html"; return; }
  const isBrand = currentUser.accountType === "brand";
  const homeLink = document.querySelector(".site-nav a[href='index.html']");
  if (homeLink) homeLink.textContent = "Home";
  const $ = s => document.querySelector(s);
  const layout = document.querySelector(".messages-layout");
  const list = $("#conversation-list"), count = $("#conversation-count");
  const empty = $("#empty-chat"), content = $("#chat-content");
  const title = $("#chat-manufacturer, #chat-brand"), status = $("#chat-status");
  const messages = $("#chat-messages"), form = $("#message-form"), input = $("#message-input");
  const sendButton = form?.querySelector('button[type="submit"]');
  const cancelEditButton = $("#cancel-message-edit");
  const imageInput = $("#chat-image-input"), attach = $("#attach-image"), preview = $("#image-preview");
  const back = $("#chat-back"), profileLink = $("#chat-profile-link"), headerAvatar = $("#chat-header-avatar");
  if (!list || !form) return;
  let conversations = [], activeId = null, draft = null, shown = new Set(), selectedImage = null;
  let editingMessage = null;
  let conversationFilter = "all";
  const conversationSearch = $("#conversation-search");

  // In-page image viewer: opens above the conversation without navigating away.
  let imageViewer = document.getElementById("chat-image-viewer");
  if (!imageViewer) {
    imageViewer = document.createElement("div");
    imageViewer.id = "chat-image-viewer";
    imageViewer.className = "chat-image-viewer";
    imageViewer.hidden = true;
    imageViewer.innerHTML = '<button type="button" class="chat-image-viewer-close" aria-label="Close image">×</button><img alt="Expanded chat attachment">';
    document.body.appendChild(imageViewer);
  }
  const viewerImage = imageViewer.querySelector("img");
  function closeImageViewer() { imageViewer.hidden = true; viewerImage.removeAttribute("src"); }
  function openImageViewer(src) { viewerImage.src = src; imageViewer.hidden = false; }
  imageViewer.addEventListener("click", event => { if (event.target === imageViewer || event.target.closest(".chat-image-viewer-close")) closeImageViewer(); });
  document.addEventListener("keydown", event => { if (event.key === "Escape" && !imageViewer.hidden) closeImageViewer(); });

  function initials(name) { return String(name || "?").split(/\s+/).map(x => x[0]).slice(0,2).join("").toUpperCase(); }
  function mobile() { return matchMedia("(max-width: 880px)").matches; }
  function setMobileChat(open) {
    document.querySelector(".messages-layout")?.classList.toggle("chat-open", !!open && mobile());
    document.querySelector(".messages-layout")?.classList.toggle("list-open", !open && mobile());
  }
  function clearPreview() { selectedImage = null; imageInput.value = ""; preview.hidden = true; preview.replaceChildren(); }
  function cancelMessageEdit(restoreDraft = true) {
    if (!editingMessage) return;
    const previousDraft = editingMessage.previousDraft;
    editingMessage = null;
    input.value = restoreDraft ? previousDraft : "";
    input.placeholder = "Write a message...";
    if (sendButton) {
      sendButton.textContent = "Send";
      sendButton.removeAttribute("aria-label");
    }
    if (cancelEditButton) cancelEditButton.hidden = true;
    form.classList.remove("editing-message");
    if (attach) attach.disabled = false;
    if (imageInput) imageInput.disabled = false;
  }
  function requestCancelMessageEdit() {
    if (!editingMessage) return;
    if (input.value !== String(editingMessage.message.text || "") &&
        !window.confirm("Discard your message changes?")) return;
    cancelMessageEdit(true);
  }
  function startMessageEdit(message) {
    if (editingMessage) return;
    closeMessageMenu();
    editingMessage = { message, conversationId: activeId, previousDraft: input.value };
    input.value = message.text || "";
    input.placeholder = "Edit your message...";
    if (sendButton) {
      sendButton.textContent = "✓";
      sendButton.setAttribute("aria-label", "Save edited message");
    }
    if (cancelEditButton) cancelEditButton.hidden = false;
    form.classList.add("editing-message");
    if (attach) attach.disabled = true;
    if (imageInput) imageInput.disabled = true;
    input.focus();
    input.setSelectionRange(input.value.length, input.value.length);
  }
  cancelEditButton?.addEventListener("click", requestCancelMessageEdit);
  async function imagePreview(file) {
    if (!file) return;
    try { file = await window.manufaPrepareImage(file); } catch (error) { alert(error.message); imageInput.value = ""; return; }
    if (file.size > 2 * 1024 * 1024) { alert("Each picture must be under 2MB after conversion."); imageInput.value = ""; return; }
    selectedImage = file;
    const img = document.createElement("img"); img.src = URL.createObjectURL(file); img.alt = "Image preview";
    const cancel = document.createElement("button"); cancel.type = "button"; cancel.textContent = "×"; cancel.setAttribute("aria-label","Remove image");
    cancel.onclick = clearPreview; preview.replaceChildren(img,cancel); preview.hidden = false;
  }
  attach?.addEventListener("click", () => imageInput.click());
  imageInput?.addEventListener("change", () => imagePreview(imageInput.files[0]));
  function toDataUrl(file) {
    return new Promise((resolve,reject) => { const reader = new FileReader(); reader.onload=()=>resolve(reader.result); reader.onerror=reject; reader.readAsDataURL(file); });
  }
  function messageTimestampMs(value) {
    if (value instanceof Date) return value.getTime();
    const raw = String(value || "").trim();
    if (!raw) return NaN;
    const hasTimezone = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(raw);
    return Date.parse(hasTimezone ? raw : raw.replace(" ", "T") + "Z");
  }
  function messageCanBeEdited(message) {
    if (Number(message.senderId) !== Number(currentUser.id)) return false;
    const created = messageTimestampMs(message.createdAt);
    const age = Date.now() - created;
    return Number.isFinite(created) && age >= 0 && age <= 12 * 60 * 60 * 1000;
  }
  function formatMessageTime(value) {
    const timestamp = messageTimestampMs(value);
    if (!Number.isFinite(timestamp)) return "";
    return new Date(timestamp).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  }
  function renderMessageMeta(node, message) {
    let meta = node.querySelector(".chat-message-meta");
    if (!meta) {
      meta = document.createElement("div");
      meta.className = "chat-message-meta";
      node.appendChild(meta);
    }
    meta.replaceChildren();
    if (message.editedAt) {
      const edited = document.createElement("span");
      edited.className = "chat-message-edited";
      edited.textContent = "Edited";
      meta.appendChild(edited);
    }
    const time = formatMessageTime(message.createdAt);
    if (time) {
      const timeNode = document.createElement("time");
      timeNode.textContent = time;
      timeNode.dateTime = new Date(messageTimestampMs(message.createdAt)).toISOString();
      meta.appendChild(timeNode);
    }
  }
  const renderedMessages = new WeakMap();
  function updateMessageNode(message) {
    const node = messages.querySelector(`[data-message-id="${CSS.escape(String(message.id))}"]`);
    if (!node) return;
    const renderedMessage = renderedMessages.get(node);
    if (renderedMessage) Object.assign(renderedMessage, message);
    let paragraph = node.querySelector(".chat-message-text");
    if (message.text) {
      if (!paragraph) {
        paragraph = document.createElement("p");
        paragraph.className = "chat-message-text";
        node.insertBefore(paragraph, node.querySelector(".chat-attachment, .chat-message-meta"));
      }
      paragraph.textContent = message.text;
    } else paragraph?.remove();
    renderMessageMeta(node, message);
  }
  async function copyMessageText(text) {
    let copied = false;
    if (navigator.clipboard?.writeText) {
      try { await navigator.clipboard.writeText(text); copied = true; } catch (error) { /* use the mobile-safe fallback below */ }
    }
    if (!copied) {
      const field = document.createElement("textarea");
      field.value = text;
      field.setAttribute("readonly", "");
      field.style.position = "fixed";
      field.style.opacity = "0";
      field.style.inset = "0 auto auto -9999px";
      document.body.appendChild(field);
      field.focus();
      field.select();
      try { copied = document.execCommand("copy"); } catch (error) { copied = false; }
      field.remove();
    }
    if (copied) {
      if (typeof window.showToast === "function") window.showToast("Message copied", "success");
      else alert("Message copied");
    }
    else alert("Could not copy this message. Select and copy the text manually.");
  }
  function bubble(message) {
    if (shown.has(message.id)) return; shown.add(message.id);
    // Older messages stored image URLs in the text field before imageUrl was
    // added to the message API. Convert that legacy marker into a real image.
    let text = message.text || "";
    let imageUrl = message.imageUrl || "";
    const legacyImage = text.trim().match(/^MANUFA_IMAGE:(https?:\/\/\S+)$/i);
    if (!imageUrl && legacyImage) {
      imageUrl = legacyImage[1];
      text = "";
    }
    message = { ...message, text };
    const node = document.createElement("div");
    node.className = "chat-message " + (Number(message.senderId) === Number(currentUser.id) ? "sent" : "received");
    node.dataset.messageId = message.id;
    renderedMessages.set(node, message);
    if (imageUrl) node.classList.add("has-image");
    if (imageUrl && !text) node.classList.add("image-only");
    if (text) { const t=document.createElement("p"); t.className="chat-message-text"; t.textContent=text; node.appendChild(t); }
    if (imageUrl) {
      const img=document.createElement("img"); img.className="chat-attachment"; img.src=imageUrl; img.alt="Shared image"; img.loading="lazy";
      img.tabIndex = 0;
      img.setAttribute("role", "button");
      img.setAttribute("aria-label", "View image larger");
      const openImage = () => openImageViewer(imageUrl);
      img.addEventListener("click", openImage);
      img.addEventListener("keydown", event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); openImage(); } });
      node.appendChild(img);
    }
    renderMessageMeta(node, message);
    installMessageActions(node, message);
    messages.appendChild(node); messages.scrollTop=messages.scrollHeight;
  }
  let messageActionsNode = null, selectedMessageNode = null, longPressTimer = null;
  function closeMessageMenu() {
    messageActionsNode?.remove();
    selectedMessageNode?.classList.remove("actions-open");
    messageActionsNode = null;
    selectedMessageNode = null;
  }
  function installMessageActions(node, message) {
    const ownMessage = Number(message.senderId) === Number(currentUser.id);
    let startX = 0, startY = 0, pointerHeld = false;
    function openMenu(clientX, clientY) {
      if (editingMessage) return;
      closeMessageMenu();
      const actions = document.createElement("div");
      actions.className = "message-context-menu";
      actions.setAttribute("role", "menu");
      actions.setAttribute("aria-label", "Message actions");
      actions.addEventListener("pointerdown", event => event.stopPropagation());
      if (ownMessage && String(message.text || "").trim() && messageCanBeEdited(message)) {
        const edit = document.createElement("button"); edit.type = "button"; edit.textContent = "Edit"; edit.setAttribute("role", "menuitem");
        edit.addEventListener("click", () => startMessageEdit(message)); actions.appendChild(edit);
      }
      if (String(message.text || "").trim()) {
        const copy = document.createElement("button"); copy.type = "button"; copy.textContent = "Copy text"; copy.setAttribute("role", "menuitem");
        copy.addEventListener("click", () => { closeMessageMenu(); copyMessageText(String(message.text)); });
        actions.appendChild(copy);
      }
      if (ownMessage) {
        const remove = document.createElement("button"); remove.type = "button"; remove.textContent = "Delete"; remove.className = "danger"; remove.setAttribute("role", "menuitem");
        remove.addEventListener("click", async () => {
          closeMessageMenu();
          if (!window.confirm("Delete this message?")) return;
          try { await api(`/conversations/${activeId}/messages/${message.id}`, { method: "DELETE" }); removeMessage(message.id); await loadList(); }
          catch (error) { alert(error.message || "Could not delete message."); }
        }); actions.appendChild(remove);
      }
      if (!actions.childElementCount) return;
      document.body.appendChild(actions);
      const margin = 10;
      const bounds = actions.getBoundingClientRect();
      const width = window.innerWidth || document.documentElement.clientWidth;
      const height = window.innerHeight || document.documentElement.clientHeight;
      let left = Number.isFinite(clientX) ? clientX + 10 : node.getBoundingClientRect().left;
      let top = Number.isFinite(clientY) ? clientY + 10 : node.getBoundingClientRect().bottom + 8;
      if (left + bounds.width > width - margin) left = (Number.isFinite(clientX) ? clientX - bounds.width - 10 : left);
      if (top + bounds.height > height - margin) top = (Number.isFinite(clientY) ? clientY - bounds.height - 10 : height - bounds.height - margin);
      left = Math.max(margin, Math.min(left, width - bounds.width - margin));
      top = Math.max(margin, Math.min(top, height - bounds.height - margin));
      actions.style.left = `${left}px`;
      actions.style.top = `${top}px`;
      node.classList.add("actions-open");
      messageActionsNode = actions;
      selectedMessageNode = node;
      actions.querySelector("button")?.focus({ preventScroll: true });
    }
    node.addEventListener("pointerdown", event => {
      if (event.pointerType === "mouse" || event.button !== 0 || event.target.closest(".chat-attachment")) return;
      pointerHeld = true; startX = event.clientX; startY = event.clientY;
      clearTimeout(longPressTimer);
      longPressTimer = setTimeout(() => { if (pointerHeld) openMenu(startX, startY); }, 520);
    });
    node.addEventListener("pointermove", event => {
      if (pointerHeld && (Math.abs(event.clientX - startX) > 12 || Math.abs(event.clientY - startY) > 12)) {
        clearTimeout(longPressTimer);
        pointerHeld = false;
      }
    });
    ["pointerup", "pointercancel", "pointerleave"].forEach(type => node.addEventListener(type, () => { pointerHeld = false; clearTimeout(longPressTimer); }));
    node.addEventListener("contextmenu", event => { event.preventDefault(); openMenu(event.clientX, event.clientY); });
  }
  function removeMessage(id) {
    messages.querySelector(`[data-message-id="${CSS.escape(String(id))}"]`)?.remove(); shown.delete(id);
  }
  document.addEventListener("pointerdown", event => {
    if (messageActionsNode && !messageActionsNode.contains(event.target)) closeMessageMenu();
  });
  messages?.addEventListener("scroll", closeMessageMenu, { passive: true });
  window.addEventListener("resize", closeMessageMenu);
  document.addEventListener("keydown", event => {
    if (editingMessage && event.key === "Escape") requestCancelMessageEdit();
    else if (event.key === "Escape") closeMessageMenu();
  });
  function showChat(person, profileUrl, image, conversation) {
    layout?.classList.remove("no-chat-selected");
    empty.style.display="none"; content.style.display="flex";
    title.textContent=person || (isBrand?"Manufacturer":"Brand");
    status.textContent=conversation?.otherType === "manufacturer"
      ? (conversation.verified ? "✓ Verified manufacturer" : "Manufacturer")
      : (isBrand ? "Manufacturer" : "Brand");
    profileLink.href=profileUrl || "#";
    headerAvatar.src=image || "";
    headerAvatar.style.display=image?"block":"none";
    setMobileChat(true);
  }
  function showEmptyChat() {
    layout?.classList.add("no-chat-selected");
    activeId = null;

    empty.style.display = "flex";
    content.style.display = "none";

    title.textContent = "";
    status.textContent = "";
    profileLink.href = "#";

    headerAvatar.removeAttribute("src");
    headerAvatar.style.display = "none";

    messages.replaceChildren();
    shown = new Set();

    setMobileChat(false);
}
  function renderList() {
    list.replaceChildren(); const entries=conversations.slice(); count.textContent=entries.length;
    if(draft) entries.unshift({id:"draft",name:draft.name,lastMessage:"New conversation",image:draft.image,unread:0});
    const query=(conversationSearch?.value||"").trim().toLocaleLowerCase();
    const visibleEntries=entries.filter(entry=>{
      const matchesFilter=conversationFilter!=="unread"||Number(entry.unread)>0;
      const haystack=`${entry.name||""} ${entry.lastMessage||""}`.toLocaleLowerCase();
      return matchesFilter&&(!query||haystack.includes(query));
    });
    if(!visibleEntries.length){const e=document.createElement("div");e.className="conversation-empty";e.textContent=entries.length?(conversationFilter==="unread"?"No unread conversations.":"No conversations match your search."):isBrand?"No conversations yet. Find a manufacturer and tap Contact Manufacturer.":"No conversations yet. Brands and manufacturers can message you here.";list.append(e);return;}
    visibleEntries.forEach(entry=>{
      const row=document.createElement("div");row.className="conversation-row";row.dataset.id=entry.id;
      const remove=document.createElement("button");remove.type="button";remove.className="conversation-delete";remove.textContent="Delete";remove.setAttribute("aria-label",`Delete conversation with ${entry.name||"this person"}`);remove.hidden=entry.id==="draft";
      remove.addEventListener("click",async event=>{event.stopPropagation();if(!window.confirm(`Delete your conversation with ${entry.name||"this person"}?`))return;try{await api(`/conversations/${entry.id}`,{method:"DELETE"});conversations=conversations.filter(c=>Number(c.id)!==Number(entry.id));if(Number(activeId)===Number(entry.id))showEmptyChat();renderList();}catch(error){alert(error.message||"Could not delete conversation.");}});
      const item=document.createElement("button");item.type="button";item.className="conversation";item.dataset.id=entry.id;
      if(entry.id===activeId || (entry.id==="draft"&&activeId===null&&draft))item.classList.add("active");
      const avatar=document.createElement("img");avatar.className="conversation-avatar";avatar.alt="";avatar.src=entry.image||"";
      if(!entry.image){avatar.classList.add("avatar-fallback");avatar.src="data:image/svg+xml,"+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80"><rect width="100%" height="100%" fill="#292929"/><text x="50%" y="55%" text-anchor="middle" fill="white" font-size="28" font-family="Arial">${initials(entry.name)}</text></svg>`);}
      const info=document.createElement("span");info.className="conversation-info";
      const name=document.createElement("strong");name.textContent=entry.name||"Conversation";
      const last=document.createElement("small");last.textContent=entry.lastMessage||"";
      const meta=document.createElement("small");meta.className="conversation-time";meta.textContent=entry.lastAt?new Date(String(entry.lastAt).replace(" ","T")+"Z").toLocaleString(undefined,{hour:"numeric",minute:"2-digit",month:"short",day:"numeric"}):"";
      if(entry.verified){const verified=document.createElement("span");verified.className="chat-verified-badge";verified.textContent="✓ Verified";verified.title="MANUFA Verified: This business has undergone MANUFA's verification review based on submitted business information and supporting evidence. Verification does not guarantee individual transactions, product quality or order fulfilment.";name.append(" ",verified);}
      info.append(name,last,meta);item.append(avatar,info);
      if(entry.unread){const badge=document.createElement("span");badge.className="conversation-unread";badge.textContent=entry.unread;item.append(badge);}
      row.append(remove,item); list.append(row);
    });
  }
  conversationSearch?.addEventListener("input",renderList);
  document.querySelectorAll(".conversation-filter").forEach(button=>button.addEventListener("click",()=>{
    conversationFilter=button.dataset.filter||"all";
    document.querySelectorAll(".conversation-filter").forEach(option=>{
      const active=option===button;
      option.classList.toggle("active",active);
      option.setAttribute("aria-pressed",String(active));
    });
    renderList();
  }));
  async function loadList(){
    const data = await api("/conversations");
    conversations = Array.isArray(data.conversations) ? data.conversations : [];
    renderList();
    window.refreshNavBadge?.();
  }
  function allowConversationSwitch() {
    if (!editingMessage) return true;
    if (input.value !== String(editingMessage.message.text || "") &&
        !window.confirm("Discard your message changes?")) return false;
    cancelMessageEdit(false);
    return true;
  }
  async function openConversation(id){
    const c=conversations.find(x=>Number(x.id)===Number(id)); if(!c) return;
    if (Number(activeId) !== Number(id) && !allowConversationSwitch()) return;
    activeId=Number(id);window.MANUFA_ACTIVE_CONVERSATION_ID=activeId;draft=null;showChat(c.name,c.profileUrl || (isBrand?`manufacturer.html?id=${c.manufacturerId}`:`brand-public.html?id=${c.brandId}`),c.image,c);
    messages.replaceChildren();shown=new Set();
    const data=await api(`/conversations/${id}/messages`);(data.messages||[]).forEach(bubble);
    await loadList();setMobileChat(true);
  }
  function openDraft(person){if(!allowConversationSwitch())return;activeId=null;window.MANUFA_ACTIVE_CONVERSATION_ID=null;draft=person;showChat(person.name,person.profileUrl || `manufacturer.html?id=${person.id}`,person.image,person);messages.replaceChildren();shown=new Set();const hint=document.createElement("div");hint.className="chat-message received";hint.textContent=`Say hello to ${person.name}. Tell them what you want to make and how many pieces you need.`;messages.append(hint);renderList();const product=new URLSearchParams(location.search).get("product");if(product&&!input.value)input.value=`Hi, I'm interested in "${product}". `;input.focus();}
  window.addEventListener("beforeunload", event => {
    if (!editingMessage || input.value === String(editingMessage.message.text || "")) return;
    event.preventDefault();
    event.returnValue = "";
  });
  let listTouchStart = null, ignoreListClick = false;
  list.addEventListener("pointerdown", event => {
    const row=event.target.closest(".conversation-row");
    if(!row||event.target.closest(".conversation-delete")||(event.pointerType==="mouse"&&event.button!==0))return;
    listTouchStart={row,x:event.clientX,y:event.clientY,pointerId:event.pointerId};
  });
  document.addEventListener("pointerup", event => {
    if(!listTouchStart||event.pointerId!==listTouchStart.pointerId)return;
    const dx=event.clientX-listTouchStart.x,dy=event.clientY-listTouchStart.y,row=listTouchStart.row;listTouchStart=null;
    if(Math.abs(dy)>55||Math.abs(dx)<45)return;
    event.preventDefault();ignoreListClick=true;
    document.querySelectorAll(".conversation-row.revealed").forEach(other=>{if(other!==row)other.classList.remove("revealed")});
    if(dx<0)row.classList.add("revealed");else row.classList.remove("revealed");
    setTimeout(()=>{ignoreListClick=false;},250);
  });
  document.addEventListener("pointercancel",()=>{listTouchStart=null;});
  list.addEventListener("click",e=>{if(ignoreListClick)return;const item=e.target.closest(".conversation");if(!item)return;if(item.dataset.id==="draft"){openDraft(draft);return;}openConversation(Number(item.dataset.id)).catch(err=>alert(err.message));});
  back?.addEventListener("click",()=>setMobileChat(false));
  let touchStartX=0;messages?.addEventListener("touchstart",e=>{touchStartX=e.changedTouches[0].screenX;},{passive:true});
  messages?.addEventListener("touchend",e=>{if(e.changedTouches[0].screenX-touchStartX>90)setMobileChat(false);},{passive:true});
  form.addEventListener("submit",async e=>{
    e.preventDefault();const text=input.value.trim();
    if (editingMessage) {
      if (!text) { alert("A message cannot be empty."); input.focus(); return; }
      const edit = editingMessage;
      if (text === edit.message.text) { cancelMessageEdit(false); return; }
      if (sendButton) sendButton.disabled = true;
      try {
        const result = await api(`/conversations/${edit.conversationId}/messages/${edit.message.id}`, { method: "PATCH", body: { text } });
        Object.assign(edit.message, result.message);
        updateMessageNode(edit.message);
        cancelMessageEdit(false);
        await loadList();
      } catch (error) { alert(error.message || "Could not edit message."); }
      finally { if (sendButton) sendButton.disabled = false; }
      return;
    }
    if(!text&&!selectedImage)return;
    if(activeId===null&&draft&&!text){alert("Send a text message first to start this conversation.");return;}
    if(sendButton)sendButton.disabled=true;
    try{
      if(activeId===null&&draft){const data=await api("/conversations/start",{method:"POST",body:{manufacturerId:draft.id,text}});activeId=data.conversationId;draft=null;messages.replaceChildren();shown=new Set();bubble(data.message);await loadList();}
      else if(activeId!==null&&text){const data=await api(`/conversations/${activeId}/messages`,{method:"POST",body:{text}});bubble(data.message);}
      if(selectedImage){const imageUrl=await toDataUrl(selectedImage);const data=await api(`/conversations/${activeId}/messages`,{method:"POST",body:{text:"",image:imageUrl}});bubble(data.message);}
      input.value="";clearPreview();await loadList();
    }catch(err){alert(err.message||"Could not send message.");}
    finally{if(sendButton)sendButton.disabled=false;}
  });
  function bindChatSocket(socket){if(!socket||socket.__manufaChatListener)return;socket.__manufaChatListener=true;socket.on("message",message=>{if(Number(message.conversationId)===Number(activeId)){bubble(message);if(Number(message.senderId)!==Number(currentUser.id))api(`/conversations/${activeId}/messages`).then(loadList).catch(()=>{});}else loadList().catch(()=>{});});socket.on("message-updated",message=>{if(Number(message.conversationId)===Number(activeId))updateMessageNode(message);loadList().catch(()=>{});});socket.on("message-deleted",payload=>{if(Number(payload.conversationId)===Number(activeId))removeMessage(payload.id);loadList().catch(()=>{});});}
  if(typeof io==="function")bindChatSocket(window.MANUFA_SOCKET||(window.MANUFA_SOCKET=io(API_BASE_URL,{auth:{token:getToken()}})));else if(window.MANUFA_SOCKET_READY)window.MANUFA_SOCKET_READY.then(bindChatSocket).catch(()=>{});
(async () => {
    try {
        await loadList();

        const params = new URLSearchParams(location.search);
        const withId = params.get("with");
        const openId = params.get("open");

        if (openId) {
            await openConversation(Number(openId));
        } else if (withId) {
            const d = await api(
                `/conversations/with/${encodeURIComponent(withId)}`
            );

            if (d.conversationId) {
                await openConversation(d.conversationId);
            } else if (d.manufacturer) {
                openDraft(d.manufacturer);
            } else {
                showEmptyChat();
            }
        } else {
            showEmptyChat();
        }

    } catch (err) {
        console.error("Chat initialization failed:", err);
        showEmptyChat();
        list.replaceChildren();
        const errorState = document.createElement("div");
        errorState.className = "conversation-empty conversation-load-error";
        errorState.setAttribute("role", "alert");
        errorState.textContent = "Your conversations couldn't be loaded. " +
          (err && err.message ? err.message : "Please refresh and try again.");
        const retry = document.createElement("button");
        retry.type = "button";
        retry.className = "conversation-retry";
        retry.textContent = "Try again";
        retry.addEventListener("click", function () {
          retry.disabled = true;
          loadList().catch(function (retryError) {
            errorState.textContent = "Still unable to load conversations. " +
              (retryError && retryError.message ? retryError.message : "Please try again later.");
          }).finally(function () { retry.disabled = false; });
        });
        errorState.appendChild(retry);
        list.appendChild(errorState);
    }
})();
}
document.addEventListener("DOMContentLoaded",initChat);
