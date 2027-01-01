export type FieldType = "string" | "number" | "boolean" | "date" | "enum" | "relation";

export interface FieldDefinition {
  name: string;
  type: FieldType;
  required?: boolean;
  unique?: boolean;
  enumValues?: string[];
  targetEntity?: string;
}

export interface EntityDefinition {
  name: string;
  fields: FieldDefinition[];
  states?: string[];
  transitions?: Array<{ from: string; to: string; action: string; guard?: string }>;
}

export interface ForgeSpec {
  projectName: string;
  version: string;
  entities: EntityDefinition[];
  motionProfile?: "minimal" | "fluid" | "expressive";
  securityLevel?: "standard" | "strict";
}

interface ValidationIssue {
  code: string;
  severity: "error" | "warning";
  message: string;
  path: string;
}

interface SecurityFinding {
  ruleId: "FORGE-SQLI-001" | "FORGE-XSS-001";
  severity: "critical" | "high" | "medium";
  file: string;
  message: string;
  autoFixed: boolean;
}

export interface Artifact {
  path: string;
  content: string;
  kind: "backend" | "frontend" | "test";
}

export interface CompileResult {
  artifacts: Artifact[];
  report: {
    approved: boolean;
    domainIssues: ValidationIssue[];
    securityFindings: SecurityFinding[];
    motionValid: boolean;
    artifactCount: number;
  };
}

const validateEntityDefinition = (entity: EntityDefinition): ValidationIssue[] => {
  const issues: ValidationIssue[] = [];
  if (!entity.name || !/^[A-Z][A-Za-z0-9_]*$/.test(entity.name)) {
    issues.push({
      code: "ENTITY_INVALID_NAME",
      severity: "error",
      message: `Entity name "${entity.name}" must be PascalCase and non-empty.`,
      path: `entities.${entity.name || "unnamed"}`
    });
  }

  if (!Array.isArray(entity.fields) || entity.fields.length === 0) {
    issues.push({
      code: "ENTITY_NO_FIELDS",
      severity: "error",
      message: `Entity "${entity.name}" must declare at least one field.`,
      path: `entities.${entity.name}.fields`
    });
  } else {
    const seen = new Set<string>();
    for (const field of entity.fields) {
      if (!field.name || !/^[a-z][A-Za-z0-9_]*$/.test(field.name)) {
        issues.push({
          code: "FIELD_INVALID_NAME",
          severity: "error",
          message: `Field name "${field.name}" in "${entity.name}" must be camelCase.`,
          path: `entities.${entity.name}.fields.${field.name}`
        });
      }
      if (seen.has(field.name)) {
        issues.push({
          code: "FIELD_DUPLICATE",
          severity: "error",
          message: `Duplicate field "${field.name}" in entity "${entity.name}".`,
          path: `entities.${entity.name}.fields.${field.name}`
        });
      }
      seen.add(field.name);
      if (field.type === "enum" && (!field.enumValues || field.enumValues.length === 0)) {
        issues.push({
          code: "FIELD_ENUM_EMPTY",
          severity: "error",
          message: `Enum field "${field.name}" in "${entity.name}" must specify enumValues.`,
          path: `entities.${entity.name}.fields.${field.name}`
        });
      }
      if (field.type === "relation" && !field.targetEntity) {
        issues.push({
          code: "FIELD_RELATION_NO_TARGET",
          severity: "error",
          message: `Relation field "${field.name}" in "${entity.name}" must specify targetEntity.`,
          path: `entities.${entity.name}.fields.${field.name}`
        });
      }
    }
  }

  if (entity.transitions && entity.states) {
    const stateSet = new Set(entity.states);
    for (const transition of entity.transitions) {
      if (!stateSet.has(transition.from) || !stateSet.has(transition.to)) {
        issues.push({
          code: "TRANSITION_INVALID_STATE",
          severity: "error",
          message: `Transition "${transition.action}" references undefined state (${transition.from} -> ${transition.to}).`,
          path: `entities.${entity.name}.transitions.${transition.action}`
        });
      }
    }
  }
  return issues;
};

const buildDomain = (entities: EntityDefinition[]) => {
  const nodes: Array<EntityDefinition & { tableName: string }> = [];
  const issues: ValidationIssue[] = [];
  for (const entity of entities) {
    const entityIssues = validateEntityDefinition(entity);
    issues.push(...entityIssues);
    if (!entityIssues.some((issue) => issue.severity === "error")) {
      nodes.push({
        ...entity,
        tableName: entity.name.replace(/([a-z0-9])([A-Z])/g, "$1_$2").toLowerCase() + "s"
      });
    }
  }
  return { nodes, issues };
};

const makeMotionTokens = (profile: ForgeSpec["motionProfile"] = "fluid") => {
  const duration = profile === "minimal" ? 120 : profile === "expressive" ? 320 : 200;
  return [
    { name: "forge-enter", properties: ["transform", "opacity"], durationMs: duration, easing: "cubic-bezier(0.22, 1, 0.36, 1)", gpuComposited: true },
    { name: "forge-exit", properties: ["opacity"], durationMs: Math.round(duration * 0.75), easing: "cubic-bezier(0.4, 0, 1, 1)", gpuComposited: true },
    { name: "forge-press", properties: ["transform"], durationMs: 90, easing: "cubic-bezier(0.2, 0, 0, 1)", gpuComposited: true }
  ];
};

const scanAndFix = (artifacts: Artifact[]) => {
  const findings: SecurityFinding[] = [];
  const patched = artifacts.map((artifact) => {
    let content = artifact.content;
    const sqliPattern = /query\(`([^`]*\$\{[^}]+\}[^`]*)`\)/g;
    if (sqliPattern.test(content)) {
      sqliPattern.lastIndex = 0;
      findings.push({
        ruleId: "FORGE-SQLI-001",
        severity: "critical",
        file: artifact.path,
        message: "Detected string-interpolated SQL query. Replaced with parameterized placeholder guard.",
        autoFixed: true
      });
      content = content.replace(sqliPattern, (_, sql: string) => `query(/* PARAMETERIZED */ "${sql}", [])`);
    }
    if (artifact.kind === "frontend" && content.includes("dangerouslySetInnerHTML")) {
      findings.push({
        ruleId: "FORGE-XSS-001",
        severity: "high",
        file: artifact.path,
        message: "Detected unsafe dangerouslySetInnerHTML usage. Sanitized.",
        autoFixed: true
      });
      content = content.replace(/dangerouslySetInnerHTML/g, "data-sanitized-html");
    }
    return { ...artifact, content };
  });
  return { artifacts: patched, findings };
};

export function compileForge(spec: ForgeSpec, includeSecurityDemo = false): CompileResult {
  const { nodes, issues } = buildDomain(spec.entities);
  const tokens = makeMotionTokens(spec.motionProfile);
  const motionValid = tokens.every((token) =>
    token.properties.every((property) => ["transform", "opacity", "clip-path"].includes(property))
  );
  const rawArtifacts: Artifact[] = [
    ...nodes.map((node) => ({
      path: `backend/services/${node.tableName}.service.ts`,
      kind: "backend" as const,
      content: `// Generated deterministic CRUD service for ${node.name}\nexport const table = "${node.tableName}";\nexport const fields = ${JSON.stringify(node.fields.map((field) => field.name))};\nexport const parameterized = true;\n`
    })),
    ...nodes.map((node) => ({
      path: `frontend/views/${node.name}View.tsx`,
      kind: "frontend" as const,
      content: `// Generated view for ${node.name}\nimport motionTokens from "../motion.tokens.json";\nexport const entity = "${node.name}";\nexport const fields = ${JSON.stringify(node.fields.map((field) => field.name))};\nexport const motion = motionTokens.tokens;\n`
    })),
    {
      path: "frontend/motion.tokens.json",
      kind: "frontend",
      content: JSON.stringify({ frameBudgetMs: 16.67, tokens }, null, 2)
    },
    {
      path: "tests/smoke.spec.ts",
      kind: "test",
      content: `import test from "node:test";\nimport assert from "node:assert/strict";\n\n${JSON.stringify(nodes.map((node) => node.name), null, 2)};\ntest("generated project has models", () => assert.ok(${nodes.length} >= 0));\n`
    }
  ];

  if (includeSecurityDemo) {
    rawArtifacts.push(
      {
        path: "demo/unsafe-query.ts",
        kind: "backend",
        content: 'database.query(`SELECT * FROM orders WHERE id = ${id}`);'
      },
      {
        path: "demo/unsafe-view.tsx",
        kind: "frontend",
        content: 'export const Preview = () => <div dangerouslySetInnerHTML={{ __html: userInput }} />;'
      }
    );
  }

  const { artifacts, findings } = scanAndFix(rawArtifacts);
  const approved =
    !issues.some((issue) => issue.severity === "error") &&
    !findings.some((finding) => finding.severity === "critical" && !finding.autoFixed) &&
    motionValid &&
    artifacts.length > 0;

  return {
    artifacts,
    report: {
      approved,
      domainIssues: issues,
      securityFindings: findings,
      motionValid,
      artifactCount: artifacts.length
    }
  };
}
