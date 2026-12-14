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
  const imageInput = $("#chat-image-input"), attach = $("#attach-image"), preview = $("#image-preview");
  const back = $("#chat-back"), profileLink = $("#chat-profile-link"), headerAvatar = $("#chat-header-avatar");
  if (!list || !form) return;
  let conversations = [], activeId = null, draft = null, shown = new Set(), selectedImage = null;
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
    const node = document.createElement("div");
    node.className = "chat-message " + (Number(message.senderId) === Number(currentUser.id) ? "sent" : "received");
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
    messages.appendChild(node); messages.scrollTop=messages.scrollHeight;
  }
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
      const item=document.createElement("button");item.type="button";item.className="conversation";item.dataset.id=entry.id;
      if(entry.id===activeId || (entry.id==="draft"&&activeId===null&&draft))item.classList.add("active");
      const avatar=document.createElement("img");avatar.className="conversation-avatar";avatar.alt="";avatar.src=entry.image||"";
      if(!entry.image){avatar.classList.add("avatar-fallback");avatar.src="data:image/svg+xml,"+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80"><rect width="100%" height="100%" fill="#292929"/><text x="50%" y="55%" text-anchor="middle" fill="white" font-size="28" font-family="Arial">${initials(entry.name)}</text></svg>`);}
      const info=document.createElement("span");info.className="conversation-info";
      const name=document.createElement("strong");name.textContent=entry.name||"Conversation";
      const last=document.createElement("small");last.textContent=entry.lastMessage||"";
      const meta=document.createElement("small");meta.className="conversation-time";meta.textContent=entry.lastAt?new Date(String(entry.lastAt).replace(" ","T")+"Z").toLocaleString(undefined,{hour:"numeric",minute:"2-digit",month:"short",day:"numeric"}):"";
      if(entry.verified){const verified=document.createElement("span");verified.className="chat-verified-badge";verified.textContent="✓ Verified";name.append(" ",verified);}
      info.append(name,last,meta);item.append(avatar,info);
      if(entry.unread){const badge=document.createElement("span");badge.className="conversation-unread";badge.textContent=entry.unread;item.append(badge);}
      list.append(item);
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
  async function openConversation(id){
    const c=conversations.find(x=>Number(x.id)===Number(id)); if(!c) return;
    activeId=Number(id);draft=null;showChat(c.name,c.profileUrl || (isBrand?`manufacturer.html?id=${c.manufacturerId}`:`brand-public.html?id=${c.brandId}`),c.image,c);
    messages.replaceChildren();shown=new Set();
    const data=await api(`/conversations/${id}/messages`);(data.messages||[]).forEach(bubble);
    await loadList();setMobileChat(true);
  }
  function openDraft(person){activeId=null;draft=person;showChat(person.name,person.profileUrl || `manufacturer.html?id=${person.id}`,person.image,person);messages.replaceChildren();shown=new Set();const hint=document.createElement("div");hint.className="chat-message received";hint.textContent=`Say hello to ${person.name}. Tell them what you want to make and how many pieces you need.`;messages.append(hint);renderList();const product=new URLSearchParams(location.search).get("product");if(product&&!input.value)input.value=`Hi, I'm interested in "${product}". `;input.focus();}
  list.addEventListener("click",e=>{const item=e.target.closest(".conversation");if(!item)return;if(item.dataset.id==="draft"){openDraft(draft);return;}openConversation(Number(item.dataset.id)).catch(err=>alert(err.message));});
  back?.addEventListener("click",()=>setMobileChat(false));
  let touchStartX=0;messages?.addEventListener("touchstart",e=>{touchStartX=e.changedTouches[0].screenX;},{passive:true});
  messages?.addEventListener("touchend",e=>{if(e.changedTouches[0].screenX-touchStartX>90)setMobileChat(false);},{passive:true});
  form.addEventListener("submit",async e=>{
    e.preventDefault();const text=input.value.trim();if(!text&&!selectedImage)return;
    if(activeId===null&&draft&&!text){alert("Send a text message first to start this conversation.");return;}
    const sendButton=form.querySelector('button[type="submit"]');if(sendButton)sendButton.disabled=true;
    try{
      if(activeId===null&&draft){const data=await api("/conversations/start",{method:"POST",body:{manufacturerId:draft.id,text}});activeId=data.conversationId;draft=null;messages.replaceChildren();shown=new Set();bubble(data.message);await loadList();}
      else if(activeId!==null&&text){const data=await api(`/conversations/${activeId}/messages`,{method:"POST",body:{text}});bubble(data.message);}
      if(selectedImage){const imageUrl=await toDataUrl(selectedImage);const data=await api(`/conversations/${activeId}/messages`,{method:"POST",body:{text:"",image:imageUrl}});bubble(data.message);}
      input.value="";clearPreview();await loadList();
    }catch(err){alert(err.message||"Could not send message.");}
    finally{if(sendButton)sendButton.disabled=false;}
  });
  if(typeof io==="function"){const socket=io("https://manufa-backend.onrender.com",{auth:{token:getToken()}});socket.on("message",message=>{if(Number(message.conversationId)===Number(activeId)){bubble(message);if(Number(message.senderId)!==Number(currentUser.id))api(`/conversations/${activeId}/messages`).then(loadList).catch(()=>{});}else loadList().catch(()=>{});});}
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
