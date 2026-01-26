/**
 * KCL parser integration for RACO configuration management
 * Integrates @kcl-lang/wasm-lib for configuration parsing and validation
 */

import { RACOError } from "../errors/RACOError.js";
import { ERROR_CODES } from "../errors/codes.js";
import type {
  RACOConfiguration,
  RACOCoreSchema,
  SchemaValidationResult,
  SchemaValidationError,
} from "./schema.js";
import { loadCoreSchema } from "./schema.js";
import { randomUUID } from "crypto";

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
   * Initialize the KCL parser (simplified implementation)
   */
  async initialize(): Promise<void> {
    // For now, we'll use a simplified approach without KCL WASM
    // This can be enhanced later with full KCL integration
  }

  /**
   * Parse KCL configuration file with schema validation
   */
  async parseFile(
    filePath: string,
    options: KCLParseOptions = {}
  ): Promise<KCLParseResult> {
    await this.initialize();

    const startTime = Date.now();
    const correlationId = randomUUID();

    try {
      // Read the configuration file
      const configContent = await Bun.file(filePath).text();
      return await this.parseString(configContent, {
        ...options,
        workDir: options.workDir || filePath.split('/').slice(0, -1).join('/'),
      });
    } catch (error) {
      if (error instanceof RACOError) {
        throw error;
      }

      throw new RACOError(
        "INVALID_CONFIG",
        { 
          filePath,
          error: error instanceof Error ? error.message : String(error) 
        },
        correlationId,
      );
    }
  }

  /**
   * Parse KCL configuration from string content
   * For now, this expects JSON/YAML format that matches our schema
   */
  async parseString(
    content: string,
    options: KCLParseOptions = {}
  ): Promise<KCLParseResult> {
    await this.initialize();

    const startTime = Date.now();
    const correlationId = randomUUID();
    const warnings: SchemaValidationError[] = [];

    try {
      // Parse as JSON first (simplified approach)
      let parsedConfig: any;
      try {
        // Try to parse as JSON
        parsedConfig = JSON.parse(content);
      } catch (jsonError) {
        // If JSON parsing fails, try to parse as KCL-like format
        parsedConfig = this.parseKCLFormat(content);
      }

      // Validate the parsed configuration structure
      const validationResult = this.validateCoreSchema(parsedConfig);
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
      warnings.push(...validationResult.errors.filter(e => e.severity === "warning"));

      // Construct the final configuration
      const config: RACOConfiguration = {
        core: parsedConfig as RACOCoreSchema,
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
    } catch (error) {
      if (error instanceof RACOError) {
        throw error;
      }

      throw new RACOError(
        "INTERNAL_ERROR",
        { 
          error: error instanceof Error ? error.message : String(error),
          correlationId 
        },
        correlationId,
      );
    }
  }

  /**
   * Parse simple KCL-like format (key = value)
   */
  private parseKCLFormat(content: string): any {
    const result: any = {};
    const lines = content.split('\n');
    
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      
      // Simple key = value parsing
      const match = trimmed.match(/^(\w+)\s*=\s*(.+)$/);
      if (match) {
        const [, key, value] = match;
        result[key] = this.parseValue(value.trim());
      }
      
      // Handle nested objects (simplified)
      const objMatch = trimmed.match(/^(\w+)\s*=\s*\{$/);
      if (objMatch) {
        // This would need more complex parsing for real KCL
        // For now, we'll keep it simple
      }
    }
    
    return result;
  }

  /**
   * Parse a value from KCL format
   */
  private parseValue(value: string): any {
    // Remove quotes
    if ((value.startsWith('"') && value.endsWith('"')) || 
        (value.startsWith("'") && value.endsWith("'"))) {
      return value.slice(1, -1);
    }
    
    // Parse numbers
    if (/^\d+$/.test(value)) {
      return parseInt(value, 10);
    }
    
    if (/^\d+\.\d+$/.test(value)) {
      return parseFloat(value);
    }
    
    // Parse booleans
    if (value === 'true' || value === 'True') return true;
    if (value === 'false' || value === 'False') return false;
    
    // Parse arrays (simplified)
    if (value.startsWith('[') && value.endsWith(']')) {
      const items = value.slice(1, -1).split(',').map(item => this.parseValue(item.trim()));
      return items;
    }
    
    // Parse objects (simplified)
    if (value.startsWith('{') && value.endsWith('}')) {
      try {
        return JSON.parse(value);
      } catch {
        return {};
      }
    }
    
    return value;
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
      valid: errors.filter(e => e.severity === "error").length === 0,
      errors,
    };
  }

  /**
   * Validate container specification
   */
  private validateContainerSpec(spec: any, path: string, errors: SchemaValidationError[]): void {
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
        if (!volume.type || !["bind", "volume", "tmpfs", "configMap", "secret"].includes(volume.type)) {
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
  private validateFleetSpec(spec: any, path: string, errors: SchemaValidationError[]): void {
    if (!spec.name) {
      errors.push({
        path: `${path}.name`,
        message: "Missing required field 'name'",
        severity: "error",
      });
    }

    if (!spec.containers || !Array.isArray(spec.containers) || spec.containers.length === 0) {
      errors.push({
        path: `${path}.containers`,
        message: "Fleet must contain at least one container",
        severity: "error",
      });
    } else {
      spec.containers.forEach((container: any, index: number) => {
        this.validateContainerSpec(container, `${path}.containers[${index}]`, errors);
      });
    }
  }
}

// Export a default parser instance
export const kclParser = new KCLParser();