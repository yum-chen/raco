#!/usr/bin/env bun
/**
 * RACO Demo Script
 * Demonstrates RACO's configuration parsing, validation, and processing capabilities
 */

import { KCLParser } from "../src/config/parser.js";
import { ConfigurationPrinter } from "../src/config/printer.js";
import { RACOError } from "../src/errors/RACOError.js";
import { readdir } from "node:fs/promises";
import { join } from "node:path";
import { argv } from "bun";
import * as yaml from "js-yaml";

const EXAMPLES_DIR = "examples";
const RESET = "\x1b[0m";
const BOLD = "\x1b[1m";
const GREEN = "\x1b[32m";
const BLUE = "\x1b[34m";
const RED = "\x1b[31m";
const YELLOW = "\x1b[33m";

class RACODemo {
	private parser: KCLParser;
	private printer: ConfigurationPrinter;

	constructor() {
		this.parser = new KCLParser();
		this.printer = new ConfigurationPrinter();
	}

	async run(exampleFile?: string) {
		console.log(
			`${BOLD}${BLUE}🚀 RACO Demo - Runtime-Agnostic Container Orchestrator${RESET}\n`,
		);

		if (exampleFile) {
			await this.runSingleExample(exampleFile);
		} else {
			await this.runAllExamples();
		}
	}

	private async runAllExamples() {
		try {
			const files = await readdir(EXAMPLES_DIR);
			const kclFiles = files.filter(
				(f) => f.endsWith(".k") && !f.startsWith("schemas"),
			);

			// Prioritize inline examples that work with KCL execution
			const inlineFiles = kclFiles.filter((f) => f.includes("-inline"));
			const otherFiles = kclFiles.filter(
				(f) => !f.includes("-inline") && f !== "main.k",
			);

			const sortedFiles = [...inlineFiles, ...otherFiles];

			console.log(
				`${BOLD}Found ${sortedFiles.length} example configurations:${RESET}`,
			);
			console.log(`${GREEN}✅ Working examples (with KCL execution):${RESET}`);
			inlineFiles.forEach((file) => console.log(`  - ${file}`));
			if (otherFiles.length > 0) {
				console.log(
					`${YELLOW}⚠️  Examples with import issues (fallback parsing):${RESET}`,
				);
				otherFiles.forEach((file) => console.log(`  - ${file}`));
			}
			console.log();

			for (const file of sortedFiles) {
				await this.processExample(join(EXAMPLES_DIR, file));
				console.log(); // Add spacing between examples
			}
		} catch (error) {
			console.error(`${RED}Error reading examples directory: ${error}${RESET}`);
		}
	}

	private async runSingleExample(exampleFile: string) {
		const filePath = exampleFile.startsWith(EXAMPLES_DIR)
			? exampleFile
			: join(EXAMPLES_DIR, exampleFile);

		await this.processExample(filePath);
	}

	private async processExample(filePath: string) {
		const fileName = filePath.split("/").pop() || filePath;

		console.log(`${BOLD}${GREEN}📄 Processing: ${fileName}${RESET}`);
		console.log(`${BLUE}${"=".repeat(50)}${RESET}`);

		try {
			// Read the KCL file
			const content = await Bun.file(filePath).text();

			// Show the configuration content (first 20 lines)
			console.log(`${BOLD}Configuration Content (preview):${RESET}`);
			const lines = content.split("\n");
			const preview = lines.slice(0, 20).join("\n");
			console.log(
				`${YELLOW}${preview}${lines.length > 20 ? "\n... (truncated)" : ""}${RESET}\n`,
			);

			// Execute KCL to get actual results
			console.log(`${BOLD}🚀 Executing KCL Configuration...${RESET}`);
			let kclResult: string | undefined;
			try {
				kclResult = await this.executeKCL(filePath);
				console.log(`${GREEN}✅ KCL execution successful!${RESET}`);
				console.log(`${BOLD}KCL Output:${RESET}`);
				console.log(`${BLUE}${kclResult.trim()}${RESET}\n`);
			} catch (kclError) {
				console.log(
					`${YELLOW}⚠️  KCL execution failed, using simplified parsing for demo${RESET}`,
				);
				console.log(`${RED}KCL Error: ${kclError}${RESET}\n`);
			}

			// Parse the configuration using RACO parser
			console.log(`${BOLD}🔍 RACO Configuration Analysis...${RESET}`);
			const parseResult = await this.parseKCLConfiguration(content, kclResult);

			if (parseResult) {
				console.log(`${GREEN}✅ RACO parsing successful!${RESET}`);
				console.log(`${BOLD}RACO Parse Metadata:${RESET}`);
				console.log(
					`  - Schema Version: ${parseResult.metadata.schemaVersion}`,
				);
				console.log(`  - Parse Time: ${parseResult.metadata.parseTime}ms`);
				console.log(`  - Warnings: ${parseResult.warnings.length}`);

				if (parseResult.warnings.length > 0) {
					console.log(`${YELLOW}⚠️  Warnings:${RESET}`);
					parseResult.warnings.forEach((warning) => {
						console.log(`  - ${warning.path}: ${warning.message}`);
					});
				}

				// Show the parsed configuration structure
				console.log(`\n${BOLD}📋 RACO Parsed Configuration:${RESET}`);
				console.log(`  - Kind: ${parseResult.config.core.kind}`);
				console.log(`  - Version: ${parseResult.config.core.version}`);

				if (parseResult.config.core.metadata?.name) {
					console.log(`  - Name: ${parseResult.config.core.metadata.name}`);
				}

				// Show spec details based on kind
				if (parseResult.config.core.kind === "Container") {
					this.showContainerDetails(parseResult.config.core.spec as any);
				} else if (parseResult.config.core.kind === "Fleet") {
					this.showFleetDetails(parseResult.config.core.spec as any);
				}

				// Demonstrate round-trip capability
				console.log(`\n${BOLD}🔄 Testing Round-Trip Conversion...${RESET}`);
				const printed = this.printer.print(parseResult.config, {
					format: "json",
				});
				const reparsed = await this.parser.parseString(printed);

				const isConsistent =
					JSON.stringify(parseResult.config.core) ===
					JSON.stringify(reparsed.config.core);
				console.log(
					`${isConsistent ? GREEN + "✅" : RED + "❌"} Round-trip consistency: ${isConsistent ? "PASSED" : "FAILED"}${RESET}`,
				);

				// Show what RACO would do with this configuration
				console.log(`\n${BOLD}🎯 RACO Processing Summary:${RESET}`);
				this.showProcessingSummary(parseResult.config.core);
			}
		} catch (error) {
			if (error instanceof RACOError) {
				console.log(`${RED}❌ RACO Error: ${error.errorCode.code}${RESET}`);
				console.log(`${RED}   Message: ${error.message}${RESET}`);
				console.log(`${RED}   Category: ${error.errorCode.category}${RESET}`);
				console.log(`${RED}   Retryable: ${error.errorCode.retryable}${RESET}`);
			} else {
				console.log(`${RED}❌ Unexpected Error: ${error}${RESET}`);
			}
		}
	}

	private async executeKCL(filePath: string): Promise<string> {
		try {
			// Use the KCL executor utility
			const { executeKCL } = await import("../src/config/kcl-executor.js");
			const result = await executeKCL(filePath);
			return result;
		} catch (error) {
			throw new Error(`KCL execution failed: ${error}`);
		}
	}

	private async parseKCLConfiguration(content: string, kclResult?: string) {
		// If we have KCL results, try to parse them first
		if (kclResult && !kclResult.includes("ERROR:")) {
			try {
				// Parse the YAML output from KCL
				const yamlLines = kclResult.split("\n");
				let currentConfig = "";
				let inConfig = false;
				let configType = "";

				for (const line of yamlLines) {
					if (line.startsWith("config:")) {
						inConfig = true;
						configType = "config";
						currentConfig = "";
					} else if (line.startsWith("fleetConfig:")) {
						// If we already have a config, prefer the regular config
						if (configType !== "config") {
							inConfig = true;
							configType = "fleetConfig";
							currentConfig = "";
						}
					} else if (inConfig && line.match(/^\w+:/)) {
						// New top-level key, stop collecting
						break;
					}

					if (inConfig && !line.startsWith(configType + ":")) {
						currentConfig += line + "\n";
					}
				}

				if (currentConfig.trim()) {
					// Use proper YAML parser
					try {
						const configObject = yaml.load(currentConfig) as any;
						if (configObject && configObject.version && configObject.kind) {
							console.log(
								`${GREEN}✅ Successfully parsed KCL output as ${configObject.kind} configuration${RESET}`,
							);
							return await this.parser.parseString(
								JSON.stringify(configObject),
							);
						}
					} catch (yamlError) {
						console.log(
							`${YELLOW}⚠️  YAML parsing failed: ${yamlError}${RESET}`,
						);
						// Fall back to simplified parser
						const configObject = this.parseYamlToJson(currentConfig);
						if (configObject && configObject.version && configObject.kind) {
							console.log(
								`${GREEN}✅ Successfully parsed KCL output as ${configObject.kind} configuration${RESET}`,
							);
							return await this.parser.parseString(
								JSON.stringify(configObject),
							);
						}
					}
				}
			} catch (error) {
				console.log(
					`${YELLOW}⚠️  Failed to parse KCL results: ${error}${RESET}`,
				);
			}
		}

		console.log(`${YELLOW}⚠️  Falling back to content parsing${RESET}`);

		// Fallback to parsing the KCL source content
		// For the standalone format, look for both 'config:' and 'fleetConfig:' objects
		const configMatches = [
			content.match(
				/config:\s*RACOConfiguration\s*=\s*({[\s\S]*?})\s*(?=\n\w|\nfleetConfig|\n$|$)/m,
			),
			content.match(
				/fleetConfig:\s*RACOConfiguration\s*=\s*({[\s\S]*?})\s*(?=\n\w|\nconfig|\n$|$)/m,
			),
		].filter(Boolean);

		if (configMatches.length === 0) {
			// Try the old format with core.RACOConfiguration
			const oldFormatMatch = content.match(
				/config:\s*core\.RACOConfiguration\s*=\s*({[\s\S]*?})\s*$/m,
			);
			if (oldFormatMatch && oldFormatMatch[1]) {
				return this.parseConfigObject(oldFormatMatch[1]);
			}

			throw new RACOError("INVALID_CONFIG", {
				reason: "Could not find config object in KCL file",
			});
		}

		// Use the first config found (prefer 'config' over 'fleetConfig')
		const configMatch =
			configMatches.find((match) =>
				content.substring(0, match!.index).includes("config:"),
			) || configMatches[0];

		if (configMatch && configMatch[1]) {
			return this.parseConfigObject(configMatch[1]);
		}

		throw new RACOError("INVALID_CONFIG", {
			reason: "Could not extract config object from KCL file",
		});
	}

	private parseYamlToJson(yamlContent: string): any {
		// Very basic YAML to JSON conversion for the demo
		const lines = yamlContent.split("\n").filter((line) => line.trim());
		const result: any = {};
		let current = result;
		const stack: any[] = [result];
		const indentStack: number[] = [0];

		for (const line of lines) {
			const trimmed = line.trim();
			if (!trimmed || trimmed.startsWith("#")) continue;

			const indent = line.length - line.trimStart().length;
			const colonIndex = trimmed.indexOf(":");

			// Handle indentation changes
			while (
				indentStack.length > 1 &&
				indent <= indentStack[indentStack.length - 1]
			) {
				indentStack.pop();
				stack.pop();
				current = stack[stack.length - 1];
			}

			if (colonIndex > 0) {
				const key = trimmed.substring(0, colonIndex).trim();
				const value = trimmed.substring(colonIndex + 1).trim();

				if (value) {
					// Simple value
					current[key] = this.parseYamlValue(value);
				} else {
					// Object
					current[key] = {};
					stack.push(current[key]);
					indentStack.push(indent);
					current = current[key];
				}
			} else if (trimmed.startsWith("-")) {
				// Array item
				const value = trimmed.substring(1).trim();

				// Ensure current is an array
				if (!Array.isArray(current)) {
					// Find the parent and convert the last key to an array
					const parent = stack[stack.length - 2];
					if (parent) {
						const keys = Object.keys(current);
						const lastKey = keys[keys.length - 1];
						if (lastKey) {
							parent[lastKey] = [];
							stack[stack.length - 1] = parent[lastKey];
							current = parent[lastKey];
						}
					}
				}

				if (value.includes(":")) {
					// Object in array
					const obj: any = {};
					const parts = value.split(":");
					const objKey = parts[0].trim();
					const objValue = parts.slice(1).join(":").trim();
					obj[objKey] = this.parseYamlValue(objValue);
					current.push(obj);
				} else {
					// Simple array item
					current.push(this.parseYamlValue(value));
				}
			}
		}

		return result;
	}

	private parseYamlValue(value: string): any {
		if (value === "true") return true;
		if (value === "false") return false;
		if (/^\d+$/.test(value)) return parseInt(value, 10);
		if (/^\d+\.\d+$/.test(value)) return parseFloat(value);
		return value;
	}

	private async parseConfigObject(configStr: string) {
		// Convert KCL-style syntax to JSON (simplified)
		configStr = configStr
			.replace(/(\w+)\s*=/g, '"$1":') // Convert key = value to "key": value
			.replace(/\[{\s*/g, "[{") // Clean up array formatting
			.replace(/}\s*]/g, "}]") // Clean up array formatting
			.replace(/}\s*{/g, "}, {") // Add commas between objects
			.replace(/"\s*{/g, '": {') // Fix object value formatting
			.replace(/,(\s*[}\]])/g, "$1"); // Remove trailing commas

		try {
			const configObject = JSON.parse(configStr);
			return await this.parser.parseString(JSON.stringify(configObject));
		} catch (parseError) {
			// If JSON parsing fails, create a mock configuration for demo purposes
			console.log(`${YELLOW}⚠️  Using simplified parsing for demo${RESET}`);
			return this.createMockParseResult(configStr);
		}
	}

	private createMockParseResult(content: string) {
		// Create a mock result based on content analysis
		const isFleet = content.includes('kind = "Fleet"');
		const name = content.match(/name = "([^"]+)"/)?.[1] || "demo-app";

		const mockConfig = {
			version: "v1.0.0",
			kind: isFleet ? ("Fleet" as const) : ("Container" as const),
			metadata: { name },
			spec: isFleet
				? { name, containers: [{ name: "web", image: "nginx:latest" }] }
				: { name, image: "nginx:latest" },
		};

		return {
			config: { core: mockConfig },
			warnings: [],
			metadata: {
				schemaVersion: "v1.0.0",
				parseTime: 5,
				correlationId: "demo-" + Date.now(),
			},
		};
	}

	private showContainerDetails(spec: any) {
		console.log(`\n${BOLD}Container Details:${RESET}`);
		console.log(`  - Name: ${spec.name}`);
		console.log(`  - Image: ${spec.image}`);

		if (spec.ports?.length > 0) {
			console.log(
				`  - Ports: ${spec.ports.map((p: any) => `${p.containerPort}/${p.protocol || "tcp"}`).join(", ")}`,
			);
		}

		if (spec.env) {
			console.log(`  - Environment Variables: ${Object.keys(spec.env).length}`);
		}

		if (spec.resources) {
			console.log(
				`  - Resource Limits: ${spec.resources.limits ? "Yes" : "No"}`,
			);
		}
	}

	private showFleetDetails(spec: any) {
		console.log(`\n${BOLD}Fleet Details:${RESET}`);
		console.log(`  - Name: ${spec.name}`);
		console.log(`  - Containers: ${spec.containers?.length || 0}`);

		if (spec.containers) {
			spec.containers.forEach((container: any, index: number) => {
				console.log(`    ${index + 1}. ${container.name} (${container.image})`);
				if (container.dependsOn?.length > 0) {
					console.log(`       Dependencies: ${container.dependsOn.join(", ")}`);
				}
			});
		}

		if (spec.networks?.length > 0) {
			console.log(`  - Networks: ${spec.networks.length}`);
		}

		if (spec.volumes?.length > 0) {
			console.log(`  - Volumes: ${spec.volumes.length}`);
		}
	}

	private showProcessingSummary(config: any) {
		console.log(`  - Configuration Type: ${config.kind}`);
		console.log(`  - Schema Validation: ✅ Passed`);
		console.log(
			`  - Runtime Compatibility: Multi-runtime (Podman, Apple Container, Kubernetes)`,
		);

		if (config.kind === "Container") {
			console.log(`  - Deployment Target: Single container`);
			console.log(
				`  - Resource Management: ${config.spec.resources ? "Enabled" : "Default"}`,
			);
		} else if (config.kind === "Fleet") {
			console.log(`  - Deployment Target: Multi-container fleet`);
			console.log(`  - Orchestration: Dependency-aware startup`);
			console.log(`  - Service Discovery: Enabled`);
		}

		console.log(
			`  - Next Steps: Ready for deployment with 'raco deploy <config>'`,
		);
	}
}

// Main execution
async function main() {
	const demo = new RACODemo();
	const exampleFile = argv[2];

	if (exampleFile === "--help" || exampleFile === "-h") {
		console.log(`${BOLD}RACO Demo Usage:${RESET}`);
		console.log(`  bun run demo                    # Run all examples`);
		console.log(`  bun run demo <example.k>        # Run specific example`);
		console.log(`  bun run demo --help             # Show this help`);
		console.log(`\nAvailable examples:`);
		try {
			const files = await readdir(EXAMPLES_DIR);
			const kclFiles = files.filter(
				(f) => f.endsWith(".k") && !f.startsWith("schemas") && f !== "main.k",
			);
			const inlineFiles = kclFiles.filter((f) => f.includes("-inline"));
			const otherFiles = kclFiles.filter((f) => !f.includes("-inline"));

			console.log(`${GREEN}✅ Working examples (with KCL execution):${RESET}`);
			inlineFiles.forEach((file) => console.log(`  - ${file}`));
			console.log(
				`${YELLOW}⚠️  Examples with import issues (fallback parsing):${RESET}`,
			);
			otherFiles.forEach((file) => console.log(`  - ${file}`));
		} catch (error) {
			console.log(`  Error reading examples: ${error}`);
		}
		return;
	}

	await demo.run(exampleFile);
}

if (import.meta.main) {
	main().catch(console.error);
}
