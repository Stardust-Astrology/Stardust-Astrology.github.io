(function () {
  function initFooterDeskLink() {
    const footers = document.querySelectorAll("footer.footer");
    footers.forEach(footer => {
      if (footer.querySelector("[data-creator-desk-link]")) return;
      const smallLine = footer.querySelector(".small") || footer;
      const sep = document.createTextNode(" • ");
      const link = document.createElement("a");
      link.href = "desk.html";
      link.dataset.creatorDeskLink = "true";
      link.textContent = "✦ Creator Desk";
      link.style.color = "var(--gold, #d6b36a)";
      link.style.textDecoration = "none";
      link.style.opacity = "0.85";
      smallLine.appendChild(sep);
      smallLine.appendChild(link);
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initFooterDeskLink);
  } else {
    initFooterDeskLink();
  }
})();
