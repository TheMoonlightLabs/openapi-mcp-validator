import test from "node:test";
import assert from "node:assert/strict";
import { validateOpenAPI, validateMCPManifest, lintContract } from "../src/validator.mjs";
import worker from "../src/worker.mjs";

test("validateOpenAPI accepts valid OpenAPI 3.1 spec", () => {
  const res = validateOpenAPI({
    openapi: "3.1.0",
    info: { title: "Demo API", version: "1.0.0" },
    paths: {
      "/health": {
        get: {
          operationId: "getHealth",
          responses: { "200": { description: "OK" } }
        }
      }
    }
  });
  assert.equal(res.valid, true);
  assert.equal(res.errors.length, 0);
  assert.equal(res.stats.paths, 1);
  assert.equal(res.stats.operations, 1);
});

test("validateOpenAPI catches duplicate operationId and missing responses", () => {
  const res = validateOpenAPI({
    openapi: "3.0.3",
    info: { title: "Bad API", version: "0.1.0" },
    paths: {
      "/a": { get: { operationId: "dup", responses: { "200": { description: "ok" } } } },
      "/b": { post: { operationId: "dup", responses: {} } }
    }
  });
  assert.equal(res.valid, false);
  assert.ok(res.errors.some(e => e.message.includes("Duplicate operationId")));
  assert.ok(res.errors.some(e => e.message.includes("at least one response")));
});

test("validateMCPManifest accepts valid MCP manifest", () => {
  const res = validateMCPManifest({
    name: "weather-mcp",
    version: "0.1.0",
    tools: [
      {
        name: "get_forecast",
        description: "Get weather forecast for a city",
        inputSchema: {
          type: "object",
          properties: { city: { type: "string" } },
          required: ["city"]
        }
      }
    ]
  });
  assert.equal(res.valid, true);
  assert.equal(res.stats.tools, 1);
});

test("validateMCPManifest catches missing required property in inputSchema", () => {
  const res = validateMCPManifest({
    name: "broken-mcp",
    tools: [
      {
        name: "bad_tool",
        description: "Broken tool",
        inputSchema: {
          type: "object",
          properties: {},
          required: ["missing_field"]
        }
      }
    ]
  });
  assert.equal(res.valid, false);
  assert.ok(res.errors.some(e => e.message.includes("missing_field")));
});

test("worker POST /validate handles MCP manifest", async () => {
  const req = new Request("https://example.com/validate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      spec: {
        name: "test-mcp",
        version: "1.0.0",
        tools: []
      }
    })
  });
  const res = await worker.fetch(req);
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.ok, true);
  assert.equal(data.kind, "mcp");
  assert.equal(data.valid, true);
});

test("worker POST /validate rejects >100KB payloads with 413 and malformed JSON with 400", async () => {
  const big = "x".repeat(102405);
  const resBig = await worker.fetch(new Request("https://example.com/validate", {
    method: "POST",
    body: big
  }));
  assert.equal(resBig.status, 413);

  const resBad = await worker.fetch(new Request("https://example.com/validate", {
    method: "POST",
    body: "{not-json"
  }));
  assert.equal(resBad.status, 400);
});

test("security regressions: prototype-chain, array type-confusion, and OpenAPI version/operationId", () => {
  const protoRes = validateMCPManifest({
    name: "proto-mcp",
    tools: [{
      name: "t1",
      description: "desc here",
      inputSchema: { type: "object", properties: {}, required: ["toString", "constructor", "__proto__"] }
    }]
  });
  assert.equal(protoRes.valid, false);
  assert.equal(protoRes.errors.length, 3);

  const arrRes = validateMCPManifest({
    name: "arr-mcp",
    tools: [{
      name: "t2",
      description: "desc here",
      inputSchema: { type: "object", properties: [], required: ["length"] }
    }]
  });
  assert.equal(arrRes.valid, false);

  const oaRes = validateOpenAPI({
    openapi: "3.1.0-evil",
    info: { title: "A", version: "1.0" },
    paths: { "/x": { get: { operationId: 123, responses: ["x"] } } }
  });
  assert.equal(oaRes.valid, false);
  assert.ok(oaRes.errors.some(e => e.path === "$.openapi"));
  assert.ok(oaRes.errors.some(e => e.path.endsWith(".operationId")));
  assert.ok(oaRes.errors.some(e => e.path.endsWith(".responses")));
});
