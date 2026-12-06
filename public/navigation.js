const menu = document.querySelector(".mobile-menu");

menu?.addEventListener("click", (event) => {
  const link = event.target.closest("a");
  if (link) {
    menu.open = false;
    if (link.pathname === location.pathname && link.hash) {
      const section = document.getElementById(link.hash.slice(1));
      if (section) {
        section.tabIndex = -1;
        section.focus({ preventScroll: true });
      }
    }
  }
});

menu?.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && menu.open) {
    menu.open = false;
    menu.querySelector("summary").focus();
  }
});
