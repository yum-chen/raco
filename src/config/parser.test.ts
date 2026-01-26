/**
 * Tests for KCL parser integration
 */

import { describe, test, expect, beforeAll } from "bun:test";
import fc from "fast-check";
import { KCLParser } from "./parser.js";
import { RACO_CORE_SCHEMA_VERSION } from "./schema.js";
import { RACOError } from "../errors/RACOError.js";

describe("KCL Parser", () => {
	let parser: KCLParser;

	beforeAll(() => {
		parser = new KCLParser();
	});

	test("should initialize successfully", async () => {
		await parser.initialize();
		// If we get here without throwing, initialization was successful
		expect(true).toBe(true);
	});

	test("should parse valid container configuration", async () => {
		const validConfig = JSON.stringify({
			version: RACO_CORE_SCHEMA_VERSION,
			kind: "Container",
			metadata: {
				name: "test-container",
			},
			spec: {
				name: "test-container",
				image: "nginx:latest",
				ports: [
					{
						containerPort: 80,
						protocol: "tcp",
					},
				],
				env: {
					NODE_ENV: "production",
				},
			},
		});

		const result = await parser.parseString(validConfig);

		expect(result.config.core.version).toBe(RACO_CORE_SCHEMA_VERSION);
		expect(result.config.core.kind).toBe("Container");
		expect(result.config.core.spec.name).toBe("test-container");
		expect(result.config.core.spec.image).toBe("nginx:latest");
		expect(result.warnings).toHaveLength(0);
		expect(result.metadata.schemaVersion).toBe(RACO_CORE_SCHEMA_VERSION);
	});

	test("should parse valid fleet configuration", async () => {
		const validFleetConfig = JSON.stringify({
			version: RACO_CORE_SCHEMA_VERSION,
			kind: "Fleet",
			metadata: {
				name: "test-fleet",
			},
			spec: {
				name: "test-fleet",
				containers: [
					{
						name: "web",
						image: "nginx:latest",
						ports: [
							{
								containerPort: 80,
							},
						],
					},
					{
						name: "db",
						image: "postgres:13",
						env: {
							POSTGRES_DB: "myapp",
						},
					},
				],
			},
		});

		const result = await parser.parseString(validFleetConfig);

		expect(result.config.core.version).toBe(RACO_CORE_SCHEMA_VERSION);
		expect(result.config.core.kind).toBe("Fleet");
		expect(result.config.core.spec.name).toBe("test-fleet");
		expect(result.config.core.spec.containers).toHaveLength(2);
		expect(result.warnings).toHaveLength(0);
	});

	test("should reject configuration with missing required fields", async () => {
		const invalidConfig = JSON.stringify({
			version: RACO_CORE_SCHEMA_VERSION,
			kind: "Container",
			spec: {
				// Missing required 'name' field
				image: "nginx:latest",
			},
		});

		await expect(parser.parseString(invalidConfig)).rejects.toThrow();
	});

	test("should reject configuration with invalid kind", async () => {
		const invalidConfig = JSON.stringify({
			version: RACO_CORE_SCHEMA_VERSION,
			kind: "InvalidKind",
			spec: {
				name: "test",
				image: "nginx:latest",
			},
		});

		await expect(parser.parseString(invalidConfig)).rejects.toThrow();
	});

	test("should validate port mappings", async () => {
		const configWithInvalidPort = JSON.stringify({
			version: RACO_CORE_SCHEMA_VERSION,
			kind: "Container",
			spec: {
				name: "test",
				image: "nginx:latest",
				ports: [
					{
						// Missing required containerPort
						protocol: "tcp",
					},
				],
			},
		});

		await expect(parser.parseString(configWithInvalidPort)).rejects.toThrow();
	});

	test("should validate volume mounts", async () => {
		const configWithInvalidVolume = JSON.stringify({
			version: RACO_CORE_SCHEMA_VERSION,
			kind: "Container",
			spec: {
				name: "test",
				image: "nginx:latest",
				volumes: [
					{
						type: "invalid-type",
						source: "/host/path",
						target: "/container/path",
					},
				],
			},
		});

		await expect(parser.parseString(configWithInvalidVolume)).rejects.toThrow();
	});

	// Property-based test for schema validation completeness
	test("Property 2: Schema Validation Completeness", async () => {
		// Feature: raco, Property 2: Schema Validation Completeness
		await fc.assert(
			fc.asyncProperty(
				// Generate arbitrary configuration objects that may be valid or invalid
				fc.oneof(
					// Valid configurations (should parse successfully)
					fc.record({
						version: fc.constant(RACO_CORE_SCHEMA_VERSION),
						kind: fc.constantFrom("Container", "Fleet"),
						metadata: fc.option(
							fc.record({
								name: fc.string({ minLength: 1, maxLength: 50 }),
								labels: fc.option(fc.dictionary(fc.string(), fc.string())),
							}),
						),
						spec: fc.oneof(
							// Valid Container spec
							fc.record({
								name: fc
									.string({ minLength: 1, maxLength: 50 })
									.filter((s) => /^[a-zA-Z0-9-_]+$/.test(s)),
								image: fc.oneof(
									fc.constant("nginx:latest"),
									fc.constant("postgres:13"),
									fc.constant("redis:alpine"),
								),
								ports: fc.option(
									fc.array(
										fc.record({
											containerPort: fc.integer({ min: 1, max: 65535 }),
											protocol: fc.constantFrom("tcp", "udp"),
										}),
										{ maxLength: 5 },
									),
								),
								env: fc.option(fc.dictionary(fc.string(), fc.string())),
								volumes: fc.option(
									fc.array(
										fc.record({
											type: fc.constantFrom("bind", "volume", "tmpfs"),
											source: fc.string({ minLength: 1 }),
											target: fc.string({ minLength: 1 }),
										}),
										{ maxLength: 3 },
									),
								),
							}),
							// Valid Fleet spec
							fc.record({
								name: fc
									.string({ minLength: 1, maxLength: 50 })
									.filter((s) => /^[a-zA-Z0-9-_]+$/.test(s)),
								containers: fc.array(
									fc.record({
										name: fc
											.string({ minLength: 1, maxLength: 50 })
											.filter((s) => /^[a-zA-Z0-9-_]+$/.test(s)),
										image: fc.oneof(
											fc.constant("nginx:latest"),
											fc.constant("postgres:13"),
										),
									}),
									{ minLength: 1, maxLength: 3 },
								),
							}),
						),
					}),
					// Invalid configurations (should fail validation with standardized errors)
					fc.oneof(
						// Missing version
						fc.record({
							kind: fc.constantFrom("Container", "Fleet"),
							spec: fc.record({
								name: fc.string(),
								image: fc.string(),
							}),
						}),
						// Missing kind
						fc.record({
							version: fc.constant(RACO_CORE_SCHEMA_VERSION),
							spec: fc.record({
								name: fc.string(),
								image: fc.string(),
							}),
						}),
						// Invalid kind
						fc.record({
							version: fc.constant(RACO_CORE_SCHEMA_VERSION),
							kind: fc.constantFrom("InvalidKind", "Unknown", "Service"),
							spec: fc.record({
								name: fc.string(),
								image: fc.string(),
							}),
						}),
						// Missing spec
						fc.record({
							version: fc.constant(RACO_CORE_SCHEMA_VERSION),
							kind: fc.constantFrom("Container", "Fleet"),
						}),
						// Container with missing required fields
						fc.record({
							version: fc.constant(RACO_CORE_SCHEMA_VERSION),
							kind: fc.constant("Container"),
							spec: fc.oneof(
								// Missing name
								fc.record({
									image: fc.string(),
								}),
								// Missing image
								fc.record({
									name: fc.string(),
								}),
								// Invalid port
								fc.record({
									name: fc.string(),
									image: fc.string(),
									ports: fc.array(
										fc.record({
											protocol: fc.string(),
											// Missing containerPort
										}),
									),
								}),
								// Invalid volume type
								fc.record({
									name: fc.string(),
									image: fc.string(),
									volumes: fc.array(
										fc.record({
											type: fc.constantFrom("invalid-type", "unknown"),
											source: fc.string(),
											target: fc.string(),
										}),
									),
								}),
							),
						}),
						// Fleet with invalid containers
						fc.record({
							version: fc.constant(RACO_CORE_SCHEMA_VERSION),
							kind: fc.constant("Fleet"),
							spec: fc.oneof(
								// Missing containers
								fc.record({
									name: fc.string(),
								}),
								// Empty containers array
								fc.record({
									name: fc.string(),
									containers: fc.constant([]),
								}),
								// Containers with missing fields
								fc.record({
									name: fc.string(),
									containers: fc.array(
										fc.record({
											// Missing name or image
											name: fc.option(fc.string()),
										}),
									),
								}),
							),
						}),
					),
				),
				async (configObject) => {
					try {
						// Convert to JSON string for parsing
						const configJson = JSON.stringify(configObject);

						// Attempt to parse the configuration
						const result = await parser.parseString(configJson);

						// If parsing succeeds, the configuration should be valid
						// Verify that the result has the expected structure
						const hasValidStructure =
							result.config &&
							result.config.core &&
							typeof result.config.core.version === "string" &&
							typeof result.config.core.kind === "string" &&
							result.config.core.spec &&
							result.warnings !== undefined &&
							Array.isArray(result.warnings) &&
							result.metadata &&
							typeof result.metadata.schemaVersion === "string" &&
							typeof result.metadata.correlationId === "string";

						return hasValidStructure;
					} catch (error) {
						// If parsing fails, it should be a RACOError with standardized error information
						if (error instanceof Error) {
							// Check if it's a RACOError (our standardized error)
							const isRACOError = error.name === "RACOError";

							// Check if the error message contains meaningful information
							const hasDescriptiveMessage =
								error.message && error.message.length > 0;

							// For schema validation errors, check if they contain path information
							const hasPathInfo =
								error.message.includes("path") ||
								error.message.includes("field") ||
								error.message.includes("spec") ||
								error.message.includes("version") ||
								error.message.includes("kind");

							// The error should be standardized and descriptive
							return isRACOError && hasDescriptiveMessage && hasPathInfo;
						}

						// Non-Error objects should not be thrown
						return false;
					}
				},
			),
			{ numRuns: 100 },
		);
	});
});
