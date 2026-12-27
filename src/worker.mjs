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
      const MAX_BYTES = 102400;
      const contentLength = request.headers.get("content-length");
      if (contentLength && Number(contentLength) > MAX_BYTES) {
        return json({ ok: false, error: "Payload exceeds 100KB limit." }, 413);
      }

      let raw = "";
      if (request.body) {
        const reader = request.body.getReader();
        const decoder = new TextDecoder();
        let totalBytes = 0;
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          totalBytes += value.byteLength;
          if (totalBytes > MAX_BYTES) {
            await reader.cancel();
            return json({ ok: false, error: "Payload exceeds 100KB limit." }, 413);
          }
          raw += decoder.decode(value, { stream: true });
        }
        raw += decoder.decode();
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
