/**
 * Tests for RACOError class
 */

import { describe, test, expect } from "bun:test";
import fc from "fast-check";
import { RACOError } from "./RACOError.js";
import { ErrorSeverity, ErrorCategory } from "../types/core.js";

describe("RACOError", () => {
	test("should create error with basic properties", () => {
		const error = new RACOError("INVALID_CONFIG");

		expect(error).toBeInstanceOf(Error);
		expect(error).toBeInstanceOf(RACOError);
		expect(error.name).toBe("RACOError");
		expect(error.errorCode.code).toBe("RACO_E001");
		expect(error.errorCode.severity).toBe(ErrorSeverity.ERROR);
		expect(error.errorCode.category).toBe(ErrorCategory.USER_ERROR);
		expect(error.errorCode.retryable).toBe(false);
		expect(error.errorCode.correlationId).toMatch(/^raco-\d+-[a-z0-9]+$/);
	});

	test("should create error with context", () => {
		const context = { field: "name", value: "invalid-name" };
		const error = new RACOError("INVALID_CONFIG", context);

		expect(error.errorCode.context).toEqual(context);
		expect(error.message).toContain('field="name"');
		expect(error.message).toContain('value="invalid-name"');
	});

	test("should create error with custom correlation ID", () => {
		const correlationId = "custom-correlation-id";
		const error = new RACOError("INVALID_CONFIG", undefined, correlationId);

		expect(error.errorCode.correlationId).toBe(correlationId);
	});

	test("should handle cause error", () => {
		const cause = new Error("Original error");
		const error = new RACOError("INTERNAL_ERROR", undefined, undefined, cause);

		expect(error.cause).toBe(cause);
	});

	test("should provide utility methods", () => {
		const error = new RACOError("RUNTIME_UNAVAILABLE");

		expect(error.isRetryable()).toBe(true);
		expect(error.getSeverity()).toBe(ErrorSeverity.ERROR);
		expect(error.getCategory()).toBe(ErrorCategory.RUNTIME_ERROR);
		expect(error.getCorrelationId()).toMatch(/^raco-\d+-[a-z0-9]+$/);
	});

	test("should convert to JSON", () => {
		const context = { runtime: "podman" };
		const error = new RACOError("RUNTIME_UNAVAILABLE", context);
		const json = error.toJSON();

		expect(json.error.code).toBe("RACO_E101");
		expect(json.error.message).toBe("Container runtime is unavailable");
		expect(json.error.context).toEqual(context);
		expect(json.error.stack).toBeDefined();
	});

	test("should create user-friendly message", () => {
		const context = { runtime: "podman", _internal: "hidden" };
		const error = new RACOError("RUNTIME_UNAVAILABLE", context);
		const userMessage = error.toUserMessage();

		expect(userMessage).toContain("Container runtime is unavailable");
		expect(userMessage).toContain("runtime: podman");
		expect(userMessage).not.toContain("_internal");
		expect(userMessage).toContain("This operation can be retried");
	});

	// Property-based test for error consistency
	test("Property 16: Error Classification Consistency", () => {
		// Feature: raco, Property 16: Error Classification Consistency
		fc.assert(
			fc.property(
				fc.constantFrom(
					"INVALID_CONFIG",
					"RUNTIME_UNAVAILABLE",
					"INTERNAL_ERROR",
					"CONTAINER_NOT_FOUND",
					"DEPLOYMENT_FAILED",
				),
				fc.option(fc.dictionary(fc.string(), fc.anything())),
				fc.option(fc.string()),
				(errorKey, context, correlationId) => {
					const error = new RACOError(
						errorKey as any,
						context || undefined,
						correlationId || undefined,
					);

					// Error should have consistent classification
					expect(error.errorCode.code).toMatch(/^RACO_E\d+$/);
					expect(Object.values(ErrorSeverity)).toContain(
						error.errorCode.severity,
					);
					expect(Object.values(ErrorCategory)).toContain(
						error.errorCode.category,
					);
					expect(typeof error.errorCode.retryable).toBe("boolean");
					expect(error.errorCode.correlationId).toBeTruthy();

					// JSON serialization should be consistent
					const json = error.toJSON();
					expect(json.error.code).toBe(error.errorCode.code);
					expect(json.error.severity).toBe(error.errorCode.severity);
					expect(json.error.category).toBe(error.errorCode.category);

					return true;
				},
			),
			{ numRuns: 100 },
		);
	});
});
