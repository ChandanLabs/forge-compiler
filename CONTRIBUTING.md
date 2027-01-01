# Contributing

Thanks for helping improve Forge Compiler. Contributions should preserve deterministic output, strict TypeScript checks, and the approval gate that prevents invalid specs from being written.

## Local setup

1. Install Node.js 20 or 22 and npm.
2. Clone the repository and run `npm ci`.
3. Build workspaces in dependency order:

   ```sh
   npm run build -w @forge-compiler/schemas
   npm run build -w @forge-compiler/core
   npm run build -w @forge-compiler/cli
   ```

   Or run `npm run build` at the repository root.

4. Run `npm test` before submitting changes.

## Pull request checklist

- [ ] Keep changes focused and follow existing TypeScript patterns.
- [ ] Add or update tests for behavior changes.
- [ ] Ensure `npm run build` and `npm test` pass.
- [ ] Update user-facing documentation when CLI behavior or generated output changes.
- [ ] Do not commit generated `dist/` or `output/` files, secrets, or local configuration.
- [ ] Describe the change, validation performed, and any compatibility impact in the PR.
