/**
 * Integration tests for RACO foundation
 */

import { describe, test, expect } from "bun:test";
import { VERSION, NAME, DESCRIPTION, LIBRARY_INFO } from "./index.js";
import { RACOError } from "./errors/index.js";
import { ErrorSeverity, ErrorCategory } from "./types/index.js";
import type {
	ContainerSpec,
	FleetSpec,
	RuntimeAdapter,
} from "./types/index.js";

describe("RACO Integration", () => {
	test("should export library metadata", () => {
		expect(NAME).toBe("RACO");
		expect(VERSION).toBe("0.1.0");
		expect(DESCRIPTION).toBe("Runtime-Agnostic Container Orchestrator");
		expect(LIBRARY_INFO.name).toBe("RACO");
		expect(LIBRARY_INFO.version).toBe("0.1.0");
	});

	test("should export all core types", () => {
		// Test that types can be used
		const containerSpec: ContainerSpec = {
			name: "test",
			image: "nginx:latest",
		};

		const fleetSpec: FleetSpec = {
			name: "test-fleet",
			containers: [containerSpec],
		};

		expect(containerSpec.name).toBe("test");
		expect(fleetSpec.containers).toHaveLength(1);
	});

	test("should export error handling", () => {
		const error = new RACOError("INVALID_CONFIG");

		expect(error).toBeInstanceOf(RACOError);
		expect(error.getSeverity()).toBe(ErrorSeverity.ERROR);
		expect(error.getCategory()).toBe(ErrorCategory.USER_ERROR);
	});

	test("should support RuntimeAdapter interface", () => {
		// Test that the interface can be implemented
		class MockAdapter implements RuntimeAdapter {
			async create(spec: ContainerSpec) {
				return {
					id: "mock-id",
					name: spec.name,
					state: "created" as const,
					runtime: "mock",
					image: spec.image,
				};
			}

			async start(id: string): Promise<void> {
				// Mock implementation
			}

			async stop(id: string, timeout?: number): Promise<void> {
				// Mock implementation
			}

			async delete(id: string): Promise<void> {
				// Mock implementation
			}

			async inspect(id: string) {
				return {
					id,
					name: "mock-container",
					state: "running" as const,
					runtime: "mock",
					image: "nginx:latest",
					config: { name: "mock-container", image: "nginx:latest" },
				};
			}

			async logs(id: string, options?: any): Promise<ReadableStream> {
				return new ReadableStream();
			}

			async stats(id: string) {
				return {
					cpu: { usage: 0, systemUsage: 0, onlineCpus: 1, throttledTime: 0 },
					memory: { usage: 0, limit: 0, stats: {} },
					network: {},
					blockIO: { read: 0, write: 0 },
					pids: { current: 0 },
				};
			}

			getCapabilities() {
				return {
					supportsHealthChecks: true,
					supportsNetworking: true,
					supportsVolumes: true,
					supportedVolumeTypes: ["bind"],
					supportedNetworkModes: ["bridge"],
				};
			}

			async healthCheck() {
				return {
					status: "healthy" as const,
					version: "1.0.0",
				};
			}

			async listContainers() {
				return [];
			}

			async listImages() {
				return [];
			}
		}

		const adapter = new MockAdapter();
		expect(adapter).toBeDefined();
		expect(typeof adapter.create).toBe("function");
		expect(typeof adapter.getCapabilities).toBe("function");
	});
});
