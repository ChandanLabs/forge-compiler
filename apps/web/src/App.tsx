import { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion, useScroll, useSpring } from "framer-motion";
import { compileForge, type CompileResult, type ForgeSpec } from "./compiler";

const installCommand = "npm install -g @forge-compiler/cli";
const repoUrl = "https://github.com/ChandanLabs/forge-compiler";

const validPreset = {
  projectName: "shop",
  version: "1.0.0",
  motionProfile: "fluid",
  securityLevel: "strict",
  entities: [
    {
      name: "Order",
      fields: [
        { name: "orderNumber", type: "string", required: true, unique: true },
        { name: "status", type: "enum", enumValues: ["pending", "paid"] }
      ],
      states: ["pending", "paid"],
      transitions: [{ from: "pending", to: "paid", action: "confirmPayment" }]
    },
    {
      name: "Customer",
      fields: [{ name: "email", type: "string", required: true, unique: true }]
    }
  ]
} satisfies ForgeSpec;

const invalidPreset = {
  projectName: "broken-shop",
  version: "1.0.0",
  motionProfile: "fluid",
  entities: [{ name: "badEntity", fields: [] }]
} satisfies ForgeSpec;

const securityPreset = {
  projectName: "security-demo",
  version: "1.0.0",
  motionProfile: "fluid",
  securityLevel: "strict",
  entities: [{
    name: "Order",
    fields: [{ name: "orderNumber", type: "string", required: true }]
  }]
} satisfies ForgeSpec;

const pretty = (value: ForgeSpec) => JSON.stringify(value, null, 2);

const terminalLines = [
  "$ npm install -g @forge-compiler/cli",
  "$ forge init",
  "✓ forge.config.json ready",
  "$ forge compile",
  "Artifacts: 6   Approved: true"
];

const reveal = {
  hidden: { opacity: 0, y: 18 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.55, ease: [0.22, 1, 0.36, 1] } }
};

function Reveal({ children, className = "", delay = 0 }: { children: React.ReactNode; className?: string; delay?: number }) {
  const reducedMotion = useReducedMotion();
  return (
    <motion.div
      className={className}
      variants={reveal}
      initial={reducedMotion ? false : "hidden"}
      whileInView={reducedMotion ? undefined : "visible"}
      viewport={{ once: true, amount: 0.16 }}
      transition={{ delay }}
    >
      {children}
    </motion.div>
  );
}

function CopyButton({ value, label = "Copy" }: { value: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  const timeout = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(timeout.current), []);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.clearTimeout(timeout.current);
      timeout.current = window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };

  return (
    <button className="copy-button" type="button" onClick={copy} aria-label={copied ? "Copied" : label}>
      <span aria-hidden="true">{copied ? "✓" : "▢"}</span>{copied ? "Copied" : label}
    </button>
  );
}

function SectionHeading({ eyebrow, title, description }: { eyebrow: string; title: string; description?: string }) {
  return (
    <div className="section-heading">
      <span className="eyebrow"><span className="eyebrow-dot" />{eyebrow}</span>
      <h2>{title}</h2>
      {description && <p>{description}</p>}
    </div>
  );
}

function App() {
  const reducedMotion = useReducedMotion();
  const { scrollYProgress } = useScroll();
  const progress = useSpring(scrollYProgress, { stiffness: 110, damping: 28, restDelta: 0.001 });
  const [terminalIndex, setTerminalIndex] = useState(0);
  const [terminalText, setTerminalText] = useState("");
  const [config, setConfig] = useState(pretty(validPreset));
  const [preset, setPreset] = useState<"valid" | "invalid" | "security">("valid");
  const [runResult, setRunResult] = useState<CompileResult | null>(() => compileForge(validPreset));
  const [runMode, setRunMode] = useState<"compile" | "audit">("compile");
  const [selectedArtifact, setSelectedArtifact] = useState("frontend/motion.tokens.json");
  const [playgroundError, setPlaygroundError] = useState("");
  const [copiedSetup, setCopiedSetup] = useState(false);

  useEffect(() => {
    if (reducedMotion) {
      setTerminalIndex(terminalLines.length - 1);
      setTerminalText(terminalLines[terminalLines.length - 1]);
      return;
    }
    let line = 0;
    let text = "";
    let timeout = 0;
    const type = () => {
      const current = terminalLines[line];
      if (text.length < current.length) {
        text = current.slice(0, text.length + 1);
        setTerminalIndex(line);
        setTerminalText(text);
        timeout = window.setTimeout(type, 34);
      } else {
        timeout = window.setTimeout(() => {
          line = (line + 1) % terminalLines.length;
          text = "";
          setTerminalIndex(line);
          setTerminalText("");
          type();
        }, 1000);
      }
    };
    type();
    return () => window.clearTimeout(timeout);
  }, [reducedMotion]);

  const execute = (mode: "compile" | "audit") => {
    setRunMode(mode);
    setPlaygroundError("");
    try {
      const parsed: unknown = JSON.parse(config);
      if (!parsed || typeof parsed !== "object" || !Array.isArray((parsed as { entities?: unknown }).entities)) {
        throw new Error("A Forge spec must contain an entities array.");
      }
      const result = compileForge(parsed as ForgeSpec, preset === "security");
      setRunResult(result);
      setSelectedArtifact(result.artifacts[0]?.path ?? "");
    } catch (error) {
      setRunResult(null);
      setPlaygroundError(error instanceof Error ? error.message : "Could not parse this Forge spec.");
    }
  };

  const choosePreset = (kind: "valid" | "invalid" | "security") => {
    setPreset(kind);
    setConfig(pretty(kind === "valid" ? validPreset : kind === "invalid" ? invalidPreset : securityPreset));
    setPlaygroundError("");
  };

  const scrollToPlayground = () => document.getElementById("playground")?.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth" });
  const activeArtifact = runResult?.artifacts.find((artifact) => artifact.path === selectedArtifact);
  const setupCommands = "npm install\nnpm run build -w @forge-compiler/schemas\nnpm run build -w @forge-compiler/core\nnpm run build -w @forge-compiler/cli\nnpm test";

  const copySetup = async () => {
    try {
      await navigator.clipboard.writeText(setupCommands);
      setCopiedSetup(true);
      window.setTimeout(() => setCopiedSetup(false), 1600);
    } catch {
      setCopiedSetup(false);
    }
  };

  const isApproved = runResult?.report.approved;

  return (
    <div className="site-shell">
      <motion.div className="scroll-progress" style={{ scaleX: progress }} />
      <div className="ambient ambient-cyan" aria-hidden="true" />
      <div className="ambient ambient-amber" aria-hidden="true" />
      <div className="grid-overlay" aria-hidden="true" />
      <div className="pipeline-particle particle-one" aria-hidden="true" />
      <div className="pipeline-particle particle-two" aria-hidden="true" />

      <header className="topbar">
        <a className="brand" href="#top" aria-label="Forge Compiler home">
          <span className="brand-mark"><span /></span>
          <span>forge<span className="brand-light">compiler</span></span>
        </a>
        <nav className="nav-links" aria-label="Main navigation">
          <a href="#playground">Playground</a>
          <a href="#architecture">Architecture</a>
          <a href="#quick-start">Quick start</a>
          <a href="#roadmap">Roadmap</a>
        </nav>
        <a className="nav-github" href={repoUrl} target="_blank" rel="noreferrer">GitHub <span>↗</span></a>
      </header>

      <main id="top">
        <section className="hero section-wrap">
          <div className="hero-copy">
            <div className="status-pill"><span className="status-live" /> OPEN SOURCE <span className="pill-divider">/</span> v1.0.0</div>
            <h1>Forge<br /><span>Compiler</span></h1>
            <p className="hero-kicker">The Open-Source Deterministic Software Factory</p>
            <p className="hero-description">
              Turn declarative business logic (<code>forge.config.json</code>) into secure, 60 FPS full-stack applications in one command.
            </p>
            <div className="hero-actions">
              <button className="button button-primary" onClick={scrollToPlayground}>Try Live Compiler <span>↓</span></button>
              <a className="button button-outline" href={repoUrl} target="_blank" rel="noreferrer">GitHub Repo <span>↗</span></a>
            </div>
            <div className="install-command">
              <span className="prompt-symbol">$</span><code>{installCommand}</code>
              <CopyButton value={installCommand} label="Copy" />
            </div>
            <div className="hero-proof"><span>✓</span> Deterministic by design <i /> <span>✓</span> Zero backend required</div>
          </div>

          <Reveal className="hero-terminal-wrap">
            <div className="terminal-glow" />
            <div className="terminal-window">
              <div className="terminal-bar">
                <div className="window-dots"><i /><i /><i /></div>
                <span>forge — ~/my-forge-app</span>
                <span className="terminal-live"><i /> LIVE</span>
              </div>
              <div className="terminal-body" aria-label="Animated Forge CLI example">
                <div className="terminal-gutter">{terminalLines.map((_, index) => <span key={index}>{String(index + 1).padStart(2, "0")}</span>)}</div>
                <div className="terminal-output">
                  {terminalLines.map((line, index) => {
                    const complete = index < terminalIndex;
                    const active = index === terminalIndex;
                    return (
                      <div className={`terminal-line ${line.startsWith("✓") || line.startsWith("Artifacts:") ? "terminal-success" : ""}`} key={line}>
                        {complete ? line : active ? <>{terminalText}<span className="cursor" /></> : <span className="terminal-placeholder">&nbsp;</span>}
                      </div>
                    );
                  })}
                </div>
              </div>
              <div className="terminal-footer"><span><i /> META-VALIDATOR</span><span>16.67ms FRAME BUDGET</span><span>BUILD PASSED</span></div>
            </div>
            <div className="float-chip chip-schema"><span className="chip-icon cyan">◇</span><span><b>Schema</b><small>validated</small></span><span className="chip-check">✓</span></div>
            <div className="float-chip chip-motion"><span className="chip-icon amber">⌁</span><span><b>Motion</b><small>60 FPS ready</small></span><span className="chip-check">✓</span></div>
          </Reveal>
          <div className="hero-scroll"><span /> SCROLL TO EXPLORE</div>
        </section>

        <section className="metrics-strip section-wrap" aria-label="Forge Compiler highlights">
          <div><strong>100%</strong><span>Deterministic output</span></div>
          <div><strong>60 <small>FPS</small></strong><span>GPU-composited motion</span></div>
          <div><strong>0</strong><span>Partial writes on failure</span></div>
          <div><strong>MIT</strong><span>Open-source license</span></div>
        </section>

        <section id="playground" className="section-wrap section-block playground-section">
          <Reveal><SectionHeading eyebrow="01 / TRY IT YOURSELF" title="The compiler, in your browser." description="Edit a real Forge spec, run the deterministic pipeline, and inspect generated artifacts. This self-contained demo runs locally in your browser—no backend, no file writes." /></Reveal>
          <Reveal delay={0.08}>
            <div className="playground">
              <div className="playground-toolbar">
                <div className="playground-label"><span className="live-dot" /> LIVE PLAYGROUND <span className="toolbar-divider">/</span> forge.config.json</div>
                <span className="browser-badge">CLIENT-SIDE TYPESCRIPT</span>
              </div>
              <div className="preset-row">
                <button className={`preset-button ${preset === "valid" ? "selected" : ""}`} onClick={() => choosePreset("valid")}><span className="preset-dot good" />Valid App <small>Order + Customer</small></button>
                <button className={`preset-button ${preset === "invalid" ? "selected" : ""}`} onClick={() => choosePreset("invalid")}><span className="preset-dot bad" />Invalid Spec <small>Meta-Validator</small></button>
                <button className={`preset-button ${preset === "security" ? "selected" : ""}`} onClick={() => choosePreset("security")}><span className="preset-dot warn" />SQLi / XSS Test <small>SAST Auto-Fix</small></button>
              </div>
              <div className="playground-grid">
                <div className="editor-panel">
                  <div className="panel-head"><span><i className="file-icon">{`{ }`}</i> forge.config.json</span><span className="editor-lang">JSON</span></div>
                  <textarea
                    className="config-editor"
                    spellCheck={false}
                    aria-label="Edit forge.config.json"
                    value={config}
                    onChange={(event) => setConfig(event.currentTarget.value)}
                  />
                  {playgroundError && <div className="editor-error"><strong>Input error</strong><span>{playgroundError}</span></div>}
                  <div className="editor-actions">
                    <button className="button button-primary run-button" onClick={() => execute("compile")}><span>▶</span> Run <code>forge compile</code></button>
                    <button className="button button-quiet" onClick={() => execute("audit")}>Run <code>forge audit</code> <span>↗</span></button>
                  </div>
                </div>
                <div className="result-panel">
                  <div className="panel-head"><span>PIPELINE RESULT</span><span className={`result-status ${isApproved ? "approved" : runResult ? "blocked" : "waiting"}`}><i />{runResult ? isApproved ? "APPROVED" : "BLOCKED" : "READY"}</span></div>
                  {runResult ? (
                    <>
                      <div className={`result-banner ${isApproved ? "banner-approved" : "banner-blocked"}`}>
                        <span className="banner-icon">{isApproved ? "✓" : "!"}</span>
                        <div><strong>{isApproved ? "Meta-Validator approved" : "Meta-Validator blocked emission"}</strong><small>{runMode === "audit" ? "Audit completed. No files emitted." : isApproved ? "Spec passed every gate. Preview only—no files written." : "Invalid specs never write partial output."}</small></div>
                      </div>
                      <div className="pipeline-checks">
                        <div className="check-row"><span className="check-icon">✓</span><span>Domain validation</span><b className={runResult.report.domainIssues.length ? "check-warn" : ""}>{runResult.report.domainIssues.length ? `${runResult.report.domainIssues.length} ISSUE(S)` : "PASS"}</b></div>
                        <div className="check-row"><span className="check-icon">✓</span><span>Motion DSL <small>16.67ms</small></span><b>60 FPS</b></div>
                        <div className="check-row"><span className={runResult.report.securityFindings.length ? "check-icon check-findings" : "check-icon"}>{runResult.report.securityFindings.length ? "!" : "✓"}</span><span>SAST auto-fixer</span><b className={runResult.report.securityFindings.length ? "check-fixed" : ""}>{runResult.report.securityFindings.length ? `${runResult.report.securityFindings.length} FIXED` : "CLEAN"}</b></div>
                        <div className="check-row"><span className={isApproved ? "check-icon" : "check-icon check-blocked"}>{isApproved ? "✓" : "×"}</span><span>Meta-Validator gate</span><b className={isApproved ? "" : "check-warn"}>{isApproved ? "APPROVED" : "BLOCKED"}</b></div>
                      </div>
                      {runResult.report.domainIssues.length > 0 && (
                        <div className="findings-list domain-findings">
                          {runResult.report.domainIssues.map((issue, index) => <div key={`${issue.code}-${index}`}><b>{issue.code}</b><span>{issue.message}</span></div>)}
                        </div>
                      )}
                      {runResult.report.securityFindings.length > 0 && (
                        <div className="findings-list">
                          {runResult.report.securityFindings.map((finding, index) => <div key={`${finding.ruleId}-${index}`}><b>{finding.ruleId}</b><span>{finding.message}</span><em>auto-fixed</em></div>)}
                        </div>
                      )}
                      <div className="artifact-area">
                        <div className="artifact-title"><span>GENERATED ARTIFACTS</span><b>{runResult.report.artifactCount}</b></div>
                        <div className="artifact-tabs">
                          {runResult.artifacts.map((artifact) => (
                            <button key={artifact.path} className={selectedArtifact === artifact.path ? "active" : ""} onClick={() => setSelectedArtifact(artifact.path)} title={artifact.path}>
                              {artifact.path.split("/").pop()}
                            </button>
                          ))}
                        </div>
                        <div className="artifact-preview">
                          <div className="artifact-path">{activeArtifact?.path ?? "No artifact selected"}</div>
                          <pre><code>{activeArtifact?.content ?? "Select an artifact to inspect."}</code></pre>
                        </div>
                      </div>
                    </>
                  ) : (
                    <div className="empty-result"><span>⌘</span><strong>Ready to compile</strong><p>Choose a preset or edit the spec, then run the pipeline.</p></div>
                  )}
                </div>
              </div>
              <div className="playground-foot"><span><i /> NO NETWORK CALLS</span><span>PREVIEW ONLY · DOES NOT WRITE FILES</span><span>DETERMINISTIC PIPELINE SIMULATION</span></div>
            </div>
          </Reveal>
        </section>

        <section id="architecture" className="section-wrap section-block architecture-section">
          <Reveal><SectionHeading eyebrow="02 / UNDER THE HOOD" title="From spec to software." description="Three focused packages. Four deterministic stages. One hard approval gate." /></Reveal>
          <div className="package-row">
            {[
              { name: "@forge-compiler/schemas", subtitle: "UNIVERSAL AST + VALIDATION", description: "EntityDefinition · FieldDefinition · StateTransition · ForgeProjectSpec", icon: "◇", tone: "cyan" },
              { name: "@forge-compiler/core", subtitle: "DETERMINISTIC COMPILER", description: "Domain AST · Motion DSL · SAST Auto-Fixer · Meta-Validator", icon: "⌘", tone: "violet" },
              { name: "@forge-compiler/cli", subtitle: "ZERO-FRICTION INTERFACE", description: "forge init · forge compile · forge audit", icon: "›_", tone: "amber" }
            ].map((item, index) => (
              <Reveal key={item.name} delay={index * 0.07}>
                <div className="package-card">
                  <span className={`package-icon ${item.tone}`}>{item.icon}</span>
                  <div><h3>{item.name}</h3><span className="package-subtitle">{item.subtitle}</span><p>{item.description}</p></div>
                  {index < 2 && <span className="package-arrow">→</span>}
                </div>
              </Reveal>
            ))}
          </div>
          <div className="pipeline-label"><span className="eyebrow"><span className="eyebrow-dot" /> DETERMINISTIC PIPELINE</span><span>forge.config.json <i>→</i> production-ready artifacts</span></div>
          <div className="stage-grid">
            {[
              { number: "01", title: "Domain Orchestrator", name: "DOMAIN AST", body: "Validates entity definitions, relationships, fields and state-machine transitions. Invalid models stop here.", icon: "◇", tone: "cyan", tags: ["AST nodes", "state machines"] },
              { number: "02", title: "60 FPS Motion DSL", name: "GPU-COMPOSITED", body: "Generates motion tokens using only transform, opacity and clip-path. Enforces the 16.67ms frame budget.", icon: "⌁", tone: "amber", tags: ["transform", "opacity", "clip-path"] },
              { number: "03", title: "SAST & QA Auto-Fixer", name: "SECURITY SCAN", body: "Finds interpolated SQL (FORGE-SQLI-001) and unsafe HTML (FORGE-XSS-001), then applies deterministic fixes.", icon: "⛨", tone: "violet", tags: ["SQL injection", "XSS"] },
              { number: "04", title: "Meta-Validator Gate", name: "FINAL APPROVAL", body: "Emission proceeds only when domain, security and motion checks pass. No partial writes on failure.", icon: "◈", tone: "green", tags: ["approve / block", "atomic output"] }
            ].map((stage, index) => (
              <Reveal key={stage.number} delay={index * 0.06}>
                <article className="stage-card">
                  <div className="stage-top"><span>{stage.number}</span><span className={`stage-icon ${stage.tone}`}>{stage.icon}</span></div>
                  <span className="stage-name">{stage.name}</span>
                  <h3>{stage.title}</h3>
                  <p>{stage.body}</p>
                  <div className="tag-row">{stage.tags.map((tag) => <span key={tag}>{tag}</span>)}</div>
                </article>
              </Reveal>
            ))}
          </div>
        </section>

        <section id="quick-start" className="section-wrap section-block quickstart-section">
          <Reveal><SectionHeading eyebrow="03 / GET BUILDING" title="One command to get started." description="Install the CLI, initialize a spec, and compile. No JVM. No heavy runtime. Just Node.js." /></Reveal>
          <div className="quickstart-grid">
            <Reveal className="quickstart-terminal">
              <div className="panel-head"><span><i className="terminal-mini-icon">›_</i> TERMINAL</span><span>QUICK START</span></div>
              <div className="quick-commands">
                <div><span>01</span><code><i>$</i> npm install -g @forge-compiler/cli</code></div>
                <div><span>02</span><code><i>$</i> forge init</code><small>creates forge.config.json</small></div>
                <div><span>03</span><code><i>$</i> forge compile</code><small>emits to ./output</small></div>
                <div><span>04</span><code><i>$</i> forge audit</code><small>validates without writing files</small></div>
              </div>
              <div className="quickstart-actions">
                <a className="inline-link" href={repoUrl} target="_blank" rel="noreferrer">Explore the CLI <span>↗</span></a>
                <CopyButton value={"forge init\nforge compile\nforge audit"} label="Copy commands" />
              </div>
            </Reveal>
            <Reveal className="contributor-card" delay={0.1}>
              <div className="panel-head"><span>LOCAL CONTRIBUTOR SETUP</span><span className="node-badge">NODE.JS 20 / 22</span></div>
              <p>Build packages in dependency order, then run the complete test suite.</p>
              <div className="build-order">
                <div><span>01</span><code>@forge-compiler/schemas</code><b>→</b></div>
                <div><span>02</span><code>@forge-compiler/core</code><b>→</b></div>
                <div><span>03</span><code>@forge-compiler/cli</code><b>✓</b></div>
              </div>
              <div className="code-copy">
                <pre><code>{setupCommands}</code></pre>
                <button className="copy-button" onClick={copySetup}><span>{copiedSetup ? "✓" : "▢"}</span>{copiedSetup ? "Copied" : "Copy setup"}</button>
              </div>
              <div className="contributor-note"><span>✓</span> Root workspace build stays independent from <code>apps/web</code>.</div>
            </Reveal>
          </div>
        </section>

        <section className="section-wrap section-block invariants-section">
          <Reveal><SectionHeading eyebrow="04 / NON-NEGOTIABLES" title="Rules the compiler never breaks." description="These constraints are enforced by design—not left to convention." /></Reveal>
          <div className="invariant-grid">
            {[
              { number: "01", title: "Strict TypeScript", copy: "Typed schemas and compiler packages. Strict checks stay green across the workspaces.", badge: "strict: true", tone: "cyan" },
              { number: "02", title: "No partial writes", copy: "The Meta-Validator approves before the CLI writes any generated artifact.", badge: "gate → emit", tone: "amber" },
              { number: "03", title: "GPU-only motion", copy: "Animate composited properties only—never layout-triggering width, top or margin.", badge: "transform · opacity · clip-path", tone: "violet" },
              { number: "04", title: "Parameterized queries", copy: "SQL values never enter string-interpolated statements; injection findings are auto-fixed.", badge: "FORGE-SQLI-001", tone: "green" }
            ].map((item, index) => (
              <Reveal key={item.number} delay={index * 0.05}>
                <div className="invariant-card">
                  <span className={`invariant-index ${item.tone}`}>{item.number}</span>
                  <div><h3>{item.title}</h3><p>{item.copy}</p><span className="invariant-badge">{item.badge}</span></div>
                </div>
              </Reveal>
            ))}
          </div>
        </section>

        <section id="roadmap" className="section-wrap section-block roadmap-section">
          <Reveal><SectionHeading eyebrow="05 / WHAT'S NEXT" title="A factory that keeps evolving." description="An open roadmap toward richer emitters and a plain-English path to production." /></Reveal>
          <div className="roadmap">
            <div className="roadmap-line" />
            {[
              { version: "v1.0", status: "SHIPPED", title: "Deterministic foundation", copy: "Universal AST, multi-entity generation, 60 FPS motion tokens, SAST auto-fixes and the approval gate.", done: true, items: ["Forge CLI", "Backend + frontend artifacts", "Smoke tests"] },
              { version: "v1.1", status: "HARDENING", title: "Quality & safety", copy: "Read-only forge audit, stronger test coverage, and CI/CD checks for every pull request.", items: ["forge audit", "Unit tests", "GitHub Actions CI"] },
              { version: "v2.0", status: "CODE GENERATION", title: "Runnable full-stack output", copy: "Production-ready Express + TypeScript routes, React views, and executable node:test suites.", items: ["CRUD + state transitions", "React + Tailwind", "node:test emitters"] },
              { version: "v3.0", status: "FUTURE VISION", title: "Describe it. Forge it.", copy: "Start with a commented forge.prompt.md. An AI translation layer turns plain English into a spec; the deterministic compiler keeps the final say.", items: ["forge.prompt.md", "AI-to-spec translator", "Deterministic validation"] }
            ].map((item, index) => (
              <Reveal key={item.version} delay={index * 0.07}>
                <article className={`roadmap-item ${item.done ? "roadmap-done" : ""}`}>
                  <div className="roadmap-marker">{item.done ? "✓" : String(index + 1).padStart(2, "0")}</div>
                  <div className="roadmap-content">
                    <div className="roadmap-meta"><span>{item.version}</span><i />{item.status}</div>
                    <h3>{item.title}</h3><p>{item.copy}</p>
                    <div className="roadmap-tags">{item.items.map((tag) => <span key={tag}>{tag}</span>)}</div>
                  </div>
                </article>
              </Reveal>
            ))}
          </div>
        </section>

        <section className="section-wrap cta-wrap">
          <Reveal>
            <div className="cta-card">
              <div className="cta-spark">✳</div>
              <span className="eyebrow"><span className="eyebrow-dot" /> OPEN SOURCE · MIT LICENSE</span>
              <h2>Make software.<br /><span>Not boilerplate.</span></h2>
              <p>Build deterministic, secure software from a spec—and help shape what comes next.</p>
              <div className="cta-actions">
                <a className="button button-primary" href={repoUrl} target="_blank" rel="noreferrer">Star on GitHub <span>↗</span></a>
                <button className="button button-outline" onClick={scrollToPlayground}>Try the playground <span>↑</span></button>
              </div>
              <div className="cta-orbit orbit-one" /><div className="cta-orbit orbit-two" />
            </div>
          </Reveal>
        </section>
      </main>

      <footer className="footer section-wrap">
        <a className="brand" href="#top"><span className="brand-mark"><span /></span><span>forge<span className="brand-light">compiler</span></span></a>
        <span className="footer-copy">Built deterministically. Open source under the MIT License.</span>
        <div className="footer-links">
          <a href={repoUrl} target="_blank" rel="noreferrer">GitHub <span>↗</span></a>
          <a href={`${repoUrl}/blob/main/LICENSE`} target="_blank" rel="noreferrer">MIT License <span>↗</span></a>
          <a href={`${repoUrl}/blob/main/CONTRIBUTING.md`} target="_blank" rel="noreferrer">Contributing <span>↗</span></a>
          <a href={`${repoUrl}/blob/main/SECURITY.md`} target="_blank" rel="noreferrer">Security <span>↗</span></a>
        </div>
        <span className="copyright">© 2025–2027 ChandanLabs</span>
      </footer>
    </div>
  );
}

export default App;
