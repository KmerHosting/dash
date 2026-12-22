// Runs before the first paint: visitors who chose the dark theme never see a white flash.
// Same storage key as src/components/carbon-theme-provider.tsx. Light is the default.
(function () {
  try {
    var saved = window.localStorage.getItem("kmerhosting-dash-theme-v2");
    if (saved !== "g100" && saved !== "g90") return;
    document.documentElement.setAttribute("data-carbon-theme", "g100");
    document.documentElement.style.colorScheme = "dark";
  } catch (error) {
    // Storage blocked: keep the light theme.
  }
})();
