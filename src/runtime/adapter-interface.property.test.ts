/**
 * Property-based tests for runtime adapter interface compliance
 * Feature: raco, Property 3: Runtime Adapter Interface Completeness
 */

import { describe, test, expect } from "bun:test";
import fc from "fast-check";
import type { RuntimeAdapter, RuntimeCapabilities } from "../types/runtime.js";
import type { ContainerSpec } from "../types/core.js";
import { RuntimeAdapterRegistry } from "./registry.js";

// Arbitraries for generating test data
const containerSpecArbitrary = (): fc.Arbitrary<ContainerSpec> =>
	fc.record({
		name: fc
			.string({ minLength: 1, maxLength: 50 })
			.filter((s) => /^[a-zA-Z0-9-_]+$/.test(s)),
		image: fc
			.string({ minLength: 1, maxLength: 100 })
			.filter((s) => s.includes(":")),
		command: fc.option(
			fc.array(fc.string({ minLength: 1, maxLength: 50 }), {
				minLength: 1,
				maxLength: 10,
			}),
		),
		args: fc.option(
			fc.array(fc.string({ minLength: 1, maxLength: 50 }), {
				minLength: 1,
				maxLength: 10,
			}),
		),
		env: fc.option(
			fc.dictionary(
				fc
					.string({ minLength: 1, maxLength: 20 })
					.filter((s) => /^[A-Z_][A-Z0-9_]*$/.test(s)),
				fc.string({ minLength: 0, maxLength: 100 }),
			),
		),
		ports: fc.option(
			fc.array(
				fc.record({
					containerPort: fc.integer({ min: 1, max: 65535 }),
					hostPort: fc.option(fc.integer({ min: 1, max: 65535 })),
					protocol: fc.constantFrom("tcp", "udp"),
					hostIP: fc.option(fc.ipV4()),
				}),
				{ minLength: 1, maxLength: 10 },
			),
		),
		volumes: fc.option(
			fc.array(
				fc.record({
					type: fc.constantFrom("bind", "volume", "tmpfs"),
					source: fc.string({ minLength: 1, maxLength: 100 }),
					target: fc.string({ minLength: 1, maxLength: 100 }),
					readOnly: fc.option(fc.boolean()),
				}),
				{ minLength: 1, maxLength: 10 },
			),
		),
		resources: fc.option(
			fc.record({
				limits: fc.option(
					fc.record({
						cpu: fc.option(fc.string()),
						memory: fc.option(fc.string()),
						storage: fc.option(fc.string()),
					}),
				),
				requests: fc.option(
					fc.record({
						cpu: fc.option(fc.string()),
						memory: fc.option(fc.string()),
						storage: fc.option(fc.string()),
					}),
				),
			}),
		),
		labels: fc.option(
			fc.dictionary(
				fc.string({ minLength: 1, maxLength: 50 }),
				fc.string({ minLength: 0, maxLength: 100 }),
			),
		),
		restartPolicy: fc.option(
			fc.constantFrom("always", "on-failure", "unless-stopped", "no"),
		),
	});

const runtimeCapabilitiesArbitrary = (): fc.Arbitrary<RuntimeCapabilities> =>
	fc.record({
		supportsHealthChecks: fc.boolean(),
		supportsNetworking: fc.boolean(),
		supportsVolumes: fc.boolean(),
		supportedVolumeTypes: fc.array(
			fc.constantFrom("bind", "volume", "tmpfs", "configMap", "secret"),
			{ minLength: 1, maxLength: 5 },
		),
		supportedNetworkModes: fc.array(
			fc.constantFrom(
				"bridge",
				"host",
				"none",
				"container",
				"shared",
				"bridged",
			),
			{ minLength: 1, maxLength: 6 },
		),
		maxConcurrentContainers: fc.option(fc.integer({ min: 1, max: 1000 })),
	});

// Mock adapter implementation for testing
class TestRuntimeAdapter implements RuntimeAdapter {
	private capabilities: RuntimeCapabilities;
	private shouldFail: boolean;

	constructor(capabilities: RuntimeCapabilities, shouldFail: boolean = false) {
		this.capabilities = capabilities;
		this.shouldFail = shouldFail;
	}

	async create(spec: ContainerSpec) {
		if (this.shouldFail) throw new Error("Mock failure");
		return {
			id: `container-${spec.name}`,
			name: spec.name,
			state: "created" as const,
			runtime: "test",
			image: spec.image,
		};
	}

	async start(id: string) {
		if (this.shouldFail) throw new Error("Mock failure");
	}

	async stop(id: string, timeout?: number) {
		if (this.shouldFail) throw new Error("Mock failure");
	}

	async delete(id: string) {
		if (this.shouldFail) throw new Error("Mock failure");
	}

	async inspect(id: string) {
		if (this.shouldFail) throw new Error("Mock failure");
		return {
			id,
			name: "test-container",
			state: "running" as const,
			runtime: "test",
			image: "test:latest",
			config: { name: "test-container", image: "test:latest" },
		};
	}

	async logs(id: string, options?: any) {
		if (this.shouldFail) throw new Error("Mock failure");
		return new ReadableStream();
	}

	async stats(id: string) {
		if (this.shouldFail) throw new Error("Mock failure");
		return {
			cpu: { usage: 0, systemUsage: 0, onlineCpus: 1, throttledTime: 0 },
			memory: { usage: 0, limit: 0, stats: {} },
			network: {},
			blockIO: { read: 0, write: 0 },
			pids: { current: 0 },
		};
	}

	getCapabilities() {
		return this.capabilities;
	}

	async healthCheck() {
		if (this.shouldFail) throw new Error("Mock failure");
		return { status: "healthy" as const };
	}

	async listContainers(filters?: any) {
		if (this.shouldFail) throw new Error("Mock failure");
		return [];
	}

	async listImages(filters?: any) {
		if (this.shouldFail) throw new Error("Mock failure");
		return [];
	}
}

// Incomplete adapter for testing validation
class IncompleteAdapter {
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
		return { status: "healthy" as const };
	}

	// Missing required methods like create, start, stop, etc.
}

describe("Runtime Adapter Interface Compliance Properties", () => {
	test("Property 3: Runtime Adapter Interface Completeness - Valid adapters should register successfully", () => {
		// Feature: raco, Property 3: Runtime Adapter Interface Completeness
		fc.assert(
			fc.asyncProperty(runtimeCapabilitiesArbitrary(), async (capabilities) => {
				const registry = new RuntimeAdapterRegistry();
				const adapter = new TestRuntimeAdapter(capabilities);
				const adapterName = `test-adapter-${Math.random().toString(36).substr(2, 9)}`;

				// Valid adapter should register without throwing
				await expect(
					registry.register(adapterName, adapter),
				).resolves.toBeUndefined();

				// Adapter should be retrievable
				expect(registry.get(adapterName)).toBe(adapter);

				// Adapter should be listed
				expect(registry.has(adapterName)).toBe(true);

				// Capabilities should match
				const registration = registry.getRegistration(adapterName);
				expect(registration?.capabilities).toEqual(capabilities);
			}),
			{ numRuns: 50 },
		);
	});

	test("Property 3: Runtime Adapter Interface Completeness - Incomplete adapters should be rejected", () => {
		// Feature: raco, Property 3: Runtime Adapter Interface Completeness
		fc.assert(
			fc.asyncProperty(
				fc.string({ minLength: 1, maxLength: 50 }),
				async (adapterName) => {
					const registry = new RuntimeAdapterRegistry();
					const incompleteAdapter = new IncompleteAdapter() as any;

					// Incomplete adapter should be rejected
					await expect(
						registry.register(adapterName, incompleteAdapter),
					).rejects.toThrow();

					// Adapter should not be registered
					expect(registry.has(adapterName)).toBe(false);
					expect(registry.get(adapterName)).toBeUndefined();
				},
			),
			{ numRuns: 20 },
		);
	});

	test("Property 3: Runtime Adapter Interface Completeness - All interface methods should be callable", () => {
		// Feature: raco, Property 3: Runtime Adapter Interface Completeness
		fc.assert(
			fc.asyncProperty(
				runtimeCapabilitiesArbitrary(),
				containerSpecArbitrary(),
				fc.string({ minLength: 1, maxLength: 50 }),
				async (capabilities, containerSpec, containerId) => {
					const adapter = new TestRuntimeAdapter(capabilities);

					// All interface methods should be callable without throwing type errors
					const container = await adapter.create(containerSpec);
					expect(container.id).toBeDefined();
					expect(container.name).toBe(containerSpec.name);
					expect(container.runtime).toBe("test");

					await adapter.start(containerId);
					await adapter.stop(containerId);
					await adapter.delete(containerId);

					const containerInfo = await adapter.inspect(containerId);
					expect(containerInfo.id).toBe(containerId);

					const logs = await adapter.logs(containerId);
					expect(logs).toBeInstanceOf(ReadableStream);

					const stats = await adapter.stats(containerId);
					expect(stats.cpu).toBeDefined();
					expect(stats.memory).toBeDefined();

					const caps = adapter.getCapabilities();
					expect(caps).toEqual(capabilities);

					const health = await adapter.healthCheck();
					expect(health.status).toBeDefined();

					const containers = await adapter.listContainers();
					expect(Array.isArray(containers)).toBe(true);

					const images = await adapter.listImages();
					expect(Array.isArray(images)).toBe(true);
				},
			),
			{ numRuns: 30 },
		);
	});

	test("Property 3: Runtime Adapter Interface Completeness - Capabilities should be semantically valid", () => {
		// Feature: raco, Property 3: Runtime Adapter Interface Completeness
		fc.assert(
			fc.property(runtimeCapabilitiesArbitrary(), (capabilities) => {
				const adapter = new TestRuntimeAdapter(capabilities);
				const reportedCapabilities = adapter.getCapabilities();

				// Capabilities should be consistent
				expect(reportedCapabilities).toEqual(capabilities);

				// Boolean capabilities should be boolean
				expect(typeof reportedCapabilities.supportsHealthChecks).toBe(
					"boolean",
				);
				expect(typeof reportedCapabilities.supportsNetworking).toBe("boolean");
				expect(typeof reportedCapabilities.supportsVolumes).toBe("boolean");

				// Array capabilities should be arrays
				expect(Array.isArray(reportedCapabilities.supportedVolumeTypes)).toBe(
					true,
				);
				expect(Array.isArray(reportedCapabilities.supportedNetworkModes)).toBe(
					true,
				);

				// Arrays should not be empty
				expect(
					reportedCapabilities.supportedVolumeTypes.length,
				).toBeGreaterThan(0);
				expect(
					reportedCapabilities.supportedNetworkModes.length,
				).toBeGreaterThan(0);

				// maxConcurrentContainers should be positive if defined
				if (reportedCapabilities.maxConcurrentContainers !== undefined) {
					expect(reportedCapabilities.maxConcurrentContainers).toBeGreaterThan(
						0,
					);
				}
			}),
			{ numRuns: 100 },
		);
	});

	test("Property 3: Runtime Adapter Interface Completeness - Registry should handle adapter lifecycle correctly", () => {
		// Feature: raco, Property 3: Runtime Adapter Interface Completeness
		fc.assert(
			fc.asyncProperty(
				fc.array(
					fc.tuple(
						fc
							.string({ minLength: 1, maxLength: 20 })
							.filter((s) => /^[a-zA-Z0-9-_]+$/.test(s)),
						runtimeCapabilitiesArbitrary(),
					),
					{ minLength: 1, maxLength: 10 },
				),
				async (adapterSpecs) => {
					const registry = new RuntimeAdapterRegistry();
					const adapters = new Map<string, TestRuntimeAdapter>();

					// Register all adapters
					for (const [name, capabilities] of adapterSpecs) {
						const adapter = new TestRuntimeAdapter(capabilities);
						adapters.set(name, adapter);
						await registry.register(name, adapter);
					}

					// All adapters should be registered
					expect(registry.listNames()).toHaveLength(adapterSpecs.length);

					// Each adapter should be retrievable
					for (const [name, _] of adapterSpecs) {
						expect(registry.has(name)).toBe(true);
						expect(registry.get(name)).toBe(adapters.get(name));
					}

					// Health check should work for all adapters
					const healthResults = await registry.healthCheckAll();
					expect(healthResults.size).toBe(adapterSpecs.length);

					// Registry stats should be accurate
					const stats = registry.getStats();
					expect(stats.total).toBe(adapterSpecs.length);
					expect(stats.healthy + stats.unhealthy + stats.degraded).toBe(
						stats.total,
					);

					// Unregister all adapters
					for (const [name, _] of adapterSpecs) {
						expect(registry.unregister(name)).toBe(true);
						expect(registry.has(name)).toBe(false);
					}

					// Registry should be empty
					expect(registry.listNames()).toHaveLength(0);
				},
			),
			{ numRuns: 20 },
		);
	});

	test("Property 3: Runtime Adapter Interface Completeness - Error handling should be consistent", () => {
		// Feature: raco, Property 3: Runtime Adapter Interface Completeness
		fc.assert(
			fc.asyncProperty(
				runtimeCapabilitiesArbitrary(),
				containerSpecArbitrary(),
				fc.string({ minLength: 1, maxLength: 50 }),
				async (capabilities, containerSpec, containerId) => {
					const failingAdapter = new TestRuntimeAdapter(capabilities, true);

					// All methods should handle errors consistently (throw, not return error values)
					await expect(failingAdapter.create(containerSpec)).rejects.toThrow();
					await expect(failingAdapter.start(containerId)).rejects.toThrow();
					await expect(failingAdapter.stop(containerId)).rejects.toThrow();
					await expect(failingAdapter.delete(containerId)).rejects.toThrow();
					await expect(failingAdapter.inspect(containerId)).rejects.toThrow();
					await expect(failingAdapter.logs(containerId)).rejects.toThrow();
					await expect(failingAdapter.stats(containerId)).rejects.toThrow();
					await expect(failingAdapter.healthCheck()).rejects.toThrow();
					await expect(failingAdapter.listContainers()).rejects.toThrow();
					await expect(failingAdapter.listImages()).rejects.toThrow();

					// getCapabilities should never throw (it's synchronous and should always work)
					expect(() => failingAdapter.getCapabilities()).not.toThrow();
				},
			),
			{ numRuns: 30 },
		);
	});
});
