/**
 * RACO (Runtime-Agnostic Container Orchestrator)
 * Main entry point
 */

// Export all types
export * from "./types/index.js";

// Export error handling
export * from "./errors/index.js";

// Export runtime system
export * from "./runtime/index.js";

// Version information
export const VERSION = "0.1.0";
export const NAME = "RACO";
export const DESCRIPTION = "Runtime-Agnostic Container Orchestrator";

// Library metadata
export const LIBRARY_INFO = {
	name: NAME,
	version: VERSION,
	description: DESCRIPTION,
	author: "RACO Team",
	license: "MIT",
} as const;
