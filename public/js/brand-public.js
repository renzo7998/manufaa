(async function () {
  const host = document.querySelector("#brand-card");
  const id = new URLSearchParams(location.search).get("id");

  if (!id) {
    host.textContent = "Brand profile not found.";
    return;
  }

  try {
    const data = await api("/brands/" + encodeURIComponent(id));
    const p = data.profile || {};

    host.replaceChildren();

    // Brand heading
    const heading = document.createElement("div");
    heading.className = "brand-heading";

    const avatar = document.createElement("div");
    avatar.className = "brand-avatar";

    if (p.profileImage || p.logo || p.brandLogo) {
      const img = document.createElement("img");
      img.src = p.profileImage || p.logo || p.brandLogo;
      img.alt = p.brandName || "Brand logo";
      avatar.appendChild(img);
    } else {
      avatar.textContent = (p.brandName || "B").charAt(0).toUpperCase();
    }

    const identity = document.createElement("div");

    const title = document.createElement("h1");
    title.textContent = p.brandName || "Brand";

    const category = document.createElement("span");
    category.className = "category";
    category.textContent = p.category || "Clothing brand";

    identity.append(title, category);
    heading.append(avatar, identity);

    // About section
    const about = document.createElement("section");
    about.className = "brand-section";

    const aboutTitle = document.createElement("h2");
    aboutTitle.textContent = "About this brand";

    const description = document.createElement("p");
    description.textContent = p.description || "No description provided.";

    about.append(aboutTitle, description);

    // Information grid
    const info = document.createElement("div");
    info.className = "brand-section";

    const infoTitle = document.createElement("h2");
    infoTitle.textContent = "Brand information";

    const grid = document.createElement("div");
    grid.className = "brand-info-grid";

    function addInfo(label, value) {
      if (!value) return;

      const item = document.createElement("div");
      item.className = "brand-info-item";

      const span = document.createElement("span");
      span.textContent = label;

      const strong = document.createElement("strong");
      strong.textContent = value;

      item.append(span, strong);
      grid.appendChild(item);
    }

    addInfo("Location", p.location || [p.city, p.country].filter(Boolean).join(", "));
    addInfo("Category", p.category);

    info.append(infoTitle, grid);

    // Website and social links
    const links = document.createElement("div");
    links.className = "brand-links";

    function addLink(label, value, prefix = "") {
      if (!value) return;

      const a = document.createElement("a");

      let url = value.trim();

      if (prefix && !/^https?:\/\//i.test(url)) {
        url = prefix + url.replace(/^@/, "");
      } else if (!/^https?:\/\//i.test(url)) {
        url = "https://" + url;
      }

      try {
        const parsed = new URL(url);
        if (!["http:", "https:"].includes(parsed.protocol)) return;
      } catch {
        return;
      }

      a.href = url;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      a.textContent = label;

      links.appendChild(a);
    }

    addLink("Visit website", p.website);
    addLink("Instagram", p.instagram, "https://instagram.com/");
    addLink("TikTok", p.tiktok, "https://www.tiktok.com/@");

    const linksSection = document.createElement("section");
    linksSection.className = "brand-section";

    const linksTitle = document.createElement("h2");
    linksTitle.textContent = "Connect with this brand";

    linksSection.append(linksTitle, links);

    host.append(heading, about, info, linksSection);

  } catch (error) {
    host.textContent = error.message || "Could not load this brand profile.";
  }
})();
