# Interactive Tutorial & Guided Sandbox: OpenAPI & MCP Contract Validator

Welcome to the **OpenAPI & MCP Contract Validator** quickstart guide and interactive sandbox.

Real developers and AI engineers encounter catastrophic runtime failures due to subtle schema drifts:
1. **The 24k Token Schema Explosion (Reddit r/mcp `1yf2k7z`)**: Overly verbose or nested schemas that consume agent context windows before generation even begins.
2. **The Leftover `$ref` Bug (Reddit r/mcp `1y9xsa8`)**: Unresolved `$ref` pointers in MCP `inputSchema` that silently crash Anthropic, OpenAI, or local agent harnesses.
3. **Ghost Required Properties**: Marking fields as `required` in `inputSchema` without declaring them in `properties`.
4. **Duplicate `operationId`**: Causing SDK clients to overwrite endpoints silently.

---

## 🚀 30-Second Quickstart (Zero Dependencies)

### 1. Install & Import
```javascript
import { validateOpenAPI, validateMCPManifest, lintContract } from './src/validator.mjs';
```

### 2. Validate an MCP Tool Manifest
```javascript
const myMcpManifest = {
  name: "weather-service",
  version: "1.0.0",
  tools: [
    {
      name: "get_temperature",
      description: "Returns temperature for a city",
      inputSchema: {
        type: "object",
        properties: {
          city: { type: "string" }
        },
        required: ["city"]
      }
    }
  ]
};

const report = lintContract(myMcpManifest);
console.log(report.valid ? "✅ Schema Valid!" : "❌ Errors:", report);
```

---

## 🧪 Interactive Scenario Playground

You can run these pre-configured real-world scenarios locally using Node.js:
`node examples/interactive_demo.mjs`

### Scenario 1: Unresolved `$ref` & Missing Property (Catches Broken Agent Tool Calls)
```json
{
  "name": "broken-agent-tool",
  "tools": [{
    "name": "execute_query",
    "description": "Runs SQL query",
    "inputSchema": {
      "type": "object",
      "properties": {
        "sql": { "type": "string" }
      },
      "required": ["sql", "session_token"]
    }
  }]
}
```
**Validator Output**:
`❌ Error at $.tools[0].inputSchema.required: Required field 'session_token' is not defined in inputSchema.properties.`

### Scenario 2: OpenAPI Duplicate Operation ID & Invalid Paths
```json
{
  "openapi": "3.1.0",
  "info": { "title": "Payment API", "version": "1.0.0" },
  "paths": {
    "charge": { "post": { "operationId": "pay", "responses": { "200": {} } } },
    "/refund": { "post": { "operationId": "pay", "responses": { "200": {} } } }
  }
}
```
**Validator Output**:
`❌ Error at $.paths['charge']: Path key must start with '/'.`
`❌ Error at $.paths['/refund'].post.operationId: Duplicate operationId 'pay'.`

---

## 🌐 Web Sandbox & Live Playground
Visit our interactive browser demo:
👉 **[OpenAPI & MCP Live Validator Playground](https://themoonlightlabs.github.io/openapi-mcp-validator/)**
Paste your raw JSON, pick a sample scenario, and inspect validation errors in real time!
