// The offline screen's Try again button. The app puts the page to go back to
// in ?retry= and Chromium's error name in ?error=; the app's navigation
// rules still check wherever this sends the window.
"use strict";

(() => {
  const params = new URLSearchParams(location.search);
  const retry = params.get("retry");
  const error = params.get("error");
  const button = document.getElementById("retry");
  const code = document.getElementById("error");

  if (error && code) {
    code.textContent = `Error: ${error}`;
    code.hidden = false;
  }

  const tryAgain = () => {
    if (!retry || !button) return;
    button.setAttribute("aria-busy", "true");
    location.assign(retry);
  };

  button?.addEventListener("click", tryAgain);
  window.addEventListener("online", tryAgain);
  button?.focus();
})();
