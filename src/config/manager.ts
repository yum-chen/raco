/**
 * Configuration Manager for RACO
 * Provides high-level interface for configuration parsing, validation, and management
 */

import { KCLParser, type KCLParseOptions, type KCLParseResult } from "./parser.js";
import { RACOError } from "../errors/RACOError.js";
import { ERROR_CODES } from "../errors/codes.js";
import type {
  RACOConfiguration,
  RACOCoreSchema,
  RuntimeExtensionSchema,
  SchemaValidationResult,
} from "./schema.js";
import { RACO_CORE_SCHEMA_VERSION } from "./schema.js";
import { randomUUID } from "crypto";

export interface ConfigurationManagerOptions {
  strict?: boolean;
  validateSchema?: boolean;
  supportedRuntimes?: string[];
  workDir?: string;
}

export interface LoadConfigurationResult {
  configuration: RACOConfiguration;
  warnings: string[];
  metadata: {
    loadTime: number;
    schemaVersion: string;
    correlationId: string;
    source: string;
  };
}

export class ConfigurationManager {
  private parser: KCLParser;
  private options: ConfigurationManagerOptions;
  private correlationId: string;

  constructor(options: ConfigurationManagerOptions = {}) {
    this.parser = new KCLParser();
    this.options = {
      strict: false,
      validateSchema: true,
      supportedRuntimes: ["podman", "apple-container", "kubernetes"],
      ...options,
    };
    this.correlationId = randomUUID();
  }

  /**
   * Load and parse configuration from file
   */
  async loadFromFile(filePath: string): Promise<LoadConfigurationResult> {
    const startTime = Date.now();
    const correlationId = randomUUID();

    try {
      const parseOptions: KCLParseOptions = {
        strict: this.options.strict,
        validateSchema: this.options.validateSchema,
        includeLineNumbers: true,
        workDir: this.options.workDir,
      };

      const parseResult = await this.parser.parseFile(filePath, parseOptions);
      
      // Validate runtime extensions if present
      const validatedConfig = await this.validateRuntimeExtensions(parseResult.config);
      
      const loadTime = Date.now() - startTime;
      
      return {
        configuration: validatedConfig,
        warnings: parseResult.warnings.map(w => `${w.path}: ${w.message}`),
        metadata: {
          loadTime,
          schemaVersion: parseResult.metadata.schemaVersion,
          correlationId,
          source: filePath,
        },
      };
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
   * Load and parse configuration from string content
   */
  async loadFromString(content: string, source = "string"): Promise<LoadConfigurationResult> {
    const startTime = Date.now();
    const correlationId = randomUUID();

    try {
      const parseOptions: KCLParseOptions = {
        strict: this.options.strict,
        validateSchema: this.options.validateSchema,
        includeLineNumbers: true,
        workDir: this.options.workDir,
      };

      const parseResult = await this.parser.parseString(content, parseOptions);
      
      // Validate runtime extensions if present
      const validatedConfig = await this.validateRuntimeExtensions(parseResult.config);
      
      const loadTime = Date.now() - startTime;
      
      return {
        configuration: validatedConfig,
        warnings: parseResult.warnings.map(w => `${w.path}: ${w.message}`),
        metadata: {
          loadTime,
          schemaVersion: parseResult.metadata.schemaVersion,
          correlationId,
          source,
        },
      };
    } catch (error) {
      if (error instanceof RACOError) {
        throw error;
      }

      throw new RACOError(
        "INVALID_CONFIG",
        { 
          source,
          error: error instanceof Error ? error.message : String(error) 
        },
        correlationId,
      );
    }
  }

  /**
   * Validate configuration against current schema version
   */
  async validateConfiguration(config: RACOConfiguration): Promise<SchemaValidationResult> {
    const errors: any[] = [];

    // Check schema version compatibility
    if (config.core.version !== RACO_CORE_SCHEMA_VERSION) {
      errors.push({
        path: "core.version",
        message: `Schema version '${config.core.version}' may not be compatible with current version '${RACO_CORE_SCHEMA_VERSION}'`,
        severity: "warning",
      });
    }

    // Validate runtime extensions
    if (config.extensions) {
      for (const [index, extension] of config.extensions.entries()) {
        if (!this.options.supportedRuntimes?.includes(extension.runtime)) {
          errors.push({
            path: `extensions[${index}].runtime`,
            message: `Unsupported runtime: ${extension.runtime}`,
            severity: "error",
          });
        }
      }
    }

    return {
      valid: errors.filter(e => e.severity === "error").length === 0,
      errors,
    };
  }

  /**
   * Get supported schema version
   */
  getSupportedSchemaVersion(): string {
    return RACO_CORE_SCHEMA_VERSION;
  }

  /**
   * Get supported runtimes
   */
  getSupportedRuntimes(): string[] {
    return this.options.supportedRuntimes || [];
  }

  /**
   * Check if a runtime is supported
   */
  isRuntimeSupported(runtime: string): boolean {
    return this.options.supportedRuntimes?.includes(runtime) || false;
  }

  /**
   * Validate runtime extensions against supported runtimes
   */
  private async validateRuntimeExtensions(config: RACOConfiguration): Promise<RACOConfiguration> {
    if (!config.extensions || config.extensions.length === 0) {
      return config;
    }

    const validatedExtensions: RuntimeExtensionSchema[] = [];

    for (const extension of config.extensions) {
      if (!this.isRuntimeSupported(extension.runtime)) {
        throw new RACOError(
          "INVALID_CONFIG",
          {
            runtime: extension.runtime,
            supportedRuntimes: this.options.supportedRuntimes,
          },
          this.correlationId,
        );
      }

      validatedExtensions.push(extension);
    }

    return {
      ...config,
      extensions: validatedExtensions,
    };
  }
}

// Export a default configuration manager instance
export const configurationManager = new ConfigurationManager();