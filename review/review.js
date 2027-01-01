"use strict";

(() => {
  let request = 0;
  for (const button of document.querySelectorAll("[data-copy]")) {
    const target = document.getElementById(button.dataset.copy);
    if (!target?.textContent) continue;
    const message = document.getElementById(button.dataset.copy + "Status");
    button.hidden = false;
    button.addEventListener("click", async () => {
      const active = ++request;
      for (const label of document.querySelectorAll("[role=status]"))
        label.textContent = "";
      try {
        await navigator.clipboard.writeText(target.textContent);
        if (request === active)
          message.textContent =
            button.dataset.copy === "preview"
              ? "Preview copied. No project code has run."
              : "Checkout command copied.";
      } catch {
        if (request !== active) return;
        target.focus();
        window.getSelection().selectAllChildren(target);
        message.textContent = "Copy the selected command manually.";
      }
    });
  }
})();
