const carousel = document.querySelector("[data-carousel]");
const controls = carousel?.querySelector(".carousel-controls");

if (controls) {
  const slides = [...carousel.querySelectorAll("[data-slide]")];
  const position = controls.querySelector("[data-position]");
  let current = 0;

  function move(step) {
    slides[current].hidden = true;
    current = (current + step + slides.length) % slides.length;
    const slide = slides[current];
    slide.hidden = false;
    const title = slide.querySelector("h3").textContent;
    position.textContent = `${current + 1} of ${slides.length}`;
    position.setAttribute("aria-label", `Slide ${current + 1} of ${slides.length}: ${title}`);
  }

  controls.querySelector("[data-prev]").addEventListener("click", () => move(-1));
  controls.querySelector("[data-next]").addEventListener("click", () => move(1));
  controls.hidden = false;
}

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
