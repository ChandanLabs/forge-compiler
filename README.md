# Forge Compiler

[![Node.js 20 and 22](https://img.shields.io/badge/Node.js-20%20%7C%2022-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

Forge Compiler is an open-source TypeScript monorepo for validating domain specifications and compiling them into backend CRUD services, React views, motion tokens, and smoke-test artifacts.

## Architecture

```mermaid
flowchart LR
    Config[forge.config.json] --> CLI[Forge CLI]
    CLI --> Schemas[Schema validation]
    Schemas --> Domain[Domain orchestrator]
    Domain --> Emitters[Artifact emitters]
    Emitters --> Backend[TypeScript service and Express router]
    Emitters --> Frontend[React TSX and motion tokens]
    Emitters --> Smoke[Node test-runner smoke tests]
    Backend --> SAST[SAST auto-fix]
    Frontend --> SAST
    Smoke --> SAST
    SAST --> Gate[Meta-validation gate]
    Gate -->|approved| Output[output/]
    Gate -->|forge audit| Report[Audit report only]
```

The workspaces are:

- `@forge-compiler/schemas` — entity types and schema validation.
- `@forge-compiler/core` — domain orchestration, motion tokens, emitters, SAST, and approval checks.
- `@forge-compiler/cli` — `forge init`, `forge audit`, and `forge compile`.

## Quick start

Requirements: Node.js 20 or 22 and npm.

```sh
git clone <repository-url>
cd forge-compiler
npm ci
npm run build
node packages/forge-cli/dist/index.js init
node packages/forge-cli/dist/index.js audit
node packages/forge-cli/dist/index.js compile
```

The CLI reads `forge.config.json` from the current directory. Run the CLI from your project directory when using a config outside this repository.

`forge audit` validates the config and runs Motion/SAST checks without writing generated files. `forge compile` writes approved artifacts to `output/`; rejected specs do not create partial output.

## Example `forge.config.json`

```json
{
  "projectName": "shop",
  "version": "1.0.0",
  "motionProfile": "fluid",
  "securityLevel": "strict",
  "entities": [
    {
      "name": "Order",
      "timestamps": true,
      "states": ["pending", "paid", "shipped"],
      "transitions": [
        { "from": "pending", "to": "paid", "action": "confirmPayment" },
        { "from": "paid", "to": "shipped", "action": "dispatch" }
      ],
      "fields": [
        { "name": "orderNumber", "type": "string", "required": true, "unique": true },
        { "name": "totalAmount", "type": "number", "required": true },
        { "name": "status", "type": "enum", "enumValues": ["pending", "paid", "shipped"] }
      ]
    }
  ]
}
```

## Development

```sh
npm ci
npm run build
npm test
```

The build order is schemas → core → CLI. Workspace tests use Node's built-in test runner.

## Roadmap

- Expand schema constraints and validation diagnostics.
- Add database-adapter and migration generation contracts.
- Add generated-artifact integration tests across supported Node versions.
- Improve framework and component-library options for generated frontends.

See [CONTRIBUTING.md](CONTRIBUTING.md) to get started and [SECURITY.md](SECURITY.md) to report a vulnerability.
