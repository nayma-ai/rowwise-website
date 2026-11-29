(() => {
  const root = document.documentElement;
  const system = matchMedia("(prefers-color-scheme: light)");
  const toggle = document.getElementById("theme-toggle");
  let saved;
  try {
    saved = localStorage.getItem("rowwise-theme");
  } catch {}
  if (!["light", "dark"].includes(saved)) saved = null;

  function applyTheme(mode) {
    root.dataset.mode = mode;
    if (toggle) {
      toggle.setAttribute(
        "aria-label",
        mode === "light" ? "Switch to dark theme" : "Switch to light theme",
      );
    }
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = mode === "light" ? "#F4F4F2" : "#09090A";
  }

  if (toggle) {
    toggle.addEventListener("click", () => {
      saved = root.dataset.mode === "light" ? "dark" : "light";
      try {
        localStorage.setItem("rowwise-theme", saved);
      } catch {}
      applyTheme(saved);
    });
  }
  system.addEventListener("change", (event) => {
    if (!saved) applyTheme(event.matches ? "light" : "dark");
  });
  applyTheme(root.dataset.mode);

  const menu = document.getElementById("mobile-toggle");
  const links = document.getElementById("nav-links");
  if (menu && links) {
    function closeMenu() {
      links.classList.remove("is-open");
      menu.setAttribute("aria-expanded", "false");
      menu.setAttribute("aria-label", "Open navigation");
    }
    menu.addEventListener("click", () => {
      const open = menu.getAttribute("aria-expanded") !== "true";
      links.classList.toggle("is-open", open);
      menu.setAttribute("aria-expanded", String(open));
      menu.setAttribute(
        "aria-label",
        open ? "Close navigation" : "Open navigation",
      );
    });
    links
      .querySelectorAll("a")
      .forEach((link) => link.addEventListener("click", closeMenu));
    document.addEventListener("keydown", (event) => {
      if (
        event.key === "Escape" &&
        menu.getAttribute("aria-expanded") === "true"
      ) {
        closeMenu();
        menu.focus();
      }
    });
    matchMedia("(min-width: 761px)").addEventListener("change", (event) => {
      if (event.matches) closeMenu();
    });
  }

  document.querySelectorAll('[role="tablist"]').forEach((tablist) => {
    const tabs = [...tablist.querySelectorAll('[role="tab"]')];
    function activate(tab) {
      tabs.forEach((other) => {
        const active = other === tab;
        other.setAttribute("aria-selected", String(active));
        other.tabIndex = active ? 0 : -1;
        const panel = document.getElementById(
          other.getAttribute("aria-controls"),
        );
        if (panel) panel.hidden = !active;
      });
    }
    tabs.forEach((tab, index) => {
      tab.addEventListener("click", () => activate(tab));
      tab.addEventListener("keydown", (event) => {
        let next;
        if (event.key === "ArrowRight") next = (index + 1) % tabs.length;
        if (event.key === "ArrowLeft")
          next = (index - 1 + tabs.length) % tabs.length;
        if (event.key === "Home") next = 0;
        if (event.key === "End") next = tabs.length - 1;
        if (next !== undefined) {
          event.preventDefault();
          activate(tabs[next]);
          tabs[next].focus();
        }
      });
    });
  });

  document.querySelectorAll("[data-copy-target]").forEach((button) => {
    button.addEventListener("click", async () => {
      const target = document.getElementById(button.dataset.copyTarget);
      if (!target) return;
      const statusId = button.dataset.copyStatus;
      const status = statusId ? document.getElementById(statusId) : null;
      try {
        await navigator.clipboard.writeText(target.textContent);
        const orig = button.textContent;
        button.textContent = "Copied";
        if (status)
          status.textContent =
            "Copied. Enable Settings → MCP in Rowwise before connecting.";
        setTimeout(() => {
          button.textContent = orig;
        }, 2500);
      } catch {
        const selection = window.getSelection();
        const range = document.createRange();
        range.selectNodeContents(target);
        selection.removeAllRanges();
        selection.addRange(range);
        if (status) status.textContent = "Selected. Press ⌘ / Ctrl+C to copy.";
      }
    });
  });
})();
