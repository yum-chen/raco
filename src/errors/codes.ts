/**
 * Standardized error codes for RACO
 */

import { ErrorSeverity, ErrorCategory, type ErrorCode } from "../types/core.js";

// Error code definitions
export const ERROR_CODES = {
	// Configuration errors (USER_ERROR)
	INVALID_CONFIG: {
		code: "RACO_E001",
		severity: ErrorSeverity.ERROR,
		category: ErrorCategory.USER_ERROR,
		retryable: false,
		message: "Invalid configuration provided",
	},
	SCHEMA_VALIDATION_FAILED: {
		code: "RACO_E002",
		severity: ErrorSeverity.ERROR,
		category: ErrorCategory.USER_ERROR,
		retryable: false,
		message: "Configuration failed schema validation",
	},
	MISSING_REQUIRED_FIELD: {
		code: "RACO_E003",
		severity: ErrorSeverity.ERROR,
		category: ErrorCategory.USER_ERROR,
		retryable: false,
		message: "Required field is missing",
	},

	// Runtime errors (RUNTIME_ERROR)
	RUNTIME_UNAVAILABLE: {
		code: "RACO_E101",
		severity: ErrorSeverity.ERROR,
		category: ErrorCategory.RUNTIME_ERROR,
		retryable: true,
		message: "Container runtime is unavailable",
	},
	CONTAINER_NOT_FOUND: {
		code: "RACO_E102",
		severity: ErrorSeverity.ERROR,
		category: ErrorCategory.RUNTIME_ERROR,
		retryable: false,
		message: "Container not found",
	},
	CONTAINER_ALREADY_EXISTS: {
		code: "RACO_E103",
		severity: ErrorSeverity.ERROR,
		category: ErrorCategory.RUNTIME_ERROR,
		retryable: false,
		message: "Container already exists",
	},
	CONTAINER_START_FAILED: {
		code: "RACO_E104",
		severity: ErrorSeverity.ERROR,
		category: ErrorCategory.RUNTIME_ERROR,
		retryable: true,
		message: "Failed to start container",
	},
	CONTAINER_STOP_FAILED: {
		code: "RACO_E105",
		severity: ErrorSeverity.ERROR,
		category: ErrorCategory.RUNTIME_ERROR,
		retryable: true,
		message: "Failed to stop container",
	},
	HEALTH_CHECK_FAILED: {
		code: "RACO_E106",
		severity: ErrorSeverity.WARN,
		category: ErrorCategory.RUNTIME_ERROR,
		retryable: true,
		message: "Container health check failed",
	},

	// System faults (SYSTEM_FAULT)
	INTERNAL_ERROR: {
		code: "RACO_E201",
		severity: ErrorSeverity.FATAL,
		category: ErrorCategory.SYSTEM_FAULT,
		retryable: false,
		message: "Internal system error",
	},
	RESOURCE_EXHAUSTED: {
		code: "RACO_E202",
		severity: ErrorSeverity.ERROR,
		category: ErrorCategory.SYSTEM_FAULT,
		retryable: true,
		message: "System resources exhausted",
	},
	NETWORK_ERROR: {
		code: "RACO_E203",
		severity: ErrorSeverity.ERROR,
		category: ErrorCategory.SYSTEM_FAULT,
		retryable: true,
		message: "Network communication error",
	},
	STORAGE_ERROR: {
		code: "RACO_E204",
		severity: ErrorSeverity.ERROR,
		category: ErrorCategory.SYSTEM_FAULT,
		retryable: true,
		message: "Storage operation failed",
	},

	// Fleet management errors
	DEPENDENCY_CYCLE: {
		code: "RACO_E301",
		severity: ErrorSeverity.ERROR,
		category: ErrorCategory.USER_ERROR,
		retryable: false,
		message: "Circular dependency detected in fleet",
	},
	DEPLOYMENT_FAILED: {
		code: "RACO_E302",
		severity: ErrorSeverity.ERROR,
		category: ErrorCategory.RUNTIME_ERROR,
		retryable: true,
		message: "Fleet deployment failed",
	},
	RECONCILIATION_FAILED: {
		code: "RACO_E303",
		severity: ErrorSeverity.WARN,
		category: ErrorCategory.RUNTIME_ERROR,
		retryable: true,
		message: "State reconciliation failed",
	},
} as const;

export type ErrorCodeKey = keyof typeof ERROR_CODES;
