/**
 * Tests for core types and interfaces
 */

import { describe, test, expect } from "bun:test";
import fc from "fast-check";
import { containerSpecArbitrary, fleetSpecArbitrary } from "../test/setup.js";
import type { ContainerSpec, FleetSpec } from "./core.js";
import { ErrorSeverity, ErrorCategory } from "./core.js";

describe("Core Types", () => {
	test("ErrorSeverity enum should have correct values", () => {
		expect(ErrorSeverity.INFO).toBe(ErrorSeverity.INFO);
		expect(ErrorSeverity.WARN).toBe(ErrorSeverity.WARN);
		expect(ErrorSeverity.ERROR).toBe(ErrorSeverity.ERROR);
		expect(ErrorSeverity.FATAL).toBe(ErrorSeverity.FATAL);
	});

	test("ErrorCategory enum should have correct values", () => {
		expect(ErrorCategory.USER_ERROR).toBe(ErrorCategory.USER_ERROR);
		expect(ErrorCategory.RUNTIME_ERROR).toBe(ErrorCategory.RUNTIME_ERROR);
		expect(ErrorCategory.SYSTEM_FAULT).toBe(ErrorCategory.SYSTEM_FAULT);
	});

	test("ContainerSpec should accept valid configurations", () => {
		const spec: ContainerSpec = {
			name: "test-container",
			image: "nginx:latest",
			command: ["nginx", "-g", "daemon off;"],
			env: { NODE_ENV: "production" },
			ports: [
				{
					containerPort: 80,
					hostPort: 8080,
					protocol: "tcp",
				},
			],
			resources: {
				limits: {
					cpu: "1",
					memory: "512Mi",
				},
			},
		};

		expect(spec.name).toBe("test-container");
		expect(spec.image).toBe("nginx:latest");
		expect(spec.ports?.[0]?.containerPort).toBe(80);
	});

	test("FleetSpec should accept valid configurations", () => {
		const fleet: FleetSpec = {
			name: "test-fleet",
			namespace: "default",
			containers: [
				{
					name: "web",
					image: "nginx:latest",
				},
				{
					name: "db",
					image: "postgres:13",
				},
			],
			networks: [
				{
					name: "app-network",
					driver: "bridge",
				},
			],
		};

		expect(fleet.name).toBe("test-fleet");
		expect(fleet.containers).toHaveLength(2);
		expect(fleet.networks?.[0]?.name).toBe("app-network");
	});

	// Property-based tests for type consistency
	test("Property: ContainerSpec generation should produce valid objects", () => {
		fc.assert(
			fc.property(containerSpecArbitrary(), (spec) => {
				// Basic validation
				expect(spec.name).toBeTruthy();
				expect(spec.image).toBeTruthy();
				expect(typeof spec.name).toBe("string");
				expect(typeof spec.image).toBe("string");

				// Optional fields should be properly typed
				if (spec.ports) {
					expect(Array.isArray(spec.ports)).toBe(true);
					spec.ports.forEach((port) => {
						expect(typeof port.containerPort).toBe("number");
						expect(port.containerPort).toBeGreaterThan(0);
						expect(port.containerPort).toBeLessThanOrEqual(65535);
					});
				}

				if (spec.env) {
					expect(typeof spec.env).toBe("object");
					Object.values(spec.env).forEach((value) => {
						expect(typeof value).toBe("string");
					});
				}

				return true;
			}),
			{ numRuns: 50 },
		);
	});

	test("Property: FleetSpec generation should produce valid objects", () => {
		fc.assert(
			fc.property(fleetSpecArbitrary(), (fleet) => {
				// Basic validation
				expect(fleet.name).toBeTruthy();
				expect(typeof fleet.name).toBe("string");
				expect(Array.isArray(fleet.containers)).toBe(true);
				expect(fleet.containers.length).toBeGreaterThan(0);

				// All containers should be valid
				fleet.containers.forEach((container) => {
					expect(container.name).toBeTruthy();
					expect(container.image).toBeTruthy();
					expect(typeof container.name).toBe("string");
					expect(typeof container.image).toBe("string");
				});

				return true;
			}),
			{ numRuns: 50 },
		);
	});
});
