const HTTP_METHODS = new Set([
  "get", "put", "post", "delete", "options", "head", "patch", "trace"
]);

export function validateOpenAPI(spec) {
  const errors = [];
  const warnings = [];

  if (!spec || typeof spec !== "object" || Array.isArray(spec)) {
    return {
      kind: "openapi",
      valid: false,
      errors: [{ path: "$", message: "Spec must be a non-null JSON object." }],
      warnings: [],
      stats: { paths: 0, operations: 0 }
    };
  }

  if (typeof spec.openapi !== "string" || !/^3\.(0|1)\.\d+/.test(spec.openapi)) {
    errors.push({
      path: "$.openapi",
      message: "Missing or unsupported 'openapi' version (expected 3.0.x or 3.1.x)."
    });
  }

  if (!spec.info || typeof spec.info !== "object") {
    errors.push({ path: "$.info", message: "Missing required 'info' object." });
  } else {
    if (typeof spec.info.title !== "string" || !spec.info.title.trim()) {
      errors.push({ path: "$.info.title", message: "Missing non-empty 'info.title'." });
    }
    if (typeof spec.info.version !== "string" || !spec.info.version.trim()) {
      errors.push({ path: "$.info.version", message: "Missing non-empty 'info.version'." });
    }
  }

  let pathCount = 0;
  let operationCount = 0;
  const seenOperationIds = new Set();

  if (!spec.paths || typeof spec.paths !== "object" || Array.isArray(spec.paths)) {
    errors.push({ path: "$.paths", message: "Missing required 'paths' object." });
  } else {
    for (const [route, pathItem] of Object.entries(spec.paths)) {
      if (!route.startsWith("/")) {
        errors.push({ path: `$.paths['${route}']`, message: "Path key must start with '/'." });
      }
      if (!pathItem || typeof pathItem !== "object" || Array.isArray(pathItem)) {
        errors.push({ path: `$.paths['${route}']`, message: "Path item must be an object." });
        continue;
      }
      pathCount++;
      for (const [method, op] of Object.entries(pathItem)) {
        if (!HTTP_METHODS.has(method.toLowerCase())) continue;
        operationCount++;
        const opPath = `$.paths['${route}'].${method}`;
        if (!op || typeof op !== "object") {
          errors.push({ path: opPath, message: "Operation must be an object." });
          continue;
        }
        if (op.operationId) {
          if (seenOperationIds.has(op.operationId)) {
            errors.push({ path: `${opPath}.operationId`, message: `Duplicate operationId '${op.operationId}'.` });
          }
          seenOperationIds.add(op.operationId);
        } else {
          warnings.push({ path: opPath, message: "Missing 'operationId' (recommended for SDK/client generation)." });
        }
        if (!op.responses || typeof op.responses !== "object" || Object.keys(op.responses).length === 0) {
          errors.push({ path: `${opPath}.responses`, message: "Operation must define at least one response." });
        }
      }
    }
  }

  return {
    kind: "openapi",
    valid: errors.length === 0,
    errors,
    warnings,
    stats: { paths: pathCount, operations: operationCount }
  };
}

export function validateMCPManifest(manifest) {
  const errors = [];
  const warnings = [];

  if (!manifest || typeof manifest !== "object" || Array.isArray(manifest)) {
    return {
      kind: "mcp",
      valid: false,
      errors: [{ path: "$", message: "MCP manifest must be a non-null JSON object." }],
      warnings: [],
      stats: { tools: 0 }
    };
  }

  if (typeof manifest.name !== "string" || !manifest.name.trim()) {
    errors.push({ path: "$.name", message: "Missing non-empty server/manifest 'name'." });
  }
  if (typeof manifest.version !== "string" || !manifest.version.trim()) {
    warnings.push({ path: "$.version", message: "Missing 'version' string." });
  }

  if (!Array.isArray(manifest.tools)) {
    errors.push({ path: "$.tools", message: "Missing 'tools' array." });
    return {
      kind: "mcp",
      valid: false,
      errors,
      warnings,
      stats: { tools: 0 }
    };
  }

  const seenTools = new Set();
  manifest.tools.forEach((tool, idx) => {
    const tPath = `$.tools[${idx}]`;
    if (!tool || typeof tool !== "object") {
      errors.push({ path: tPath, message: "Tool entry must be an object." });
      return;
    }
    if (typeof tool.name !== "string" || !/^[a-zA-Z0-9_-]+$/.test(tool.name)) {
      errors.push({ path: `${tPath}.name`, message: "Tool 'name' must be non-empty alphanumeric/underscore/hyphen." });
    } else if (seenTools.has(tool.name)) {
      errors.push({ path: `${tPath}.name`, message: `Duplicate tool name '${tool.name}'.` });
    } else {
      seenTools.add(tool.name);
    }

    if (typeof tool.description !== "string" || tool.description.trim().length < 5) {
      warnings.push({ path: `${tPath}.description`, message: "Tool 'description' should be at least 5 characters for LLM clarity." });
    }

    if (!tool.inputSchema || typeof tool.inputSchema !== "object") {
      errors.push({ path: `${tPath}.inputSchema`, message: "Tool must define an 'inputSchema' JSON Schema object." });
    } else {
      if (tool.inputSchema.type !== "object") {
        errors.push({ path: `${tPath}.inputSchema.type`, message: "inputSchema.type must be 'object'." });
      }
      const props = tool.inputSchema.properties;
      if (props && typeof props !== "object") {
        errors.push({ path: `${tPath}.inputSchema.properties`, message: "inputSchema.properties must be an object." });
      }
      if (Array.isArray(tool.inputSchema.required)) {
        for (const reqKey of tool.inputSchema.required) {
          if (!props || !(reqKey in props)) {
            errors.push({
              path: `${tPath}.inputSchema.required`,
              message: `Required field '${reqKey}' is not defined in inputSchema.properties.`
            });
          }
        }
      }
    }
  });

  return {
    kind: "mcp",
    valid: errors.length === 0,
    errors,
    warnings,
    stats: { tools: manifest.tools.length }
  };
}

export function lintContract(spec, kind = "auto") {
  if (kind === "openapi") return validateOpenAPI(spec);
  if (kind === "mcp") return validateMCPManifest(spec);

  if (spec && typeof spec === "object" && !Array.isArray(spec)) {
    if ("openapi" in spec || "paths" in spec) return validateOpenAPI(spec);
    if ("tools" in spec) return validateMCPManifest(spec);
  }

  return {
    kind: "unknown",
    valid: false,
    errors: [{ path: "$", message: "Could not auto-detect OpenAPI 3.x or MCP manifest." }],
    warnings: [],
    stats: {}
  };
}


const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data, null, 2), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      ...CORS_HEADERS,
    },
  });
}

export default {
  async fetch(request) {
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    const url = new URL(request.url);

    if (request.method === "GET" && url.pathname === "/health") {
      return json({
        status: "ok",
        service: "openapi-mcp-validator",
        version: "0.1.0",
      });
    }

    if (request.method === "GET" && url.pathname === "/") {
      return json({
        name: "openapi-mcp-validator",
        version: "0.1.0",
        description: "Zero-dependency OpenAPI 3.x & MCP Contract Validator API",
        endpoints: {
          "GET /health": "Liveness check",
          "POST /validate": "Body: { spec: object, kind?: 'auto'|'openapi'|'mcp' }",
        },
      });
    }

    if (request.method === "POST" && url.pathname === "/validate") {
      const raw = await request.text();
      if (new TextEncoder().encode(raw).length > 102400) {
        return json({ ok: false, error: "Payload exceeds 100KB limit." }, 413);
      }

      let body;
      try {
        body = JSON.parse(raw);
      } catch {
        return json({ ok: false, error: "Invalid JSON request body." }, 400);
      }

      if (!body || typeof body !== "object" || Array.isArray(body) || !("spec" in body)) {
        return json({ ok: false, error: "Request body must be a JSON object with 'spec'." }, 400);
      }

      try {
        const kind = typeof body.kind === "string" ? body.kind : "auto";
        const result = lintContract(body.spec, kind);
        return json({ ok: true, ...result }, 200);
      } catch {
        return json({ ok: false, error: "Validation failed on malformed spec." }, 400);
      }
    }

    return json({ ok: false, error: "Not found" }, 404);
  },
};
