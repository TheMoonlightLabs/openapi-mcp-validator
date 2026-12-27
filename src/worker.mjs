import { lintContract } from "./validator.mjs";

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
      let body;
      try {
        body = await request.json();
      } catch {
        return json({ ok: false, error: "Invalid JSON request body." }, 400);
      }

      if (!body || typeof body !== "object" || !("spec" in body)) {
        return json({ ok: false, error: "Request body must include 'spec'." }, 400);
      }

      const kind = typeof body.kind === "string" ? body.kind : "auto";
      const result = lintContract(body.spec, kind);
      return json({ ok: true, ...result }, 200);
    }

    return json({ ok: false, error: "Not found" }, 404);
  },
};
