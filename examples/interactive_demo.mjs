import { lintContract } from '../src/validator.mjs';

console.log('=== OpenAPI & MCP Contract Validator: Interactive Demo Runner ===\n');

const testScenarios = [
  {
    name: 'Scenario A: Clean MCP Weather Tool Manifest',
    payload: {
      name: 'weather-server',
      version: '1.0.0',
      tools: [
        {
          name: 'get_current_weather',
          description: 'Fetch current temperature and conditions for a geographic coordinate.',
          inputSchema: {
            type: 'object',
            properties: {
              latitude: { type: 'number' },
              longitude: { type: 'number' }
            },
            required: ['latitude', 'longitude']
          }
        }
      ]
    }
  },
  {
    name: 'Scenario B: Buggy MCP Manifest (Reddit r/mcp 1y9xsa8 - Missing Required Property in properties)',
    payload: {
      name: 'db-query-agent',
      version: '0.1.0',
      tools: [
        {
          name: 'run_sql',
          description: 'Executes SQL against production read replica',
          inputSchema: {
            type: 'object',
            properties: {
              query: { type: 'string' }
            },
            required: ['query', 'auth_token'] // 'auth_token' is missing from properties!
          }
        }
      ]
    }
  },
  {
    name: 'Scenario C: Buggy OpenAPI 3.1 Spec (Duplicate operationId & unslashed path)',
    payload: {
      openapi: '3.1.0',
      info: { title: 'Order Service', version: '2.0.0' },
      paths: {
        'orders': { // missing leading slash
          get: { operationId: 'listOrders', responses: { '200': { description: 'OK' } } }
        },
        '/orders/archive': {
          get: { operationId: 'listOrders', responses: { '200': { description: 'OK' } } } // duplicate operationId!
        }
      }
    }
  }
];

let scenarioIndex = 1;
for (const scenario of testScenarios) {
  console.log(`[${scenarioIndex}] Running ${scenario.name}...`);
  const result = lintContract(scenario.payload);
  if (result.valid) {
    console.log(`    ✅ Result: VALID (${result.kind.toUpperCase()})`);
    console.log(`    📊 Stats: ${JSON.stringify(result.stats)}`);
  } else {
    console.log(`    ❌ Result: INVALID (${result.kind.toUpperCase()})`);
    console.log(`    🚨 Errors (${result.errors.length}):`);
    result.errors.forEach(err => console.log(`       - ${err.path}: ${err.message}`));
  }
  if (result.warnings && result.warnings.length > 0) {
    console.log(`    ⚠️  Warnings (${result.warnings.length}):`);
    result.warnings.forEach(warn => console.log(`       - ${warn.path}: ${warn.message}`));
  }
  console.log('------------------------------------------------------------');
  scenarioIndex++;
}

console.log('All scenarios executed cleanly! Try with your own schema:');
console.log('node -e \'import("./src/validator.mjs").then(m => console.log(m.lintContract(JSON.parse(process.argv[1]))))\' \'{"tools":[]}\'');
