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
const gameSubmission = document.querySelector("#submission-preview, #owner-edit-form");
if (gameSubmission instanceof HTMLFormElement) {
  const ownerEdit = gameSubmission.id === "owner-edit-form";
  const scheduleInput=gameSubmission.elements.namedItem("auto_release_date");
  const scheduleStatus=gameSubmission.elements.namedItem("status");
  if(scheduleInput instanceof HTMLInputElement && scheduleStatus instanceof HTMLSelectElement){
    const refreshSchedule=()=>{
      const available=["Coming Soon","In Development","Alpha","Beta","Early Access"].includes(scheduleStatus.value);
      scheduleInput.closest("[data-automatic-release]").hidden=!available;
      scheduleInput.disabled=!available;
    };
    scheduleStatus.addEventListener("change",refreshSchedule);
    refreshSchedule();
  }
  const hosted = ownerEdit || gameSubmission.dataset.hosted === "true";
  const maxStored = 512 * 1024;
  const maxOriginal = ownerEdit ? 5_000_000 : 1_000_000;
  const maxOriginalLabel = ownerEdit ? "5 MB" : "1 MB";
  const mediaTypes = new Set(["image/png", "image/jpeg", "image/webp"]);
  const fileInputs = [...gameSubmission.querySelectorAll('input[type="file"]')];
  const submitButton = gameSubmission.querySelector('button[type="submit"]');
  const message = gameSubmission.querySelector("#submission-upload-status, #owner-edit-status");
  let busy = false;
  const guest = gameSubmission.dataset.guest === "true";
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
  // Inline validation is available before submission, without losing the form.
  const active = !submitButton.matches(":disabled");
  const errors = new Map();
  function feedback(field, text, invalid = false) {
    let line = document.getElementById("feedback-" + field.name);
    if (!line) {
      line = document.createElement("small");
      line.id = "feedback-" + field.name;
      line.className = "field-feedback";
      line.setAttribute("aria-live", "polite");
      field.insertAdjacentElement("afterend", line);
      const old = field.getAttribute("aria-describedby");
      field.setAttribute("aria-describedby", [old, line.id].filter(Boolean).join(" "));
    }
    line.textContent = text;
    line.classList.toggle("field-error", invalid);
    line.classList.toggle("field-valid", !!text && !invalid);
    if (invalid) {
      errors.set(field.name, field);
      field.setAttribute("aria-invalid", "true");
      field.setCustomValidity(text);
    } else {
      errors.delete(field.name);
      field.removeAttribute("aria-invalid");
      field.setCustomValidity("");
    }
  }
  function checkText(field, showMissing = false) {
    field.setCustomValidity("");
    const value = field.value.trim();
    let error = "";
    if (!value && field.required && showMissing) error = "This field is required.";
    else if (field.maxLength >= 0 && field.value.length > field.maxLength) error = "Maximum " + field.maxLength + " characters.";
    else if (value && field.type === "email" && (field.validity.typeMismatch || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) || (hosted ? value.toLowerCase().endsWith(".invalid") : !value.toLowerCase().endsWith(".invalid")))) error = hosted ? "Enter a valid real contact email." : "For local testing, enter a valid email ending in .invalid.";
    else if (value && field.type === "url") {
      try {
        const u = new URL(value);
        if (u.protocol !== "https:" || u.username || u.password || u.port || !u.hostname.includes(".") || u.hostname.endsWith(".") || /^(localhost|127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.)/i.test(u.hostname)) throw new Error();
      } catch { error = "Enter a valid public HTTPS address, starting with https://."; }
    }
    feedback(field, error, !!error);
  }
  if (active) {
    const textFields = [...gameSubmission.querySelectorAll('input:not([type]),input[type="url"],input[type="email"],textarea')].filter(f => f.name && f.name !== "website_confirm");
    for (const field of textFields) {
      field.addEventListener("input", () => checkText(field, false));
      field.addEventListener("blur", () => checkText(field, true));
      field.addEventListener("invalid", () => checkText(field, true));
      field.addEventListener("beforeinput", event => {
        if (field.maxLength >= 0 && event.data && field.value.length - (field.selectionEnd - field.selectionStart || 0) + event.data.length > field.maxLength) {
          const line = document.getElementById("feedback-" + field.name);
          if (line) { line.textContent = "Maximum " + field.maxLength + " characters. Extra text will not be added."; line.classList.add("field-error"); }
          else { feedback(field, "Maximum " + field.maxLength + " characters. Extra text will not be added."); document.getElementById("feedback-" + field.name).classList.add("field-error"); }
        }
      });
    }
    if (!ownerEdit) {
    const platform = gameSubmission.querySelector('input[name="platform"]');
    const platformStatus = gameSubmission.querySelector("#platform-feedback");
    const checkPlatforms = (warn = true) => {
      const selected = !!gameSubmission.querySelector('input[name="platform"]:checked');
      platform.setCustomValidity(selected ? "" : "Select at least one supported platform.");
      platformStatus.textContent = selected ? "" : warn ? "Select at least one supported platform." : "";
      platformStatus.classList.toggle("field-error", !selected && warn);
    };
    for (const field of gameSubmission.querySelectorAll('input[name="platform"]')) field.addEventListener("change", () => checkPlatforms());
    platform.addEventListener("invalid", () => checkPlatforms());
    checkPlatforms(false);
    const website = gameSubmission.elements.namedItem("official_url");
    const store = gameSubmission.elements.namedItem("store_url");
    const status = gameSubmission.elements.namedItem("status");
    const releaseFeedback = gameSubmission.querySelector("#release-link-feedback");
    function checkRelease(warn = false) {
      const missing = (status.value === "Released" || (scheduleInput && !scheduleInput.disabled && !!scheduleInput.value)) && !website.value.trim() && !store.value.trim();
      // Keep native URL validation separate from this cross-field requirement.
      if (missing && warn) {
        releaseFeedback.textContent = "Released games and scheduled releases require an official website or store page.";
        releaseFeedback.classList.add("field-error");
      } else {
        releaseFeedback.textContent = "";
        releaseFeedback.classList.remove("field-error");
      }
      return !missing;
    }
    for (const field of [website, store, status]) {
      field.addEventListener("change", () => checkRelease(true));
      field.addEventListener("input", () => checkRelease(false));
    }
    scheduleInput?.addEventListener("change",()=>checkRelease(true));
    website.addEventListener("blur", () => checkRelease(true));
    store.addEventListener("blur", () => checkRelease(true));
    const relationship = gameSubmission.elements.namedItem("submission_role");
    const permission = gameSubmission.elements.namedItem("permission");
    relationship?.addEventListener("change",()=>{permission.checked=false;feedback(permission,"");});
    permission.addEventListener("change", () => feedback(permission, permission.checked ? "" : "Accept the game submission terms.", !permission.checked));
    permission.addEventListener("invalid", () => feedback(permission, "Accept the game submission terms.", true));
    gameSubmission.addEventListener("submit", event => {
      if (!checkRelease(true)) {
        event.preventDefault();
        event.stopImmediatePropagation();
        website.focus();
      }
    });
    }
  }
  const canvasBlob = (canvas, type, quality) => new Promise(resolve => canvas.toBlob(resolve, type, quality));
  async function fitImage(file) {
    if (!mediaTypes.has(file.type)) throw new Error("Choose a PNG, JPEG or WebP image.");
    if (file.size > maxOriginal) throw new Error("Original image exceeds " + maxOriginalLabel + ". Choose a smaller file.");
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
  // Validate and prepare each file as soon as it is selected.
  const pending = new Map();
  const prepared = new WeakMap();
  function refreshSubmit() {
    if (active) submitButton.disabled = busy || pending.size > 0;
  }
  async function prepareSelected(input) {
    const original = input.files?.[0];
    const ticket = {};
    pending.delete(input);
    prepared.delete(input);
    if (!original) { feedback(input, ""); refreshSubmit(); return; }
    if (original.size > maxOriginal || !mediaTypes.has(original.type)) {
      feedback(input, original.size > maxOriginal ? "File is " + (original.size / 1000000).toFixed(2) + " MB. Maximum " + maxOriginalLabel + ". Select a smaller file." : "Choose PNG, JPEG or WebP.", true);
      refreshSubmit();
      return;
    }
    pending.set(input, ticket);
    feedback(input, "Checking image…");
    refreshSubmit();
    try {
      // Decode even small images to catch corrupt files before submission.
      if (original.size <= maxStored) {
        const bitmap = await createImageBitmap(original);
        const tooLarge = bitmap.width * bitmap.height > 40000000;
        bitmap.close();
        if (tooLarge) throw new Error("Image resolution is too large. Resize it first.");
      }
      const fitted = await fitImage(original);
      if (pending.get(input) !== ticket || input.files?.[0] !== original) return;
      prepared.set(input, {original, fitted});
      feedback(input, fitted === original ? "Image accepted (" + Math.ceil(original.size / 1024) + " KiB)." : "Image accepted. Will be compressed to " + Math.ceil(fitted.size / 1024) + " KiB.");
    } catch (error) {
      if (pending.get(input) === ticket) feedback(input, error instanceof Error ? error.message : "Unable to process image.", true);
    } finally {
      if (pending.get(input) === ticket) pending.delete(input);
      refreshSubmit();
    }
  }
  if (active) for (const input of fileInputs) {
    const slot = input.name.replace(/^upload_/, "");
    const remove = gameSubmission.elements.namedItem("remove_" + slot);
    const url = gameSubmission.elements.namedItem(slot + "_url");
    // Disable removal while a replacement is selected so a mistaken click
    // cannot silently discard the new image. Clearing the replacement restores removal.
    if (ownerEdit && remove instanceof HTMLInputElement && url instanceof HTMLInputElement) {
      const syncRemoval = () => {
        remove.disabled = Boolean(input.files?.length || url.value.trim());
        if (remove.disabled) remove.checked = false;
      };
      input.addEventListener("change", () => {
        if (input.files?.length) url.value = "";
        syncRemoval();
      });
      url.addEventListener("input", () => {
        if (url.value.trim() && input.files?.length) { input.value = ""; void prepareSelected(input); }
        syncRemoval();
      });
      syncRemoval();
    }
    input.addEventListener("change", () => prepareSelected(input));
  }
  // Keep the normal browser submission path. Replace image entries during
  // formdata construction, rather than recursively calling requestSubmit
  // inside the original submit event (which can be ignored by the browser).
  gameSubmission.addEventListener("formdata", event => {
    for (const input of fileInputs) {
      const original = input.files?.[0];
      const cached = prepared.get(input);
      if (original && cached?.original === original) {
        event.formData.set(input.name, cached.fitted, cached.fitted.name);
      }
    }
  });
  async function submitGuest() {
    busy = true;
    refreshSubmit();
    try {
      if (!gameSubmission.reportValidity() || errors.size || pending.size ||
          fileInputs.some(input => input.files?.[0] && prepared.get(input)?.original !== input.files[0])) {
        throw new Error("Check the highlighted fields and submit again.");
      }
      const body = new FormData(gameSubmission);
      showUploadStatus("Saving your game…");
      const response = await fetch(gameSubmission.action, {
        method: "POST", body, credentials: "same-origin", redirect: "error", cache: "no-store"
      });
      const html = await response.text();
      const doc = new DOMParser().parseFromString(html, "text/html");
      const heading = doc.querySelector("main h1")?.textContent?.trim();
      const detail = doc.querySelector("main p")?.textContent?.trim();
      if (response.status !== 201 && response.status !== 202) {
        throw new Error(detail || "Submission could not be completed (HTTP " + response.status + "). Please try again.");
      }
      if (!heading || !detail) throw new Error("Unexpected submission response. Please contact the administrator before retrying.");
      // Construct a safe confirmation from text only; never inject returned HTML.
      const confirmation = document.createElement("section");
      confirmation.className = "card info-panel submission-success";
      confirmation.setAttribute("role", "status");
      confirmation.tabIndex = -1;
      const icon = document.createElement("span");
      icon.className = "submission-success-icon";
      icon.setAttribute("aria-hidden", "true");
      icon.textContent = "✓";
      const content = document.createElement("div");
      content.className = "submission-success-content";
      const title = document.createElement("h2");
      title.textContent = response.status === 201 ? "Thank you for submitting your game!" : "Your submission has already been received";
      const paragraph = document.createElement("p");
      paragraph.textContent = detail;
      const next = document.createElement("p");
      next.textContent = "No further action is required. We will contact you by email about the review.";
      const link = document.createElement("a");
      link.href = gameSubmission.dataset.registered === "true" ? "/developer/games" : "/games";
      link.textContent = gameSubmission.dataset.registered === "true" ? "My games and submissions" : "Browse games";
      content.append(title, paragraph, next, link);
      confirmation.append(icon, content);
      gameSubmission.replaceWith(confirmation);
      confirmation.focus();
      confirmation.scrollIntoView({block:"center"});
    } catch (error) {
      showUploadStatus(error instanceof Error ? error.message : "Submission failed. Please try again.", true);
      message.scrollIntoView({block:"nearest"});
      // Keep every field and selected image intact for a retry.
    } finally {
      busy = false;
      refreshSubmit();
    }
  }
  gameSubmission.addEventListener("submit", event => {
    if (!active || event.defaultPrevented) return;
    if (busy || pending.size) { event.preventDefault(); return; }
    if (errors.size) {
      event.preventDefault();
      errors.values().next().value.reportValidity();
      return;
    }
    const unprepared = fileInputs.filter(input => {
      const file = input.files?.[0];
      return file && prepared.get(input)?.original !== file;
    });
    if (unprepared.length) {
      event.preventDefault();
      busy = true;
      refreshSubmit();
      showUploadStatus("Checking selected images…");
      Promise.all(unprepared.map(prepareSelected)).then(() => {
        busy = false;
        refreshSubmit();
        if (errors.size || pending.size) {
          showUploadStatus("Check the highlighted image fields.", true);
          return;
        }
        // A separate browser task ensures the previous submit event is finished.
        setTimeout(() => gameSubmission.requestSubmit(submitButton), 0);
      }).catch(() => {
        busy = false;
        refreshSubmit();
        showUploadStatus("Unable to prepare selected images.", true);
      });
      return;
    }
    if (guest) {
      event.preventDefault();
      void submitGuest();
      return;
    }
    showUploadStatus("Images ready. Saving your game…");
    // Allow native validation and multipart navigation; formdata uses the
    // prepared files without changing the displayed original selections.
  });
}


// Optional aggregate click telemetry; the normal direct link is never blocked.
function recordOfficialLinkClick(event){
 if(!event.isTrusted||event.defaultPrevented||(event.type==="auxclick"&&event.button!==1))return;
 const link=event.target instanceof Element?event.target.closest("a[data-outbound-game]"):null;
 if(!link||!link.dataset.outboundGame)return;
 if(document.querySelector('[data-bgr-analytics-consent="yes"]')){
  try{navigator.sendBeacon("/game/visit",new URLSearchParams({game:link.dataset.outboundGame}));}catch{/* navigation remains independent */}
 }
}
document.addEventListener("click",recordOfficialLinkClick);
document.addEventListener("auxclick",recordOfficialLinkClick);


// Direct voting: one explicit click, same page, no confirmation navigation.
// The server alone determines eligibility, identity and the daily limit.
let inlineVotePending=false;
function showVoteNotice(message,signIn=false){
 let notice=document.getElementById("vote-notice");
 if(!notice){
  notice=document.createElement("aside");
  notice.id="vote-notice";
  notice.className="vote-notice";
  notice.setAttribute("role","status");
  notice.setAttribute("aria-live","polite");
  document.body.append(notice);
 }
 const content=document.createElement("span");content.textContent=message;
 notice.replaceChildren(content);
 if(signIn){
  const login=document.createElement("a");
  login.href="/login?next="+encodeURIComponent(location.pathname);
  login.textContent="Sign in to vote";
  notice.append(login);
 }
 const dismiss=document.createElement("button");
 dismiss.type="button";dismiss.textContent="×";dismiss.setAttribute("aria-label","Dismiss vote message");
 dismiss.addEventListener("click",()=>notice.remove());
 notice.append(dismiss);
}
async function refreshVisibleVoteTotals(votedGame=null){
 const selectors=["#rankings .home-ranking","main .ranked-banners",".profile .profile-facts",".hero-activity-stats"];
 if(!selectors.some(selector=>document.querySelector(selector)))return;
 try{
  const response=await fetch(location.href,{headers:{accept:"text/html"},credentials:"same-origin",redirect:"error",cache:"no-store"});
  if(!response.ok)return;
  const doc=new DOMParser().parseFromString(await response.text(),"text/html");
  const activeSelectors=document.querySelector("#rankings .home-ranking")?selectors.filter(s=>s!=="main .ranked-banners"):selectors;
  for(const selector of activeSelectors){
   const current=document.querySelector(selector),updated=doc.querySelector(selector);
   if(current&&updated)current.replaceWith(document.importNode(updated,true));
  }
  if(votedGame){
   for(const b of document.querySelectorAll('form[data-inline-vote] button[type="submit"]')){
    b.disabled=true;b.title="You have used your daily vote. Voting resets at midnight UTC.";
    if(b.form?.elements.namedItem("game")?.value===votedGame)b.textContent="Voted";
   }
  }
 }catch{/* Vote is already committed; leave confirmation visible. */}
}
window.addEventListener("pageshow",event=>{if(event.persisted){if(location.pathname==="/"||/^\/vote\/[a-z0-9-]+$/.test(location.pathname))location.reload();else void refreshVisibleVoteTotals();}});
document.addEventListener("submit",async event=>{
 const form=event.target;
 if(!(form instanceof HTMLFormElement)||!form.matches("form[data-inline-vote]"))return;
 event.preventDefault();
 if(inlineVotePending)return;
 inlineVotePending=true;
 const buttons=[...document.querySelectorAll('form[data-inline-vote] button[type="submit"]')];
 const previous=buttons.map(b=>b.disabled);
 const body=new URLSearchParams(new FormData(form));
 for(const b of buttons)b.disabled=true;
 let used=false;
 try{
  const response=await fetch("/game/vote",{method:"POST",headers:{accept:"application/json"},body,credentials:"same-origin",redirect:"error",cache:"no-store",signal:AbortSignal.timeout(15000)});
  const data=await response.json();
  if(response.ok&&data.status==="guest"){const game=body.get("game");if(/^[a-z0-9-]{1,80}$/.test(game??""))location.assign("/vote/"+encodeURIComponent(game));return;}
  if(response.status===401&&data.status==="signin"){showVoteNotice("Sign in to cast your vote.",true);return;}
  if(response.ok&&data.status==="accepted"){
   used=true;
   showVoteNotice("Thanks! Your vote has been counted.");
   for(const b of buttons){
    b.title="You have used your daily vote. Voting resets at midnight UTC.";
    if(b.form?.elements.namedItem("game")?.value===body.get("game"))b.textContent="Voted";
   }
   if(/^\/vote\/[a-z0-9-]+$/.test(location.pathname)){
    const target=new URL(location.href);target.searchParams.set("vote","accepted");location.replace(target.href);return;
   }
   await refreshVisibleVoteTotals(body.get("game"));
  }else if(response.status===409&&data.status==="already"){
   used=true;
   showVoteNotice("You have already used your one vote today. Voting resets at midnight UTC.");
   for(const b of buttons)b.title="You have used your daily vote.";
  }else if(data.status==="unavailable"||data.status==="missing"){
   showVoteNotice("Voting is unavailable for this game.");
  }else showVoteNotice("Your vote could not be confirmed. Please try again.");
 }catch{showVoteNotice("Your vote could not be confirmed. Please try again.");}
 finally{
  if(!used)buttons.forEach((b,i)=>b.disabled=previous[i]);
  inlineVotePending=false;
 }
});

// Complete Google sign-in from a same-origin document (Strict session cookie).
const googleContinue=document.getElementById("google-auth-continue");
if(googleContinue instanceof HTMLAnchorElement&&googleContinue.origin===location.origin)location.replace(googleContinue.href);

// Copy the exact game-specific link or HTML. No network request or vote is triggered.
document.addEventListener("click", async event => {
  const button = event.target.closest("button[data-vote-copy]");
  if (!button) return;
  const field = button.closest(".vote-kit-field")?.querySelector(".vote-kit-value");
  const status = button.closest(".vote-kit")?.querySelector(".vote-copy-status");
  if (!field || !status) return;
  let copied = false;
  try { await navigator.clipboard.writeText(field.value); copied = true; }
  catch {
    field.focus(); field.select();
    try { copied = document.execCommand("copy"); } catch { /* selection remains available */ }
  }
  status.textContent = copied ? (button.dataset.voteCopy === "html" ? "HTML code copied." : "Voting link copied.") : "Text selected. Press Ctrl+C (or Command+C) to copy.";
});

// Sponsored discovery: honor only a visitor's explicit dismissal preference.
// No impression cookie, visitor ID, tracking request or automatic storage on display.
const sponsoredDialog=document.querySelector("dialog[data-sponsored-dialog]");
if(sponsoredDialog instanceof HTMLDialogElement&&location.pathname==="/"){
 const preference="bgr-sponsored-hide-until-v1";
 let hiddenUntil=0,storageAvailable=true;
 try{hiddenUntil=Number(localStorage.getItem(preference)||0);}catch{storageAvailable=false;}
 function dismissSponsored(){
  try{localStorage.setItem(preference,String(Date.now()+86400000));}catch{/* Preference cannot persist in this browser. */}
  if(sponsoredDialog.open)sponsoredDialog.close();
 }
 for(const button of sponsoredDialog.querySelectorAll("[data-sponsored-close]"))button.addEventListener("click",dismissSponsored);
 sponsoredDialog.addEventListener("cancel",event=>{event.preventDefault();dismissSponsored();});
 sponsoredDialog.querySelector("[data-sponsored-discover]")?.addEventListener("click",dismissSponsored);
 if(storageAvailable&&!(hiddenUntil>Date.now())){
  // Leave the page accessible if the visitor has started typing or is in another dialog.
  setTimeout(()=>{
   if(document.visibilityState!=="visible"||document.querySelector("dialog[open]")||document.activeElement?.matches("input,textarea,select,button,a"))return;
   try{sponsoredDialog.showModal();}catch{/* The ordinary sponsored banner remains available. */}
  },1500);
 }
}

// A same-origin handoff preserves strict session and form-action security.
const stripeCheckoutContinue=document.getElementById("stripe-ad-checkout-continue");
if(stripeCheckoutContinue instanceof HTMLAnchorElement&&stripeCheckoutContinue.origin==="https://checkout.stripe.com"&&stripeCheckoutContinue.pathname.startsWith("/c/pay/"))location.replace(stripeCheckoutContinue.href);

const advertisingRequest=document.querySelector("#advertising-request-form");
if(advertisingRequest instanceof HTMLFormElement){
 const message=advertisingRequest.elements.namedItem("message"),count=advertisingRequest.querySelector("#ad-message-count");
 if(message instanceof HTMLTextAreaElement&&count){
  const updateCount=()=>{
   const limit=message.maxLength,used=message.value.length;
   count.textContent=used+" / "+limit+" characters";
   message.setCustomValidity(used>limit?"Promotion message must be "+limit+" characters or fewer.":"");
  };
  message.addEventListener("input",updateCount);updateCount();
 }
 const start=advertisingRequest.elements.namedItem("requested_start"),period=advertisingRequest.querySelector("#ad-campaign-period");
 if(start instanceof HTMLInputElement&&period){
  const updatePeriod=()=>{
   const date=start.value;
   if(!date||!start.validity.valid){period.textContent="Choose a valid start date";return;}
   const timestamp=Date.parse(date+"T00:00:00Z");
   if(!Number.isFinite(timestamp)){period.textContent="Choose a valid start date";return;}
   const display=iso=>iso.split("-").reverse().join(".");
   period.textContent=display(date)+" – "+display(new Date(timestamp+29*86400000).toISOString().slice(0,10));
  };
  start.addEventListener("input",updatePeriod);updatePeriod();
 }
 const file=advertisingRequest.elements.namedItem("upload_banner"),url=advertisingRequest.elements.namedItem("creative_url"),preview=advertisingRequest.querySelector(".advertising-upload-preview"),img=preview.querySelector("img"),feedback=advertisingRequest.querySelector("#advertising-upload-feedback");
 let objectUrl="";
 function validateBanner(){
  const selected=file.files[0];
  const error=selected&&(url.value.trim()?"Choose either an uploaded image or a banner URL.":selected.size>2097152?"Banner must be 2 MiB or smaller.":!["image/png","image/jpeg","image/webp"].includes(selected.type)?"Choose PNG, JPEG or WebP.":"");
  file.setCustomValidity(error||"");
  feedback.textContent=error||"";feedback.hidden=!error;
  return !error;
 }
 file.addEventListener("change",()=>{
  if(objectUrl)URL.revokeObjectURL(objectUrl);
  objectUrl="";preview.hidden=true;img.removeAttribute("src");
  if(validateBanner()&&file.files[0]){objectUrl=URL.createObjectURL(file.files[0]);img.src=objectUrl;preview.hidden=false;}
 });
 url.addEventListener("input",validateBanner);
 advertisingRequest.addEventListener("submit",event=>{if(!validateBanner()){event.preventDefault();file.reportValidity();}});
}
