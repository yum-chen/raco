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

	// Runtime adapter errors
	RUNTIME_ADAPTER_NOT_FOUND: {
		code: "RACO_E107",
		severity: ErrorSeverity.ERROR,
		category: ErrorCategory.USER_ERROR,
		retryable: false,
		message: "Runtime adapter not found",
	},
	RUNTIME_ADAPTER_INVALID_INTERFACE: {
		code: "RACO_E108",
		severity: ErrorSeverity.ERROR,
		category: ErrorCategory.USER_ERROR,
		retryable: false,
		message: "Runtime adapter does not implement required interface",
	},
	RUNTIME_ADAPTER_INVALID_CAPABILITIES: {
		code: "RACO_E109",
		severity: ErrorSeverity.ERROR,
		category: ErrorCategory.USER_ERROR,
		retryable: false,
		message: "Runtime adapter capabilities are invalid",
	},
	RUNTIME_ADAPTER_HEALTH_CHECK_FAILED: {
		code: "RACO_E110",
		severity: ErrorSeverity.ERROR,
		category: ErrorCategory.RUNTIME_ERROR,
		retryable: true,
		message: "Runtime adapter health check failed",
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

	// Generic runtime error
	RUNTIME_ERROR: {
		code: "RACO_E111",
		severity: ErrorSeverity.ERROR,
		category: ErrorCategory.RUNTIME_ERROR,
		retryable: true,
		message: "Runtime operation failed",
	},
} as const;

export type ErrorCodeKey = keyof typeof ERROR_CODES;

/**
 * Create an ErrorCode instance from a predefined error code
 */
export function createErrorCode(
	key: ErrorCodeKey,
	customMessage?: string,
	context?: Record<string, any>,
	correlationId?: string,
): ErrorCode {
	const errorDef = ERROR_CODES[key];
	return {
		...errorDef,
		message: customMessage || errorDef.message,
		context,
		correlationId: correlationId || generateCorrelationId(),
	};
}

/**
 * Generate a correlation ID for error tracking
 */
function generateCorrelationId(): string {
	return `raco-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
}

/**
 * Convenience object for accessing error codes
 */
export const ErrorCodes = {
	INVALID_CONFIG: createErrorCode.bind(null, "INVALID_CONFIG"),
	SCHEMA_VALIDATION_FAILED: createErrorCode.bind(
		null,
		"SCHEMA_VALIDATION_FAILED",
	),
	MISSING_REQUIRED_FIELD: createErrorCode.bind(null, "MISSING_REQUIRED_FIELD"),
	RUNTIME_UNAVAILABLE: createErrorCode.bind(null, "RUNTIME_UNAVAILABLE"),
	CONTAINER_NOT_FOUND: createErrorCode.bind(null, "CONTAINER_NOT_FOUND"),
	CONTAINER_ALREADY_EXISTS: createErrorCode.bind(
		null,
		"CONTAINER_ALREADY_EXISTS",
	),
	CONTAINER_START_FAILED: createErrorCode.bind(null, "CONTAINER_START_FAILED"),
	CONTAINER_STOP_FAILED: createErrorCode.bind(null, "CONTAINER_STOP_FAILED"),
	HEALTH_CHECK_FAILED: createErrorCode.bind(null, "HEALTH_CHECK_FAILED"),
	RUNTIME_ADAPTER_NOT_FOUND: createErrorCode.bind(
		null,
		"RUNTIME_ADAPTER_NOT_FOUND",
	),
	RUNTIME_ADAPTER_INVALID_INTERFACE: createErrorCode.bind(
		null,
		"RUNTIME_ADAPTER_INVALID_INTERFACE",
	),
	RUNTIME_ADAPTER_INVALID_CAPABILITIES: createErrorCode.bind(
		null,
		"RUNTIME_ADAPTER_INVALID_CAPABILITIES",
	),
	RUNTIME_ADAPTER_HEALTH_CHECK_FAILED: createErrorCode.bind(
		null,
		"RUNTIME_ADAPTER_HEALTH_CHECK_FAILED",
	),
	INTERNAL_ERROR: createErrorCode.bind(null, "INTERNAL_ERROR"),
	RESOURCE_EXHAUSTED: createErrorCode.bind(null, "RESOURCE_EXHAUSTED"),
	NETWORK_ERROR: createErrorCode.bind(null, "NETWORK_ERROR"),
	STORAGE_ERROR: createErrorCode.bind(null, "STORAGE_ERROR"),
	DEPENDENCY_CYCLE: createErrorCode.bind(null, "DEPENDENCY_CYCLE"),
	DEPLOYMENT_FAILED: createErrorCode.bind(null, "DEPLOYMENT_FAILED"),
	RECONCILIATION_FAILED: createErrorCode.bind(null, "RECONCILIATION_FAILED"),
	RUNTIME_ERROR: createErrorCode.bind(null, "RUNTIME_ERROR"),
} as const;
