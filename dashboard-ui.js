const form = document.querySelector("[data-settings-form]");
const state = document.querySelector("#save-state");
const search = document.querySelector("#settings-search");

if (form && state) {
  let dirty = false;
  const reset = form.querySelector("[data-reset-settings]");
  const save = form.querySelector("[data-save-settings]");
  const markDirty = () => {
    dirty = true;
    state.textContent = "Änderungen nicht gespeichert";
    state.dataset.state = "dirty";
    if (reset) reset.disabled = false;
    if (save) save.disabled = false;
  };
  form.addEventListener("input", (event) => {
    if (event.target === search) return;
    markDirty();
  });
  form.addEventListener("change", (event) => {
    if (event.target === search) return;
    markDirty();
  });
  form.addEventListener("reset", () => {
    queueMicrotask(() => {
      dirty = false;
      state.textContent = "Änderungen verworfen";
      state.dataset.state = "clean";
      if (reset) reset.disabled = true;
      if (save) save.disabled = true;
    });
  });
  form.addEventListener("submit", () => {
    state.textContent = "Speichert …";
    state.dataset.state = "saving";
    if (save) save.disabled = true;
  });
  window.addEventListener("beforeunload", (event) => {
    if (!dirty) return;
    event.preventDefault();
    event.returnValue = "";
  });
  const dropList=form.querySelector("[data-drop-time-list]"),dropAdd=form.querySelector("[data-add-drop-time]"),dropTemplate=form.querySelector("[data-drop-time-template]"),dropCount=form.querySelector("[data-drop-time-count]");
  const initialDropTimes=dropList?[...dropList.querySelectorAll('input[name="dropTimes"]')].map(input=>input.value):[];
  const updateDropControls=()=>{if(!dropList)return;const count=dropList.querySelectorAll('input[name="dropTimes"]').length;if(dropCount)dropCount.textContent=`${count} von 24`;if(dropAdd)dropAdd.disabled=count>=24;dropList.querySelectorAll("[data-remove-drop-time]").forEach(button=>button.disabled=count<=1);};
  updateDropControls();
  dropAdd?.addEventListener("click",()=>{if(!dropList||!dropTemplate||dropList.querySelectorAll('input[name="dropTimes"]').length>=24)return;dropList.append(dropTemplate.content.cloneNode(true));updateDropControls();dropList.querySelector('input[name="dropTimes"]:last-of-type')?.dispatchEvent(new Event("input",{bubbles:true}));});
  dropList?.addEventListener("click",event=>{const button=event.target.closest("[data-remove-drop-time]");if(!button||dropList.querySelectorAll('input[name="dropTimes"]').length<=1)return;button.closest(".drop-time-row")?.remove();updateDropControls();state.textContent="Änderungen nicht gespeichert";state.dataset.state="dirty";if(reset)reset.disabled=false;if(save)save.disabled=false;});
  form.addEventListener("reset",()=>queueMicrotask(()=>{if(!dropList||!dropTemplate)return;dropList.replaceChildren();for(const value of initialDropTimes){const row=dropTemplate.content.cloneNode(true);row.querySelector('input[name="dropTimes"]').value=value;dropList.append(row);}updateDropControls();}));
}

if (search) {
  const cards = [...document.querySelectorAll(".settings-card")];
  const links = [...document.querySelectorAll(".settings-sidebar .setting-link")];
  const empty = document.createElement("p");
  empty.className = "settings-no-results";
  empty.textContent = "Keine passende Einstellung in diesem Bereich gefunden.";
  empty.hidden = true;
  document.querySelector(".settings-main")?.prepend(empty);
  const filter = () => {
    const query = search.value.trim().toLocaleLowerCase("de");
    let visibleCards = 0;
    for (const card of cards) {
      const visible = !query || card.textContent.toLocaleLowerCase("de").includes(query);
      card.hidden = !visible;
      if (visible) visibleCards++;
    }
    for (const link of links) {
      const visible = !query || link.textContent.toLocaleLowerCase("de").includes(query);
      link.hidden = !visible;
    }
    empty.hidden = visibleCards > 0;
  };
  search.addEventListener("input", filter);
}

for (const card of document.querySelectorAll(".settings-card")) {
  card.classList.add("ui-enter");
}
