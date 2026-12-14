// Complete a same-origin OAuth form POST without allowing cross-origin form submissions.
const googleStart = document.getElementById("google-oauth-start");
if (googleStart instanceof HTMLAnchorElement &&
    googleStart.origin === "https://accounts.google.com" &&
    googleStart.pathname === "/o/oauth2/v2/auth" &&
    !googleStart.username && !googleStart.password && !googleStart.hash) {
  location.replace(googleStart.href);
}
