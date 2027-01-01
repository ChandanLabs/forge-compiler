const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const ts = require("typescript");
const {
  DomainOrchestrator,
  ForgeCompiler,
  MetaValidator,
  MotionDSLEngine,
  SASTScanner
} = require("../dist");

const order = {
  name: "Order",
  fields: [
    { name: "orderNumber", type: "string", required: true, unique: true },
    { name: "status", type: "enum", enumValues: ["pending", "paid"] }
  ],
  states: ["pending", "paid"],
  transitions: [{ from: "pending", to: "paid", action: "confirmPayment" }]
};

test("DomainOrchestrator creates valid AST nodes and reports blocking domain errors", () => {
  const orchestrator = new DomainOrchestrator();
  const valid = orchestrator.orchestrate([order]);
  const invalid = orchestrator.orchestrate([{ name: "badEntity", fields: [] }]);

  assert.equal(valid.nodes.length, 1);
  assert.equal(valid.nodes[0].tableName, "orders");
  assert.deepEqual(valid.issues, []);
  assert.equal(invalid.nodes.length, 0);
  assert.deepEqual(invalid.issues.map((issue) => issue.code), [
    "ENTITY_INVALID_NAME",
    "ENTITY_NO_FIELDS"
  ]);
});

test("MotionDSLEngine emits composited tokens within its frame budget", () => {
  const motion = new MotionDSLEngine();
  const tokens = motion.generateTokens("fluid");

  assert.equal(tokens.length, 3);
  assert.equal(motion.validateNoLayoutThrash(tokens).valid, true);
  assert.equal(motion.validateNoLayoutThrash(tokens).frameBudgetMs, 16.67);
});

test("SASTScanner replaces interpolated SQL with its captured query and no literal placeholder", () => {
  const scanner = new SASTScanner();
  const result = scanner.scanAndFix([{
    path: "service.ts",
    kind: "backend",
    content: "database.query(`SELECT * FROM users WHERE id = ${id}`)"
  }]);

  assert.equal(result.findings.length, 1);
  assert.equal(result.findings[0].ruleId, "FORGE-SQLI-001");
  assert.equal(result.findings[0].autoFixed, true);
  assert.equal(
    result.artifacts[0].content,
    'database.query(/* PARAMETERIZED */ "SELECT * FROM users WHERE id = ${id}", [])'
  );
  assert.doesNotMatch(result.artifacts[0].content, /"\$1"/);
});

test("MetaValidator blocks domain errors and unfixed critical findings", () => {
  const validator = new MetaValidator();
  const artifact = { path: "test", content: "test", kind: "test" };

  assert.equal(validator.verify(
    [{ code: "INVALID", severity: "error", message: "Invalid", path: "entity" }],
    [],
    true,
    [artifact]
  ).approved, false);
  assert.equal(validator.verify(
    [],
    [{ ruleId: "CRITICAL", severity: "critical", file: "service.ts", message: "Unsafe", autoFixed: false }],
    true,
    [artifact]
  ).approved, false);
});

test("ForgeCompiler emits typed frontend, guarded CRUD, and executable smoke assertions", () => {
  const customer = {
    name: "Customer",
    fields: [{ name: "email", type: "string", required: true }]
  };
  const { artifacts, report } = new ForgeCompiler().compile({
    projectName: "shop",
    version: "1.0.0",
    entities: [order, customer],
    motionProfile: "fluid"
  });
  const service = artifacts.find((artifact) => artifact.path.endsWith("orders.service.ts"));
  const view = artifacts.find((artifact) => artifact.path.endsWith("OrderView.tsx"));
  const smoke = artifacts.find((artifact) => artifact.path === "tests/smoke.spec.ts");

  assert.equal(report.approved, true);
  assert.equal(report.artifactCount, 6);
  assert.match(service.content, /createOrderRouter/);
  assert.match(service.content, /orderNumber is required/);
  assert.match(service.content, /must be unique/);
  assert.match(service.content, /transitionConfirmPayment/);
  assert.match(service.content, /\$1/);
  assert.match(view.content, /motion\.tokens\.json/);
  assert.match(view.content, /<select/);
  assert.doesNotMatch(view.content, /dangerouslySetInnerHTML/);
  assert.match(smoke.content, /node:test/);
  assert.match(smoke.content, /node:assert\/strict/);
  assert.match(smoke.content, /transitions reference declared states/);
  assert.match(smoke.content, /service exposes the CRUD contract/);
  for (const artifact of [service, view, smoke]) {
    const compiled = ts.transpileModule(artifact.content, {
      compilerOptions: {
        jsx: ts.JsxEmit.ReactJSX,
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        esModuleInterop: true
      },
      reportDiagnostics: true
    });
    const errors = (compiled.diagnostics || [])
      .filter((diagnostic) => diagnostic.category === ts.DiagnosticCategory.Error);
    assert.deepEqual(errors, [], `Generated syntax should transpile: ${artifact.path}`);
  }
});

test("generated smoke assertions execute with Node's test runner", () => {
  const { artifacts } = new ForgeCompiler().compile({
    projectName: "shop",
    version: "1.0.0",
    entities: [order]
  });
  const smoke = artifacts.find((artifact) => artifact.path === "tests/smoke.spec.ts");
  const result = ts.transpileModule(smoke.content, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true
    },
    reportDiagnostics: true
  });
  const errors = (result.diagnostics || []).filter((diagnostic) => diagnostic.category === ts.DiagnosticCategory.Error);

  assert.deepEqual(errors, []);
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "forge-smoke-"));
  const smokePath = path.join(tempDir, "smoke.spec.cjs");
  try {
    fs.writeFileSync(smokePath, result.outputText);
    execFileSync(process.execPath, ["--test", smokePath], { stdio: "pipe" });
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});
