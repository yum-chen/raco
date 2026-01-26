/**
 * RACO error class with standardized error handling
 */

import { type ErrorCode } from "../types/core.js";
import { ERROR_CODES, type ErrorCodeKey } from "./codes.js";

export class RACOError extends Error {
	public readonly errorCode: ErrorCode;

	constructor(
		codeKey: ErrorCodeKey,
		context?: Record<string, any>,
		correlationId?: string,
		cause?: Error,
	) {
		const baseError = ERROR_CODES[codeKey];

		// Create detailed message with context
		let message = baseError.message;
		if (context) {
			const contextStr = Object.entries(context)
				.map(([key, value]) => `${key}=${JSON.stringify(value)}`)
				.join(", ");
			message += ` (${contextStr})`;
		}

		super(message, { cause });

		this.name = "RACOError";
		this.errorCode = {
			...baseError,
			context,
			correlationId: correlationId || this.generateCorrelationId(),
		};

		// Maintain proper stack trace
		if (Error.captureStackTrace) {
			Error.captureStackTrace(this, RACOError);
		}
	}

	private generateCorrelationId(): string {
		return `raco-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
	}

	/**
	 * Check if this error is retryable
	 */
	public isRetryable(): boolean {
		return this.errorCode.retryable;
	}

	/**
	 * Get the error severity
	 */
	public getSeverity() {
		return this.errorCode.severity;
	}

	/**
	 * Get the error category
	 */
	public getCategory() {
		return this.errorCode.category;
	}

	/**
	 * Get the correlation ID for tracking
	 */
	public getCorrelationId(): string {
		return this.errorCode.correlationId;
	}

	/**
	 * Convert to JSON for API responses
	 */
	public toJSON() {
		return {
			error: {
				code: this.errorCode.code,
				message: this.errorCode.message,
				severity: this.errorCode.severity,
				category: this.errorCode.category,
				retryable: this.errorCode.retryable,
				context: this.errorCode.context,
				correlationId: this.errorCode.correlationId,
				stack: this.stack,
			},
		};
	}

	/**
	 * Create a user-friendly error message
	 */
	public toUserMessage(): string {
		let message = this.errorCode.message;

		if (this.errorCode.context) {
			// Add relevant context for user
			const userContext = Object.entries(this.errorCode.context)
				.filter(([key]) => !key.startsWith("_")) // Filter internal context
				.map(([key, value]) => `${key}: ${value}`)
				.join(", ");

			if (userContext) {
				message += ` (${userContext})`;
			}
		}

		if (this.errorCode.retryable) {
			message += " - This operation can be retried.";
		}

		return message;
	}
}
