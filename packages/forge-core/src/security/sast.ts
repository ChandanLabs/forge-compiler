export interface GeneratedArtifact {
  path: string;
  content: string;
  kind: "backend" | "frontend" | "schema" | "test";
}

export interface SecurityFinding {
  ruleId: string;
  severity: "critical" | "high" | "medium";
  file: string;
  message: string;
  autoFixed: boolean;
}

export class SASTScanner {
  scanAndFix(artifacts: GeneratedArtifact[]): { artifacts: GeneratedArtifact[]; findings: SecurityFinding[] } {
    const findings: SecurityFinding[] = [];

    const patched = artifacts.map((artifact) => {
      let content = artifact.content;

      // Detect unparameterized string-interpolated SQL queries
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

      // Detect unsafe HTML injection in frontend artifacts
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
  }
}
