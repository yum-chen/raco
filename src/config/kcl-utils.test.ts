/**
 * Tests for KCL utilities
 */

import { describe, test, expect, beforeAll } from "bun:test";
import { KCLFileManager } from "./kcl-utils.js";
import { join } from "path";

describe("KCL File Manager", () => {
	let fileManager: KCLFileManager;

	beforeAll(() => {
		fileManager = new KCLFileManager();
	});

	test("should load core schema from external file", async () => {
		const schema = await fileManager.loadCoreSchema();

		expect(schema).toContain("schema RACOConfiguration");
		expect(schema).toContain("schema ContainerSpec");
		expect(schema).toContain("schema FleetSpec");
		expect(schema).toContain('version: str = "v1.0.0"');
	});

	test("should load extension schema from external file", async () => {
		const schema = await fileManager.loadExtensionSchema();

		expect(schema).toContain("schema RuntimeExtension");
		expect(schema).toContain("schema PodmanExtensions");
		expect(schema).toContain("schema KubernetesExtensions");
	});

	test("should cache loaded schemas", async () => {
		// Clear cache first
		fileManager.clearCache();

		const stats1 = fileManager.getCacheStats();
		expect(stats1.size).toBe(0);

		// Load schema
		await fileManager.loadCoreSchema();

		const stats2 = fileManager.getCacheStats();
		expect(stats2.size).toBe(1);
		expect(stats2.keys[0]).toContain("core.k");
	});

	test("should parse KCL file and extract metadata", async () => {
		const fileInfo = await fileManager.parseKCLFile(
			"examples/container-simple.k",
		);

		expect(fileInfo.path).toContain("container-simple.k");
		expect(fileInfo.content).toContain("nginx-web");
		expect(fileInfo.imports).toContain(".schemas.core"); // Updated to match new import format
		expect(fileInfo.schemas).toHaveLength(0); // This file doesn't define schemas, just uses them
	});

	test("should extract imports from KCL content", async () => {
		const fileInfo = await fileManager.parseKCLFile(
			"examples/container-with-extensions.k",
		);

		expect(fileInfo.imports).toContain(".schemas.core"); // Updated to match new import format
		expect(fileInfo.imports).toContain(".schemas.extensions"); // Updated to match new import format
	});

	test("should extract schema definitions", async () => {
		const fileInfo = await fileManager.parseKCLFile(
			"src/config/schemas/core.k",
		);

		expect(fileInfo.schemas).toContain("RACOConfiguration");
		expect(fileInfo.schemas).toContain("ContainerSpec");
		expect(fileInfo.schemas).toContain("FleetSpec");
		expect(fileInfo.schemas).toContain("PortMapping");
	});

	test("should validate KCL file syntax", async () => {
		const validation = await fileManager.validateKCLFile(
			"examples/container-simple.k",
		);

		expect(validation.valid).toBe(true);
		expect(validation.errors).toHaveLength(0);
	});

	test("should find KCL files in directory", async () => {
		const files = await fileManager.findKCLFiles("examples");

		expect(files.length).toBeGreaterThan(0);
		expect(files.some((f) => f.includes("container-simple.k"))).toBe(true);
		expect(files.some((f) => f.includes("fleet-webapp.k"))).toBe(true);
	});

	test("should handle missing files gracefully", async () => {
		await expect(fileManager.parseKCLFile("nonexistent.k")).rejects.toThrow();
	});

	test("should clear cache", async () => {
		// Load some schemas
		await fileManager.loadCoreSchema();
		await fileManager.loadExtensionSchema();

		const stats1 = fileManager.getCacheStats();
		expect(stats1.size).toBeGreaterThan(0);

		// Clear cache
		fileManager.clearCache();

		const stats2 = fileManager.getCacheStats();
		expect(stats2.size).toBe(0);
	});
});
