export type FieldType = "string" | "number" | "boolean" | "date" | "enum" | "relation";

export interface FieldDefinition {
  name: string;
  type: FieldType;
  required?: boolean;
  unique?: boolean;
  defaultValue?: unknown;
  enumValues?: string[];
  targetEntity?: string;
}

export interface StateTransition {
  from: string;
  to: string;
  action: string;
  guard?: string;
}

export interface EntityDefinition {
  name: string;
  fields: FieldDefinition[];
  states?: string[];
  transitions?: StateTransition[];
  timestamps?: boolean;
}

export interface ForgeProjectSpec {
  projectName: string;
  version: string;
  entities: EntityDefinition[];
  motionProfile?: "minimal" | "fluid" | "expressive";
  securityLevel?: "standard" | "strict";
}

export interface ValidationIssue {
  code: string;
  severity: "error" | "warning";
  message: string;
  path: string;
}

export interface ValidationResult {
  valid: boolean;
  issues: ValidationIssue[];
}

export function validateEntityDefinition(entity: EntityDefinition): ValidationResult {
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
    for (const t of entity.transitions) {
      if (!stateSet.has(t.from) || !stateSet.has(t.to)) {
        issues.push({
          code: "TRANSITION_INVALID_STATE",
          severity: "error",
          message: `Transition "${t.action}" references undefined state (${t.from} -> ${t.to}).`,
          path: `entities.${entity.name}.transitions.${t.action}`
        });
      }
    }
  }

  return {
    valid: !issues.some((i) => i.severity === "error"),
    issues
  };
}
