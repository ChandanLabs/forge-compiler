import { EntityDefinition, validateEntityDefinition, ValidationIssue } from "@forge-compiler/schemas";

export interface DomainASTNode {
  kind: "DomainModel";
  name: string;
  tableName: string;
  fields: EntityDefinition["fields"];
  states: NonNullable<EntityDefinition["states"]>;
  hasStateMachine: boolean;
  transitions: NonNullable<EntityDefinition["transitions"]>;
}

export class DomainOrchestrator {
  orchestrate(entities: EntityDefinition[]): { nodes: DomainASTNode[]; issues: ValidationIssue[] } {
    const nodes: DomainASTNode[] = [];
    const issues: ValidationIssue[] = [];

    for (const entity of entities) {
      const validation = validateEntityDefinition(entity);
      issues.push(...validation.issues);

      if (validation.valid) {
        nodes.push({
          kind: "DomainModel",
          name: entity.name,
          tableName: entity.name.replace(/([a-z0-9])([A-Z])/g, "$1_$2").toLowerCase() + "s",
          fields: entity.fields,
          states: entity.states ?? [],
          hasStateMachine: Boolean(entity.states && entity.states.length > 0),
          transitions: entity.transitions ?? []
        });
      }
    }

    return { nodes, issues };
  }
}
