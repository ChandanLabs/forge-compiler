import { GeneratedArtifact, SecurityFinding } from "../security/sast";
import { ValidationIssue } from "@forge-compiler/schemas";

export interface MetaValidationReport {
  approved: boolean;
  domainIssues: ValidationIssue[];
  securityFindings: SecurityFinding[];
  motionValid: boolean;
  artifactCount: number;
}

export class MetaValidator {
  verify(
    domainIssues: ValidationIssue[],
    securityFindings: SecurityFinding[],
    motionValid: boolean,
    artifacts: GeneratedArtifact[]
  ): MetaValidationReport {
    const hasBlockingDomainErrors = domainIssues.some((i) => i.severity === "error");
    const hasUnfixedCritical = securityFindings.some(
      (f) => f.severity === "critical" && !f.autoFixed
    );

    return {
      approved: !hasBlockingDomainErrors && !hasUnfixedCritical && motionValid && artifacts.length > 0,
      domainIssues,
      securityFindings,
      motionValid,
      artifactCount: artifacts.length
    };
  }
}
