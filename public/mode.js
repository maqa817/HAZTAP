document.documentElement.dataset.mode =
  localStorage.getItem("haztap-mode") === "dark" ? "dark" : "light";

if (
  location.hostname === "haztap-production.up.railway.app" ||
  new URLSearchParams(location.search).get("app") === "1"
) {
  document.documentElement.classList.add("app-view");
  const manifest = document.createElement("link");
  manifest.rel = "manifest";
  manifest.href = "/app.webmanifest";
  const theme = document.createElement("meta");
  theme.name = "theme-color";
  theme.content = "#102f56";
  document.head.append(manifest, theme);
}
