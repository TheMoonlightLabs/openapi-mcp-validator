(() => {
  const $ = (id) => document.getElementById(id);

  const PRESETS = {
    mcp: {
      name: "Valid MCP Tool Schema",
      spec: "mcp",
      data: {
        name: "search_demand_signals",
        description: "Search validated external human pain points from HN, Reddit, and X.",
        inputSchema: {
          type: "object",
          properties: {
            query: { type: "string", minLength: 1, description: "Search keywords" },
            limit: { type: "integer", minimum: 1, maximum: 50, default: 10 },
            sources: {
              type: "array",
              items: { type: "string", enum: ["hn", "reddit", "x"] }
            }
          },
          required: ["query"],
          additionalProperties: false
        }
      }
    },
    openapi_broken: {
      name: "Broken OpenAPI 3.1 Spec",
      spec: "openapi",
      data: {
        openapi: "3.1.0",
        info: { title: "Broken Orders API" },
        paths: {
          "/orders": {
            get: {
              responses: {
                "200": { description: "OK" }
              }
            }
          }
        }
      }
    },
    jsonrpc: {
      name: "Agent-Net JSON-RPC Contract",
      spec: "jsonrpc",
      data: {
        jsonrpc: "2.0",
        id: "req-101",
        method: "tools/call",
        params: {
          name: "validate_contract",
          arguments: {
            spec_type: "openapi",
            strict: true
          }
        }
      }
    }
  };

  const editor = $("schema-editor");
  const workerUrlInput = $("worker-url");
  const specMode = $("spec-mode");
  const statusBadge = $("status-badge");
  const statusText = $("status-text");
  const summaryHeadline = $("summary-headline");
  const reportList = $("report-list");
  const countErrors = $("count-errors");
  const countWarnings = $("count-warnings");
  const countPassed = $("count-passed");
  const tabAll = $("tab-count-all");
  const tabErr = $("tab-count-error");
  const tabWarn = $("tab-count-warning");
  const tabPass = $("tab-count-passed");
  const jsonSyntaxPill = $("json-syntax-pill");
  const detectedSpecPill = $("detected-spec-pill");
  const reportTimestamp = $("report-timestamp");
  const fallbackBanner = $("fallback-banner");
  const toast = $("toast");

  let activeFilter = "all";
  let lastFindings = [];

  function showToast(msg) {
    if (!toast) return;
    toast.textContent = msg;
    toast.classList.add("show");
    setTimeout(() => toast.classList.remove("show"), 2200);
  }

  function detectSpec(obj) {
    if (obj && typeof obj === "object") {
      if (obj.openapi || obj.swagger) return "openapi";
      if (obj.inputSchema || (obj.name && obj.description)) return "mcp";
      if (obj.jsonrpc === "2.0") return "jsonrpc";
    }
    return "unknown";
  }

  function validateClientSide(rawText) {
    const findings = [];
    let parsed;
    try {
      parsed = JSON.parse(rawText);
      if (jsonSyntaxPill) jsonSyntaxPill.textContent = "JSON: Valid";
    } catch (e) {
      if (jsonSyntaxPill) jsonSyntaxPill.textContent = "JSON: Syntax Error";
      findings.push({
        severity: "error",
        path: "$",
        message: "Invalid JSON syntax: " + e.message,
        fix: "Fix trailing commas, quotes, or brackets."
      });
      return { ok: false, spec: "unknown", findings };
    }

    const mode = specMode && specMode.value !== "auto" ? specMode.value : detectSpec(parsed);
    if (detectedSpecPill) detectedSpecPill.textContent = "Spec: " + mode.toUpperCase();

    if (mode === "openapi") {
      if (!parsed.openapi) findings.push({ severity: "error", path: "$.openapi", message: "Missing `openapi` version field.", fix: 'Add `"openapi": "3.1.0"`.' });
      else findings.push({ severity: "passed", path: "$.openapi", message: `OpenAPI ${parsed.openapi} declared.` });

      if (!parsed.info || !parsed.info.title) findings.push({ severity: "error", path: "$.info.title", message: "Missing `info.title`.", fix: "Provide API title." });
      if (!parsed.info || !parsed.info.version) findings.push({ severity: "error", path: "$.info.version", message: "Missing `info.version`.", fix: 'Add `"version": "1.0.0"` inside `info`.' });
      else findings.push({ severity: "passed", path: "$.info", message: "Info metadata complete." });

      if (!parsed.paths || typeof parsed.paths !== "object" || Object.keys(parsed.paths).length === 0) {
        findings.push({ severity: "error", path: "$.paths", message: "No paths defined.", fix: "Add at least one endpoint under `paths`." });
      } else {
        for (const [p, ops] of Object.entries(parsed.paths)) {
          for (const [m, op] of Object.entries(ops || {})) {
            if (!op.operationId) {
              findings.push({ severity: "warning", path: `$.paths['${p}'].${m}.operationId`, message: "Missing `operationId` (recommended for SDK & MCP tool generation).", fix: "Add a unique camelCase `operationId`." });
            }
            if (!op.responses) {
              findings.push({ severity: "error", path: `$.paths['${p}'].${m}.responses`, message: "Missing `responses` object.", fix: "Define at least a `200` response." });
            } else {
              findings.push({ severity: "passed", path: `$.paths['${p}'].${m}`, message: "Operation has valid response definitions." });
            }
          }
        }
      }
    } else if (mode === "mcp") {
      if (!parsed.name || typeof parsed.name !== "string") findings.push({ severity: "error", path: "$.name", message: "MCP tool requires string `name`.", fix: "Add snake_case tool `name`." });
      else findings.push({ severity: "passed", path: "$.name", message: `Tool name \`${parsed.name}\` valid.` });

      if (!parsed.description) findings.push({ severity: "warning", path: "$.description", message: "Missing `description` for LLM tool selection.", fix: "Add concise tool description." });
      else findings.push({ severity: "passed", path: "$.description", message: "Tool description present." });

      if (!parsed.inputSchema || parsed.inputSchema.type !== "object") {
        findings.push({ severity: "error", path: "$.inputSchema", message: "MCP `inputSchema` must be a JSON Schema with `type: \"object\"`.", fix: 'Set `"inputSchema": { "type": "object", "properties": {} }`.' });
      } else {
        findings.push({ severity: "passed", path: "$.inputSchema", message: "Valid root `object` inputSchema." });
        if (parsed.inputSchema.additionalProperties !== false) {
          findings.push({ severity: "warning", path: "$.inputSchema.additionalProperties", message: "Consider `additionalProperties: false` for strict tool calling.", fix: 'Add `"additionalProperties": false`.' });
        }
      }
    } else {
      if (parsed.jsonrpc !== "2.0") findings.push({ severity: "warning", path: "$.jsonrpc", message: 'Expected `"jsonrpc": "2.0"` for JSON-RPC contracts.', fix: 'Add `"jsonrpc": "2.0"`.' });
      else findings.push({ severity: "passed", path: "$.jsonrpc", message: "JSON-RPC 2.0 envelope valid." });
      if (!parsed.method) findings.push({ severity: "error", path: "$.method", message: "Missing `method` name.", fix: "Add RPC `method` string." });
      else findings.push({ severity: "passed", path: "$.method", message: `Method \`${parsed.method}\` declared.` });
    }

    const errors = findings.filter((f) => f.severity === "error").length;
    return { ok: errors === 0, spec: mode, findings };
  }

  function renderReport(result) {
    lastFindings = result.findings || [];
    const errors = lastFindings.filter((f) => f.severity === "error").length;
    const warnings = lastFindings.filter((f) => f.severity === "warning").length;
    const passed = lastFindings.filter((f) => f.severity === "passed").length;

    if (countErrors) countErrors.textContent = errors;
    if (countWarnings) countWarnings.textContent = warnings;
    if (countPassed) countPassed.textContent = passed;
    if (tabAll) tabAll.textContent = lastFindings.length;
    if (tabErr) tabErr.textContent = errors;
    if (tabWarn) tabWarn.textContent = warnings;
    if (tabPass) tabPass.textContent = passed;

    if (statusBadge) {
      statusBadge.className = "status-badge " + (errors === 0 ? "pass" : "fail");
    }
    if (statusText) statusText.textContent = errors === 0 ? "CONTRACT VALID" : `${errors} ERROR${errors > 1 ? "S" : ""}`;
    if (summaryHeadline) {
      summaryHeadline.textContent = errors === 0
        ? `All ${passed} structural checks passed (${warnings} warning${warnings === 1 ? "" : "s"}).`
        : `Found ${errors} blocking contract error${errors === 1 ? "" : "s"} and ${warnings} warning${warnings === 1 ? "" : "s"}.`;
    }
    if (reportTimestamp) reportTimestamp.textContent = new Date().toLocaleTimeString();

    if (!reportList) return;
    reportList.innerHTML = "";
    const filtered = activeFilter === "all" ? lastFindings : lastFindings.filter((f) => f.severity === activeFilter);
    filtered.forEach((f) => {
      const li = document.createElement("div");
      li.className = `finding-item ${f.severity}`;
      li.innerHTML = `
        <div class="finding-head">
          <span class="sev-pill ${f.severity}">${f.severity.toUpperCase()}</span>
          <code class="finding-path">${f.path}</code>
        </div>
        <div class="finding-msg">${f.message}</div>
        ${f.fix ? `<div class="finding-fix">Fix: ${f.fix}</div>` : ""}
      `;
      reportList.appendChild(li);
    });
  }

  async function runValidation() {
    if (!editor) return;
    const raw = editor.value;
    const url = workerUrlInput ? workerUrlInput.value.trim() : "";
    if (url) {
      try {
        const res = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: raw
        });
        const data = await res.json();
        if (fallbackBanner) fallbackBanner.style.display = "none";
        if (Array.isArray(data.findings)) {
          renderReport(data);
          return;
        }
      } catch (e) {
        if (fallbackBanner) {
          fallbackBanner.style.display = "block";
          fallbackBanner.textContent = "Worker endpoint unreachable — using client-side structural validator.";
        }
      }
    }
    renderReport(validateClientSide(raw));
  }

  document.querySelectorAll("[data-preset]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const p = PRESETS[btn.getAttribute("data-preset")];
      if (p && editor) {
        editor.value = JSON.stringify(p.data, null, 2);
        runValidation();
        showToast("Loaded: " + p.name);
      }
    });
  });

  document.querySelectorAll("[data-filter]").forEach((btn) => {
    btn.addEventListener("click", () => {
      activeFilter = btn.getAttribute("data-filter");
      document.querySelectorAll("[data-filter]").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      renderReport({ findings: lastFindings });
    });
  });

  if ($("btn-validate")) $("btn-validate").addEventListener("click", runValidation);
  if ($("btn-test-endpoint")) $("btn-test-endpoint").addEventListener("click", runValidation);
  if ($("btn-format")) {
    $("btn-format").addEventListener("click", () => {
      try {
        editor.value = JSON.stringify(JSON.parse(editor.value), null, 2);
        runValidation();
      } catch (e) {
        showToast("Cannot format invalid JSON");
      }
    });
  }
  if ($("btn-minify")) {
    $("btn-minify").addEventListener("click", () => {
      try {
        editor.value = JSON.stringify(JSON.parse(editor.value));
        runValidation();
      } catch (e) {
        showToast("Cannot minify invalid JSON");
      }
    });
  }
  if ($("btn-clear")) $("btn-clear").addEventListener("click", () => { editor.value = "{}"; runValidation(); });
  if ($("btn-copy-json")) {
    $("btn-copy-json").addEventListener("click", () => {
      navigator.clipboard?.writeText(editor.value);
      showToast("Copied JSON to clipboard");
    });
  }
  if ($("btn-theme")) {
    $("btn-theme").addEventListener("click", () => {
      document.documentElement.classList.toggle("light");
    });
  }

  if (editor) {
    editor.value = JSON.stringify(PRESETS.mcp.data, null, 2);
    editor.addEventListener("input", () => {
      if ($("size-status")) $("size-status").textContent = editor.value.length + " B";
    });
    runValidation();
  }
})();
