#!/usr/bin/env bun

/**
 * Demo script showing KCL external file functionality
 */

import {
	kclFileManager,
	configurationManager,
	configurationPrinter,
} from "../src/config/index.js";

async function main() {
	console.log("🚀 RACO KCL External Files Demo\n");

	try {
		// 1. Load and display schema files
		console.log("📋 Loading KCL Schema Files:");
		console.log("─".repeat(50));

		const coreSchema = await kclFileManager.loadCoreSchema();
		console.log(`✅ Core schema loaded (${coreSchema.length} characters)`);

		const extensionSchema = await kclFileManager.loadExtensionSchema();
		console.log(
			`✅ Extension schema loaded (${extensionSchema.length} characters)`,
		);

		// 2. Find all KCL example files
		console.log("\n📁 Finding KCL Example Files:");
		console.log("─".repeat(50));

		const exampleFiles = await kclFileManager.findKCLFiles("examples");
		console.log(`Found ${exampleFiles.length} KCL files:`);
		for (const file of exampleFiles) {
			console.log(`  • ${file}`);
		}

		// 3. Parse and analyze an example file
		console.log("\n🔍 Analyzing Example Configuration:");
		console.log("─".repeat(50));

		if (exampleFiles.length > 0) {
			const exampleFile = exampleFiles[0];
			const fileInfo = await kclFileManager.parseKCLFile(exampleFile);

			console.log(`File: ${exampleFile}`);
			console.log(`Imports: ${fileInfo.imports.join(", ")}`);
			console.log(`Schemas defined: ${fileInfo.schemas.length}`);
			console.log(`Content preview: ${fileInfo.content.substring(0, 200)}...`);

			// Validate the file
			const validation = await kclFileManager.validateKCLFile(exampleFile);
			console.log(
				`Validation: ${validation.valid ? "✅ Valid" : "❌ Invalid"}`,
			);
			if (!validation.valid) {
				console.log(`Errors: ${validation.errors.join(", ")}`);
			}
		}

		// 4. Demonstrate configuration loading (using JSON for now)
		console.log("\n⚙️  Configuration Management Demo:");
		console.log("─".repeat(50));

		const sampleConfig = {
			version: "v1.0.0",
			kind: "Container",
			metadata: {
				name: "demo-container",
			},
			spec: {
				name: "demo-container",
				image: "nginx:latest",
				ports: [
					{
						containerPort: 80,
						protocol: "tcp",
					},
				],
				env: {
					DEMO: "true",
				},
			},
		};

		const result = await configurationManager.loadFromString(
			JSON.stringify(sampleConfig),
		);
		console.log(`✅ Configuration loaded successfully`);
		console.log(`   Schema version: ${result.metadata.schemaVersion}`);
		console.log(`   Load time: ${result.metadata.loadTime}ms`);
		console.log(`   Warnings: ${result.warnings.length}`);

		// 5. Pretty-print in different formats
		console.log("\n🎨 Pretty-Printing Demo:");
		console.log("─".repeat(50));

		const printer = configurationPrinter;

		console.log("KCL Format:");
		const kclOutput = printer.print(result.configuration, {
			format: "kcl",
			includeComments: true,
		});
		console.log(kclOutput.substring(0, 300) + "...\n");

		console.log("YAML Format:");
		const yamlOutput = printer.print(result.configuration, { format: "yaml" });
		console.log(yamlOutput.substring(0, 200) + "...\n");

		// 6. Cache statistics
		console.log("📊 Cache Statistics:");
		console.log("─".repeat(50));

		const cacheStats = kclFileManager.getCacheStats();
		console.log(`Cache size: ${cacheStats.size} entries`);
		console.log(
			`Cached files: ${cacheStats.keys.map((k) => k.split("/").pop()).join(", ")}`,
		);

		console.log("\n✨ Demo completed successfully!");
	} catch (error) {
		console.error("❌ Demo failed:", error);
		process.exit(1);
	}
}

// Run the demo
main().catch(console.error);
