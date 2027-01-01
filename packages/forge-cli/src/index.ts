#!/usr/bin/env node
import * as fs from "fs";
import * as path from "path";
import { ForgeCompiler } from "@forge-compiler/core";
import { ForgeProjectSpec } from "@forge-compiler/schemas";

const command = process.argv[2];
const cwd = process.cwd();
const configPath = path.join(cwd, "forge.config.json");

function initProject() {
  if (fs.existsSync(configPath)) {
    console.log("forge.config.json already exists in this directory.");
    return;
  }

  const starter: ForgeProjectSpec = {
    projectName: "my-forge-app",
    version: "1.0.0",
    motionProfile: "fluid",
    securityLevel: "strict",
    entities: [
      {
        name: "Order",
        timestamps: true,
        states: ["pending", "paid", "shipped", "delivered"],
        transitions: [
          { from: "pending", to: "paid", action: "confirmPayment" },
          { from: "paid", to: "shipped", action: "dispatch" },
          { from: "shipped", to: "delivered", action: "complete" }
        ],
        fields: [
          { name: "orderNumber", type: "string", required: true, unique: true },
          { name: "totalAmount", type: "number", required: true },
          { name: "status", type: "enum", enumValues: ["pending", "paid", "shipped", "delivered"] }
        ]
      }
    ]
  };

  fs.writeFileSync(configPath, JSON.stringify(starter, null, 2), "utf8");
  console.log("Initialized Forge project: created forge.config.json");
}

function compileProject() {
  if (!fs.existsSync(configPath)) {
    console.error("Missing forge.config.json. Run `forge init` first.");
    process.exit(1);
  }

  const spec = JSON.parse(fs.readFileSync(configPath, "utf8")) as ForgeProjectSpec;
  const compiler = new ForgeCompiler();
  const { artifacts, report } = compiler.compile(spec);

  if (!report.approved) {
    console.error("Meta-Validator reported issues:", JSON.stringify(report, null, 2));
    process.exit(1);
  }

  const outDir = path.join(cwd, "output");
  for (const artifact of artifacts) {
    const dest = path.join(outDir, artifact.path);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, artifact.content, "utf8");
  }

  console.log(`Forge compile complete. Artifacts: ${report.artifactCount}, Approved: ${report.approved}`);
}

function auditProject() {
  if (!fs.existsSync(configPath)) {
    console.error("Missing forge.config.json. Run `forge init` first.");
    process.exit(1);
  }

  const spec = JSON.parse(fs.readFileSync(configPath, "utf8")) as ForgeProjectSpec;
  const compiler = new ForgeCompiler();
  const { report } = compiler.compile(spec);

  console.log("Forge audit complete (no files emitted).");
  console.log(JSON.stringify(report, null, 2));
  if (!report.approved) {
    process.exit(1);
  }
}

switch (command) {
  case "init":
    initProject();
    break;
  case "compile":
    compileProject();
    break;
  case "audit":
    auditProject();
    break;
  default:
    console.log("Usage: forge <init|compile|audit>");
    process.exit(command ? 1 : 0);
}
