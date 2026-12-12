document.getElementById("startBtn")?.addEventListener("click", () => {
  const status = document.getElementById("status");
  if (status) status.textContent = "جاري الاستماع...";
});
