(() => {
  const byId = (id) => document.getElementById(id);
  const text = (id, value) => {
    const element = byId(id);
    if (element.textContent !== String(value)) element.textContent = value;
  };
  const value = (id) => byId(id).value;
  const selected = (select) => select.options[select.selectedIndex];
  const copy = byId("copy");
  const copyGuard = byId("copyGuard");
  const limit = byId("limit");
  let limitFor;

  // Compare the entered decimal with the CLI number's printed value. Allow
  // equivalent forms such as 1.50 and 15e-1 without rounding a team's limit.
  function decimal(value) {
    const [mantissa, exponent = "0"] = value.toLowerCase().split("e");
    const [integer, fraction = ""] = mantissa.replace(/^-/, "").split(".");
    const digits = (integer + fraction).replace(/^0+/, "");
    if (!digits) return "0";
    const significant = digits.replace(/0+$/, "");
    const power =
      Number(exponent) - fraction.length + digits.length - significant.length;
    return (value.startsWith("-") ? "-" : "") + significant + "e" + power;
  }
  function limitError(value) {
    if (!value) return "";
    if (
      value.length > 80 ||
      !/^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/.test(value) ||
      !Number.isFinite(Number(value))
    )
      return "Enter a finite number in the original units. Use a decimal point and omit spaces, commas and units.";
    if (decimal(value) !== decimal(String(Number(value))))
      return "This number would change precision. Check the exact score in the CLI output.";
    return "";
  }

  function setGuardMode(guard) {
    const target = guard ? value("challenge") + "/" + value("pin") : null;
    if (!target || target !== limitFor) limit.value = "";
    limitFor = target;
    if (!guard) limit.disabled = true;
    limit.removeAttribute("aria-invalid");
    text("limitError", "");
    text("guardCommand", "");
    text("guardStatus", "");
    copyGuard.hidden = copyGuard.disabled = byId("measurement").hidden = true;
    byId("baseField").hidden = byId("baseHelp").hidden = guard;
    byId("limitField").hidden = !guard;
    byId("pin").required = byId("optionalPin").hidden = guard;
    byId("previewNote").hidden = guard;
    text("plan", guard ? "Protect a merged score" : "Plan a local review");
    text("budgetUnit", guard ? "measurement at most" : "measurements at most");
    text("commandHeading", guard ? "1. Check the benchmark" : "Preview command");
    text("copy", guard ? "Copy check" : "Copy preview");
  }
  function scoreCheck(challenge, pin) {
    const cli = "aptllm --challenge " + challenge + " --expect-benchmark " + pin;
    text("budget", "1");
    byId("budgetCount").hidden = false;
    byId("budgetPrompt").hidden = true;
    text(
      "breakdown",
      "One development run. A regression returns the score and exits with a failure. If validation fails, the CLI withholds the score.",
    );
    text("command", cli + " check");
    copy.hidden = copy.disabled = false;
    byId("measurement").hidden = false;
    limit.disabled = false;
    const error = limitError(limit.value);
    const ready = !!limit.value && !error;
    byId("limitPrompt").hidden = ready;
    byId("guardOutcome").hidden = !ready;
    if (error) {
      limit.setAttribute("aria-invalid", "true");
      text("limitError", error);
    }
    if (ready) {
      text("guardCommand", cli + " baseline --guard-score " + limit.value);
      copyGuard.hidden = copyGuard.disabled = false;
    }
  }
  let revision = 0;
  let problem;
  function pointTo(id, title, explanation, action) {
    problem = byId(id);
    text("budget", "—");
    text("budgetPrompt", title);
    text("breakdown", explanation);
    text("repair", action);
    byId("repair").hidden = false;
    problem.setAttribute("aria-describedby", "breakdown");
  }
  byId("repair").addEventListener("click", () => {
    refresh();
    (problem ?? copy).focus();
  });

  function preview() {
    revision++;
    text("command", "");
    text("status", "");
    copy.disabled = copy.hidden = true;
    problem?.removeAttribute("aria-describedby");
    problem = undefined;
    byId("budgetPrompt").hidden = false;
    byId("budgetCount").hidden =
      byId("timing").hidden =
      byId("metric").hidden =
      byId("repair").hidden =
        true;
    text("timing", "");
    text("metric", "");
    byId("require").removeAttribute("aria-describedby");
    const guard = value("mode") === "guard" && source.selectedIndex === 0;
    setGuardMode(guard);
    if (source.selectedIndex < 0) {
      text("modeInfo", "");
      pointTo(
        "source",
        "Benchmark unavailable",
        "Choose a different project or use a local benchmark.",
        "Choose a project",
      );
      return;
    }
    const data = selected(source).dataset;
    if (source.value) {
      text(
        "metric",
        data.unit +
          (data.direction === "min"
            ? " · Lower is better"
            : " · Higher is better"),
      );
      byId("metric").hidden = false;
    }
    const mode = value("mode");
    const review = mode === "review",
      confirm = mode === "confirm";
    byId("repeats").hidden = confirm || guard;
    byId("confirmationField").hidden = !(confirm || review);
    const confirmationPin = confirm || review ? value("confirmationPin") : "";
    byId("validator").hidden = byId("threshold").hidden = !review;
    const guidance = {
      guard: "Verify the commit yourself. Check the fingerprint, units and direction without running project code. Settings stay in this tab.",
      review: "Check aptllm review --help first. Each pair must improve by at least the minimum with no lost criteria. Ties block confirmation. If the project has no validator, run its tests separately before clearing the requirement.",
      confirm: "Use once after selecting the edit. Requires separate confirmation rules. Check the final score and every guard.",
      develop: "Use for exploration. Review every pair and the project tests before choosing one edit for confirmation.",
    };
    text("modeInfo", guidance[mode]);
    const { challenge, base, pin, repeat, minimum } = Object.fromEntries(
      ["challenge", "base", "pin", "repeat", "minimum"].map((id) => [
        id,
        value(id),
      ]),
    );
    const gainError =
      minimum.length <= 32 && /^(0|[1-9][0-9]*)(\.[0-9]+)?$/.test(minimum)
        ? limitError(minimum)
        : "Enter a nonnegative decimal with up to 32 characters.";
    const fields = [
      [
        "challenge",
        /^[a-z0-9][a-z0-9-]{0,47}$/.test(challenge),
        "Enter a challenge name with up to 48 lowercase letters, digits or hyphens. Start with a letter or digit.",
      ],
      [
        "base",
        guard || /^(HEAD|[a-f0-9]{40}|[a-f0-9]{64})$/.test(base),
        "Use HEAD or a full lowercase commit ID.",
      ],
      [
        "repeat",
        guard || confirm || /^(?:[1-9]|1[0-9]|20)$/.test(repeat),
        "Choose 1 to 20 pairs.",
      ],
      ["minimum", !review || !gainError, gainError],
      [
        "pin",
        (!guard && !pin) || /^[a-f0-9]{64}$/.test(pin),
        guard
          ? "Enter the full 64-character lowercase fingerprint from your reviewed benchmark."
          : "Use all 64 lowercase hex characters or leave the fingerprint blank.",
      ],
      [
        "confirmationPin",
        !confirmationPin || /^[a-f0-9]{64}$/.test(confirmationPin),
        "Use all 64 lowercase hex characters for confirmation or leave the fingerprint blank.",
      ],
    ];
    for (const [id, valid] of fields) {
      const input = byId(id);
      if (valid || (revision === 1 && id === "challenge" && !challenge))
        input.removeAttribute("aria-invalid");
      else input.setAttribute("aria-invalid", "true");
      input.removeAttribute("aria-describedby");
    }
    const invalid = fields.find(([, valid]) => !valid);
    if (invalid) {
      limit.disabled = true;
      if (invalid[0] === "challenge" && !challenge)
        pointTo(
          "challenge",
          guard ? "Choose a local challenge" : "Choose a benchmark",
          guard
            ? "Use the name and benchmark fingerprint from your team’s reviewed result."
            : "Enter a challenge from your own repository or pick a published project to see the command and run budget.",
          "Enter a challenge",
        );
      else
        pointTo(invalid[0], "Check your settings", invalid[2], "Go to field");
      return;
    }
    if (guard) return scoreCheck(challenge, pin);
    const noValidator = selected(source)?.dataset.validator === "false";
    if (review && noValidator && byId("require").checked) {
      pointTo(
        "require",
        "Check correctness first",
        "This revision declares no separate validator. Run the project tests and check that an incorrect edit fails. Clear the validator requirement only after those checks.",
        "Review requirement",
      );
      return;
    }
    const count = confirm ? 2 : 2 * Number(repeat) + (review ? 2 : 0);
    text("budget", count);
    byId("budgetCount").hidden = false;
    byId("budgetPrompt").hidden = true;
    if (source.value && Number(data.timeout) > 0) {
      const seconds = Number(data.timeout) / 1000;
      const total = seconds * count * (noValidator ? 1 : 2);
      text(
        "timing",
        "Timeouts · " +
          seconds +
          " s per command · " +
          total +
          " s combined across the full budget. Actual duration and setup time vary.",
      );
      byId("timing").hidden = false;
    }
    text(
      "breakdown",
      (confirm
        ? "One confirmation pair."
        : 2 * Number(repeat) +
          " development measurements" +
          (review ? " and up to 2 for confirmation." : ".")) +
        (noValidator
          ? " No separate validator. Check correctness with project tests."
          : review && byId("require").checked
            ? " Requires up to " + count + " validation runs."
            : " If declared, validation runs before each measurement."),
    );
    const args = [
      "aptllm",
      "--challenge",
      challenge,
      review ? "review" : "compare",
      "--base",
      base,
    ];
    if (confirm) args.push("--confirm");
    else args.push("--repeat", repeat);
    if (review) {
      args.push("--min-gain", minimum);
      if (byId("require").checked) args.push("--require-validation");
    } else if (!confirm) args.push("--progress");
    args.push("--dry-run");
    if (pin) args.push("--expect-benchmark", pin);
    if (confirmationPin) args.push("--expect-confirmation", confirmationPin);
    text("command", args.join(" "));
    copy.hidden = copy.disabled = false;
  }

  async function copyCommand(button, id, status, success) {
    if (button.disabled) return;
    const command = byId(id);
    const reviewed = command.textContent;
    const restored = refresh();
    if (restored || reviewed !== command.textContent || button.disabled) {
      text(
        button.hidden ? "status" : status,
        "Settings changed. Review the updated command before copying.",
      );
      return;
    }
    const current = revision;
    button.disabled = true;
    try {
      await navigator.clipboard.writeText(reviewed);
      if (revision === current) text(status, success);
    } catch {
      if (revision !== current) return;
      command.focus();
      const selection = window.getSelection();
      selection.selectAllChildren(command);
      text(status, "Selected. Use your device’s Copy command.");
    } finally {
      if (revision === current) button.disabled = false;
    }
  }
  copy.onclick = () =>
    copyCommand(
      copy,
      "command",
      "status",
      value("mode") === "guard" ? "Check copied" : "Preview copied",
    );
  copyGuard.onclick = () =>
    copyCommand(copyGuard, "guardCommand", "guardStatus", "Measurement copied");
  const source = byId("source");
  const custom = { challenge: "", base: "HEAD", pin: "", confirmationPin: "" };
  function publicValues(data) {
    return {
      challenge: data.challenge,
      base: data.revision,
      pin: data.pin,
      confirmationPin: data.confirmationPin ?? "",
    };
  }
  // Autofill and history restoration can replace a single control without
  // an input event. A public source always owns all four pinned fields.
  function refresh() {
    const option = selected(source);
    if (
      !option ||
      option.value !== location.hash.slice(1) ||
      !selected(byId("mode")) ||
      selected(byId("mode")).disabled ||
      (option.value &&
        Object.entries(publicValues(option.dataset)).some(
          ([key, expected]) => value(key) !== expected,
        ))
    ) {
      fromLink();
      return true;
    }
    if (!option.value)
      for (const key of Object.keys(custom)) custom[key] = value(key);
    preview();
    return false;
  }
  function applySource() {
    const missing = source.selectedIndex < 0;
    const data = selected(source)?.dataset;
    const pinned = !missing && !!source.value;
    const lock = byId("locked");
    lock.hidden = !pinned;
    lock.open = false;
    lock.querySelector("summary code").textContent = pinned
      ? data.revision.slice(0, 7)
      : "";
    text("lockedBase", pinned ? data.revision : "");
    text("lockedBenchmark", pinned ? data.pin : "");
    text(
      "lockedConfirmation",
      pinned ? (data.confirmationPin ?? "None declared") : "",
    );
    byId("noConfirmation").hidden = !pinned || data.confirmation === "true";
    byId("ownPins").hidden = byId("ownBase").hidden = pinned;
    byId("parameters").hidden = missing;
    byId("missingSource").hidden = !missing;
    if (missing) {
      byId("record").removeAttribute("href");
      for (const key of Object.keys(custom)) byId(key).value = "";
      preview();
      return;
    }
    byId("publicInfo").hidden = !pinned;
    byId("mode").querySelector('option[value="guard"]').textContent = pinned
      ? "After merge (your project only)"
      : "Guard a score after merge";
    byId("ownInfo").hidden = pinned;
    byId("record").href = "/#chart/" + source.value + "/reproduce";
    const fields = pinned ? publicValues(data) : custom;
    for (const key of Object.keys(fields)) {
      byId(key).readOnly = pinned;
      byId(key).value = fields[key];
    }
    byId("mode").value = "develop";
    byId("require").checked = true;
    for (const choice of byId("mode").options) {
      choice.disabled =
        pinned &&
        (choice.value === "guard" ||
          (choice.value !== "develop" && data.confirmation !== "true"));
    }
    preview();
  }
  function fromLink() {
    const id = location.hash.slice(1);
    source.selectedIndex = Array.from(source.options).findIndex(
      (option) => option.value === id,
    );
    applySource();
  }
  byId("restoreCustom").onclick = () => {
    source.value = "";
    history.replaceState(null, "", location.pathname);
    applySource();
    byId("challenge").focus();
  };
  byId("settings").addEventListener("input", (event) => {
    if (event.target === source) {
      history.replaceState(
        null,
        "",
        location.pathname + (source.value ? "#" + source.value : ""),
      );
      applySource();
    } else refresh();
  });
  window.addEventListener("hashchange", fromLink);
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) refresh();
  });
  fromLink();
  byId("directGuide").hidden = true;
  byId("planner").hidden = false;
})();
