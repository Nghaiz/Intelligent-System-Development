// Chạy trước khi vẽ để không chớp sai chế độ màu. CSP cấm script nội tuyến nên phải là tệp riêng.
(() => {
  const root = document.documentElement;
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem("dnx.prefs") || "{}"); } catch { saved = {}; }
  const dark = saved.theme ? saved.theme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
  root.dataset.theme = dark ? "dark" : "light";
  if (saved.largeText) root.dataset.text = "large";
})();
