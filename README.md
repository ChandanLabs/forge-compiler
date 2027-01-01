# Forge Compiler

> **Your business logic, compiled into a production-ready software company.**

**Forge Compiler** is an open-source, deterministic software factory. Provide a simple business specification (`forge.config.json` / domain schema), and Forge orchestrates domain modeling, 60 FPS Motion DSL UI generation, backend service scaffolding, SAST security auditing, automated QA mutation testing, and meta-validation into a complete, tested application.

## Architecture

Forge Compiler is organized as a modular monorepo:

- `packages/forge-schemas` — Universal AST node definitions, `EntityDefinition` schemas, and invariant validators.
- `packages/forge-core` — The core compiler loop combining:
  - **Domain Orchestrator** (`EntityDefinition` & state transition engine)
  - **Motion DSL Engine** (60 FPS frame-budgeted, GPU-composited animation tokens)
  - **SAST & QA Layer** (static AST vulnerability scanner for SQLi/XSS/layout-thrashing + auto-fix mutator)
  - **Meta-Validator** (end-to-end invariant gatekeeper before emission)
- `packages/forge-cli` — Global CLI (`forge init`, `forge compile`, `forge audit`).

## Quick Start

```bash
# Install globally (or run via npx)
npm install -g forge-cli

# Initialize a new Forge project
mkdir my-app && cd my-app
forge init

# Compile business logic into a full-stack app
forge compile
```

## Development

```bash
npm install
npm run build
npm test
```

## License

MIT
