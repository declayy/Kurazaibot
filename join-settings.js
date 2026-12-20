document.addEventListener("DOMContentLoaded", () => {
  const list = document.getElementById("join-route-list"),
    template = document.getElementById("join-route-template"),
    add = document.getElementById("add-join-route"),
    help = document.getElementById("join-route-help");
  if (!list || !template || !add) return;
  const update = () => {
    const count = list.querySelectorAll("[data-join-route]").length;
    add.disabled = count >= 20;
    if (help)
      help.textContent = count >= 20
        ? "Maximal 20 zusätzliche Startkanäle erreicht."
        : `${count} zusätzliche Startkanäle · bis zu 20 möglich.`;
  };
  add.addEventListener("click", () => {
    if (list.querySelectorAll("[data-join-route]").length >= 20) return;
    list.append(template.content.cloneNode(true));
    update();
    list.lastElementChild?.querySelector('input[name="extraJoinChannel"]')?.focus();
  });
  list.addEventListener("click", (event) => {
    const button = event.target.closest("[data-remove-join]");
    if (!button) return;
    button.closest("[data-join-route]")?.remove();
    update();
  });
  update();
});
