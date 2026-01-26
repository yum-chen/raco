/**
 * KCL parser integration for RACO configuration management
 * Uses @kcl-lang/wasm-lib via executeKCL for proper KCL parsing
 */

import { RACOError } from "../errors/RACOError.js";
import { executeKCL } from "./kcl-executor.js";
import type {
	RACOConfiguration,
	RACOCoreSchema,
	SchemaValidationResult,
	SchemaValidationError,
} from "./schema.js";
import { RACO_CORE_SCHEMA_VERSION } from "./schema.js";
import { randomUUID } from "crypto";
import * as yaml from "js-yaml";

export interface KCLParseOptions {
	strict?: boolean;
	validateSchema?: boolean;
	includeLineNumbers?: boolean;
	workDir?: string;
	externalPackages?: string[];
}

export interface KCLParseResult {
	config: RACOConfiguration;
	warnings: SchemaValidationError[];
	metadata: {
		parseTime: number;
		schemaVersion: string;
		correlationId: string;
	};
}

export class KCLParser {
	private correlationId: string;

	constructor() {
		this.correlationId = randomUUID();
	}

	/**
	 * Parse KCL configuration file using @kcl-lang/wasm-lib
	 */
	async parseFile(
		filePath: string,
		options: KCLParseOptions = {},
	): Promise<KCLParseResult> {
		const startTime = Date.now();
		const correlationId = randomUUID();

		try {
			// Execute KCL file using the proper KCL tooling
			const kclOutput = await executeKCL(filePath);

			// Parse the KCL output (which is YAML)
			return await this.parseKCLOutput(
				kclOutput,
				options,
				startTime,
				correlationId,
			);
		} catch (error) {
			if (error instanceof RACOError) {
				throw error;
			}

			throw new RACOError(
				"INVALID_CONFIG",
				{
					filePath,
					error: error instanceof Error ? error.message : String(error),
				},
				correlationId,
			);
		}
	}

	/**
	 * Parse KCL configuration from string content (assumes it's already KCL output)
	 */
	async parseString(
		content: string,
		options: KCLParseOptions = {},
	): Promise<KCLParseResult> {
		const startTime = Date.now();
		const correlationId = randomUUID();

		try {
			// Try to parse as JSON first (for direct config objects)
			let parsedConfig: any;
			try {
				parsedConfig = JSON.parse(content);
			} catch (jsonError) {
				// If not JSON, assume it's KCL output and parse as YAML
				return await this.parseKCLOutput(
					content,
					options,
					startTime,
					correlationId,
				);
			}

			// If it was JSON, validate and return
			return await this.validateAndReturn(
				parsedConfig,
				options,
				startTime,
				correlationId,
			);
		} catch (error) {
			if (error instanceof RACOError) {
				throw error;
			}

			throw new RACOError(
				"INTERNAL_ERROR",
				{
					error: error instanceof Error ? error.message : String(error),
					correlationId,
				},
				correlationId,
			);
		}
	}

	/**
	 * Parse KCL output (YAML format) and extract the config
	 */
	private async parseKCLOutput(
		kclOutput: string,
		options: KCLParseOptions,
		startTime: number,
		correlationId: string,
	): Promise<KCLParseResult> {
		try {
			// Parse the YAML output from KCL
			const yamlData = yaml.load(kclOutput) as any;

			// Extract the config object (KCL outputs usually have a 'config' key)
			let configObject: any;
			if (yamlData && yamlData.config) {
				configObject = yamlData.config;
			} else if (yamlData && (yamlData.version || yamlData.kind)) {
				// Direct config object
				configObject = yamlData;
			} else {
				throw new Error("No valid RACO configuration found in KCL output");
			}

			return await this.validateAndReturn(
				configObject,
				options,
				startTime,
				correlationId,
			);
		} catch (error) {
			throw new RACOError(
				"INVALID_CONFIG",
				{
					error: error instanceof Error ? error.message : String(error),
					kclOutput:
						kclOutput.substring(0, 500) + (kclOutput.length > 500 ? "..." : ""),
				},
				correlationId,
			);
		}
	}

	/**
	 * Validate configuration and return result
	 */
	private async validateAndReturn(
		configObject: any,
		options: KCLParseOptions,
		startTime: number,
		correlationId: string,
	): Promise<KCLParseResult> {
		const warnings: SchemaValidationError[] = [];

		// Validate the parsed configuration structure
		if (options.validateSchema !== false) {
			const validationResult = this.validateCoreSchema(configObject);
			if (!validationResult.valid) {
				throw new RACOError(
					"SCHEMA_VALIDATION_FAILED",
					{
						errors: validationResult.errors,
						correlationId,
					},
					correlationId,
				);
			}

			// Add any validation warnings
			warnings.push(
				...validationResult.errors.filter((e) => e.severity === "warning"),
			);
		}

		// Construct the final configuration
		const config: RACOConfiguration = {
			core: configObject as RACOCoreSchema,
			extensions: [], // Extensions will be handled separately
		};

		const parseTime = Date.now() - startTime;

		return {
			config,
			warnings,
			metadata: {
				parseTime,
				schemaVersion: RACO_CORE_SCHEMA_VERSION,
				correlationId,
			},
		};
	}

	/**
	 * Validate configuration against RACO core schema
	 */
	private validateCoreSchema(config: any): SchemaValidationResult {
		const errors: SchemaValidationError[] = [];

		// Check required top-level fields
		if (!config.version) {
			errors.push({
				path: "version",
				message: "Missing required field 'version'",
				severity: "error",
			});
		}

		if (!config.kind) {
			errors.push({
				path: "kind",
				message: "Missing required field 'kind'",
				severity: "error",
			});
		} else if (!["Container", "Fleet"].includes(config.kind)) {
			errors.push({
				path: "kind",
				message: "Field 'kind' must be either 'Container' or 'Fleet'",
				severity: "error",
			});
		}

		if (!config.spec) {
			errors.push({
				path: "spec",
				message: "Missing required field 'spec'",
				severity: "error",
			});
		}

		// Validate version compatibility
		if (config.version && config.version !== RACO_CORE_SCHEMA_VERSION) {
			errors.push({
				path: "version",
				message: `Schema version '${config.version}' may not be compatible with current version '${RACO_CORE_SCHEMA_VERSION}'`,
				severity: "warning",
			});
		}

		// Validate spec based on kind
		if (config.spec && config.kind) {
			if (config.kind === "Container") {
				this.validateContainerSpec(config.spec, "spec", errors);
			} else if (config.kind === "Fleet") {
				this.validateFleetSpec(config.spec, "spec", errors);
			}
		}

		return {
			valid: errors.filter((e) => e.severity === "error").length === 0,
			errors,
		};
	}

	/**
	 * Validate container specification
	 */
	private validateContainerSpec(
		spec: any,
		path: string,
		errors: SchemaValidationError[],
	): void {
		if (!spec.name) {
			errors.push({
				path: `${path}.name`,
				message: "Missing required field 'name'",
				severity: "error",
			});
		}

		if (!spec.image) {
			errors.push({
				path: `${path}.image`,
				message: "Missing required field 'image'",
				severity: "error",
			});
		}

		// Validate ports if present
		if (spec.ports && Array.isArray(spec.ports)) {
			spec.ports.forEach((port: any, index: number) => {
				if (!port.containerPort || typeof port.containerPort !== "number") {
					errors.push({
						path: `${path}.ports[${index}].containerPort`,
						message: "Missing or invalid 'containerPort'",
						severity: "error",
					});
				}
			});
		}

		// Validate volumes if present
		if (spec.volumes && Array.isArray(spec.volumes)) {
			spec.volumes.forEach((volume: any, index: number) => {
				if (
					!volume.type ||
					!["bind", "volume", "tmpfs", "configMap", "secret"].includes(
						volume.type,
					)
				) {
					errors.push({
						path: `${path}.volumes[${index}].type`,
						message: "Invalid or missing volume type",
						severity: "error",
					});
				}
				if (!volume.source) {
					errors.push({
						path: `${path}.volumes[${index}].source`,
						message: "Missing required field 'source'",
						severity: "error",
					});
				}
				if (!volume.target) {
					errors.push({
						path: `${path}.volumes[${index}].target`,
						message: "Missing required field 'target'",
						severity: "error",
					});
				}
			});
		}
	}

	/**
	 * Validate fleet specification
	 */
	private validateFleetSpec(
		spec: any,
		path: string,
		errors: SchemaValidationError[],
	): void {
		if (!spec.name) {
			errors.push({
				path: `${path}.name`,
				message: "Missing required field 'name'",
				severity: "error",
			});
		}

		if (
			!spec.containers ||
			!Array.isArray(spec.containers) ||
			spec.containers.length === 0
		) {
			errors.push({
				path: `${path}.containers`,
				message: "Fleet must contain at least one container",
				severity: "error",
			});
		} else {
			spec.containers.forEach((container: any, index: number) => {
				this.validateContainerSpec(
					container,
					`${path}.containers[${index}]`,
					errors,
				);
			});
		}
	}
}

// Export a default parser instance
export const kclParser = new KCLParser();
