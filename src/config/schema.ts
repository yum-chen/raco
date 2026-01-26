/**
 * RACO Core Schema definitions for KCL configuration validation
 * Separates core RACO schema from runtime-specific extensions
 */

import type { ContainerSpec, FleetSpec, NetworkSpec, VolumeSpec, PolicySpec } from "../types/core.js";

// Schema version for backward compatibility
export const RACO_CORE_SCHEMA_VERSION = "v1.0.0";

// Core schema interface that KCL configurations must conform to
export interface RACOCoreSchema {
  version: string;
  kind: "Container" | "Fleet";
  metadata?: {
    name: string;
    namespace?: string;
    labels?: Record<string, string>;
    annotations?: Record<string, string>;
  };
  spec: ContainerSpec | FleetSpec;
}

// Runtime extension schema interface for runtime-specific features
export interface RuntimeExtensionSchema {
  runtime: string;
  version: string;
  extensions: Record<string, any>;
}

// Combined configuration that includes both core and runtime extensions
export interface RACOConfiguration {
  core: RACOCoreSchema;
  extensions?: RuntimeExtensionSchema[];
}

// Schema validation result
export interface SchemaValidationResult {
  valid: boolean;
  errors: SchemaValidationError[];
}

export interface SchemaValidationError {
  path: string;
  message: string;
  lineNumber?: number;
  columnNumber?: number;
  severity: "error" | "warning";
}

// KCL schema file paths
export const KCL_CORE_SCHEMA_PATH = "src/config/schemas/core.k";
export const KCL_RUNTIME_EXTENSION_SCHEMA_PATH = "src/config/schemas/extensions.k";

/**
 * Load KCL schema from external file
 */
export async function loadKCLSchema(schemaPath: string): Promise<string> {
  try {
    const file = Bun.file(schemaPath);
    return await file.text();
  } catch (error) {
    throw new Error(`Failed to load KCL schema from ${schemaPath}: ${error}`);
  }
}

/**
 * Load core RACO schema
 */
export async function loadCoreSchema(): Promise<string> {
  return loadKCLSchema(KCL_CORE_SCHEMA_PATH);
}

/**
 * Load runtime extension schema
 */
export async function loadExtensionSchema(): Promise<string> {
  return loadKCLSchema(KCL_RUNTIME_EXTENSION_SCHEMA_PATH);
}