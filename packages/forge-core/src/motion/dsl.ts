export type MotionProfile = "minimal" | "fluid" | "expressive";

export interface MotionToken {
  name: string;
  properties: Array<"transform" | "opacity" | "clip-path">;
  durationMs: number;
  easing: string;
  gpuComposited: true;
}

const FRAME_BUDGET_MS = 16.67; // 60 FPS target

export class MotionDSLEngine {
  generateTokens(profile: MotionProfile = "fluid"): MotionToken[] {
    const baseDuration = profile === "minimal" ? 120 : profile === "expressive" ? 320 : 200;

    return [
      {
        name: "forge-enter",
        properties: ["transform", "opacity"],
        durationMs: baseDuration,
        easing: "cubic-bezier(0.22, 1, 0.36, 1)",
        gpuComposited: true
      },
      {
        name: "forge-exit",
        properties: ["opacity"],
        durationMs: Math.round(baseDuration * 0.75),
        easing: "cubic-bezier(0.4, 0, 1, 1)",
        gpuComposited: true
      },
      {
        name: "forge-press",
        properties: ["transform"],
        durationMs: 90,
        easing: "cubic-bezier(0.2, 0, 0, 1)",
        gpuComposited: true
      }
    ];
  }

  validateNoLayoutThrash(tokens: MotionToken[]): { valid: boolean; frameBudgetMs: number; violations: string[] } {
    const allowed = new Set(["transform", "opacity", "clip-path"]);
    const violations: string[] = [];

    for (const token of tokens) {
      for (const prop of token.properties) {
        if (!allowed.has(prop)) {
          violations.push(`Token "${token.name}" animates non-composited property "${prop}".`);
        }
      }
    }

    return {
      valid: violations.length === 0,
      frameBudgetMs: FRAME_BUDGET_MS,
      violations
    };
  }
}
