"use strict";

// Use the reviewed catalog embedded at build time. A fragment can pick a
// record and a mode. It cannot supply text, arguments or a repository.
(() => {
  const el = (id) => document.getElementById(id);
  const { tasks } = JSON.parse(el("catalog").content.textContent);
  const byId = new Map(tasks.map((task) => [task.id, task]));
  const picker = el("task");
  let generation = 0;
  let active;
  for (const item of tasks)
    picker.add(
      new Option(
        (item.project === "AptLLM Runner" ? "Runner" : item.project) +
          " / " +
          item.challenge,
        item.id,
      ),
    );

  function render() {
    generation++;
    const [id, mode, ...extra] = (
      location.hash.slice(1) || "aptllm-runner-search"
    ).split("/");
    const editing = mode === "improve";
    const item =
      extra.length || (mode !== undefined && !editing) ? null : byId.get(id);
    active = item && { item, editing, hash: location.hash };
    picker.value = item?.id ?? "";
    el("improve").checked = !!item && editing;
    el("inspect").checked = !el("improve").checked;
    el("copy").disabled = !item;
    el("preview").open = false;
    el("copied").textContent = "";
    el("brief").value = "";
    el("assignment").hidden = !item;
    el("unavailable").hidden = !!item;
    el("builder").hidden = false;
    if (!item) {
      for (const link of ["run", "source", "review"])
        el(link).removeAttribute("href");
      return;
    }
    el("output").textContent = item.title;
    el("source").href = item.source;
    el("kind").textContent = editing ? "One local edit" : "Read only";
    el("goal").textContent =
      item.metric +
      (item.direction === "min" ? " · Lower wins" : " · Higher wins");
    el("scope").textContent =
      (editing ? "Edit only " : "Inspect ") +
      item.solution +
      " at " +
      item.revision.slice(0, 7);
    el("checks").textContent =
      (item.validator
        ? "Validator declared"
        : "No validator declared. Check project tests") +
      (item.confirmation ? " · Separate confirmation" : " · Development only");
    const initial = item.replayPairs
      ? item.replayPairs + " replay pairs"
      : "1 baseline";
    el("count").textContent = editing
      ? "Up to " +
        item.maxMeasurements +
        " measurements · " +
        initial +
        ", 3 edit pairs" +
        (item.confirmation ? " and 1 confirmation pair" : "")
      : "0 measurements · No edits";
    el("tools").textContent = editing
      ? item.requirements
      : "Read access to the pinned source";
    el("brief").value = editing ? item.briefs.improve : item.briefs.inspect;
    el("run").href = "/#chart/" + item.id + "/reproduce";
    el("review").href = "/teams/#" + item.id;
  }
  function select() {
    if (!picker.value) return;
    history.replaceState(
      null,
      "",
      "#" + picker.value + (el("improve").checked ? "/improve" : ""),
    );
    render();
  }
  picker.addEventListener("change", () => {
    // A new project has a different scope. Always begin with a plan.
    el("inspect").checked = true;
    select();
  });
  for (const id of ["inspect", "improve"])
    el(id).addEventListener("change", select);
  el("copy").addEventListener("click", async () => {
    const brief = el("brief");
    if (!active) return;
    const { item, editing, hash } = active;
    // A restored picker or radio can disagree with the text, and fragment
    // navigation can race a click. Never transfer a previous edit scope.
    if (
      hash !== location.hash ||
      picker.value !== item.id ||
      el("improve").checked !== editing ||
      el("inspect").checked === editing ||
      brief.value !== (editing ? item.briefs.improve : item.briefs.inspect)
    ) {
      if (hash !== location.hash || !picker.value) render();
      else {
        el("inspect").checked = true;
        select();
      }
      el("copied").textContent =
        "Selection changed. Review the instructions before copying.";
      return;
    }
    const current = generation;
    el("copy").disabled = true;
    el("copied").textContent = "";
    try {
      await navigator.clipboard.writeText(brief.value);
      if (generation === current)
        el("copied").textContent =
          "Copied. Review it before sending to your agent.";
    } catch {
      if (generation !== current) return;
      el("preview").open = true;
      brief.focus();
      brief.select();
      el("copied").textContent = "Copy the selected instructions manually.";
    } finally {
      if (generation === current) el("copy").disabled = false;
    }
  });
  window.addEventListener("hashchange", render);
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) render();
  });
  render();
})();
