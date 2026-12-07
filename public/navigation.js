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


// Compress oversized images on-device before the ordinary multipart form submission.
// Never send the uncompressed original to the Worker.
const gameSubmission = document.querySelector("#submission-preview");
if (gameSubmission instanceof HTMLFormElement) {
  const maxStored = 512 * 1024;
  const maxOriginal = 20 * 1024 * 1024;
  const mediaTypes = new Set(["image/png", "image/jpeg", "image/webp"]);
  const fileInputs = [...gameSubmission.querySelectorAll('input[type="file"]')];
  const submitButton = gameSubmission.querySelector('button[type="submit"]');
  const message = gameSubmission.querySelector("#submission-upload-status");
  let busy = false;
  let ready = false;
  function showUploadStatus(text, error = false) {
    message.hidden = false;
    message.textContent = text;
    message.classList.toggle("upload-error", error);
  }
  for (const counter of gameSubmission.querySelectorAll("[data-count]")) {
    const field = gameSubmission.elements.namedItem(counter.dataset.count);
    const update = () => { counter.textContent = field.value.length + " / " + field.maxLength + " characters"; };
    field.addEventListener("input", update);
    update();
  }
  const canvasBlob = (canvas, type, quality) => new Promise(resolve => canvas.toBlob(resolve, type, quality));
  async function fitImage(file) {
    if (!mediaTypes.has(file.type)) throw new Error("Choose a PNG, JPEG or WebP image.");
    if (file.size > maxOriginal) throw new Error("Original image exceeds 20 MiB. Resize it first.");
    if (file.size <= maxStored) return file;
    let bitmap;
    try {
      bitmap = await createImageBitmap(file);
      if (bitmap.width * bitmap.height > 40000000) throw new Error("Image resolution is too large. Resize it first.");
      let scale = Math.min(1, 1920 / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Image compression is unavailable in this browser.");
      for (let attempt = 0; attempt < 9; attempt++) {
        canvas.width = Math.max(1, Math.round(bitmap.width * scale));
        canvas.height = Math.max(1, Math.round(bitmap.height * scale));
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        for (const quality of [0.88, 0.76, 0.64, 0.52]) {
          // WebP preserves transparency and is supported by modern browsers.
          const blob = await canvasBlob(canvas, "image/webp", quality);
          if (blob && mediaTypes.has(blob.type) && blob.size > 0 && blob.size <= maxStored) {
            const ext = blob.type === "image/webp" ? "webp" : blob.type === "image/png" ? "png" : "jpg";
            return new File([blob], file.name.replace(/\.[^.]+$/, "") + "." + ext, { type: blob.type });
          }
        }
        scale *= 0.78;
      }
      throw new Error("Could not compress the image to 512 KiB. Choose a smaller image.");
    } finally { bitmap?.close(); }
  }
  gameSubmission.addEventListener("submit", async event => {
    if (ready) { ready = false; return; }
    event.preventDefault();
    if (busy) return;
    if (!gameSubmission.querySelector('input[name="platform"]:checked')) {
      showUploadStatus("Select at least one supported platform.", true);
      gameSubmission.querySelector('input[name="platform"]')?.focus();
      return;
    }
    busy = true;
    submitButton.disabled = true;
    const replacements = [];
    let currentLabel = "Image";
    try {
      for (const input of fileInputs) {
        const original = input.files?.[0];
        if (!original) continue;
        currentLabel = input.closest("label").childNodes[0].textContent.trim();
        showUploadStatus("Checking " + currentLabel.toLowerCase() + "…");
        const fitted = await fitImage(original);
        replacements.push({ input, fitted });
      }
      for (const { input, fitted } of replacements) {
        const transfer = new DataTransfer();
        transfer.items.add(fitted);
        input.files = transfer.files;
      }
      showUploadStatus("Images ready. Saving your game…");
      ready = true;
      submitButton.disabled = false;
      gameSubmission.requestSubmit(submitButton);
      ready = false;
    } catch (error) {
      showUploadStatus(currentLabel + ": " + (error instanceof Error ? error.message : "Unable to process this image."), true);
    } finally {
      busy = false;
      submitButton.disabled = false;
    }
  });
}
