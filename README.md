# openapi-mcp-validator

Zero-dependency OpenAPI 3.x & Model Context Protocol (MCP) contract validator library and Cloudflare Worker API.

## Install & Test
```bash
npm test
```

## API Endpoints
- `GET /health` — Liveness check
- `POST /validate` — Body: `{ "spec": <object>, "kind": "auto" | "openapi" | "mcp" }`
