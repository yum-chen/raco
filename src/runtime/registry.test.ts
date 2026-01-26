/**
 * Tests for runtime adapter registry
 */

import { describe, test, expect, beforeEach } from "bun:test";
import { RuntimeAdapterRegistry } from "./registry.js";
import type {
	RuntimeAdapter,
	RuntimeCapabilities,
	RuntimeHealth,
	Container,
	ContainerInfo,
	ContainerStats,
} from "../types/runtime.js";
import type { ContainerSpec } from "../types/core.js";
import { RACOError } from "../errors/RACOError.js";

// Mock runtime adapter for testing
class MockRuntimeAdapter implements RuntimeAdapter {
	private capabilities: RuntimeCapabilities;
	private health: RuntimeHealth;

	constructor(
		capabilities?: Partial<RuntimeCapabilities>,
		health?: RuntimeHealth,
	) {
		this.capabilities = {
			supportsHealthChecks: true,
			supportsNetworking: true,
			supportsVolumes: true,
			supportedVolumeTypes: ["bind", "volume"],
			supportedNetworkModes: ["bridge", "host"],
			maxConcurrentContainers: 10,
			...capabilities,
		};
		this.health = health || { status: "healthy", version: "1.0.0" };
	}

	async create(spec: ContainerSpec): Promise<Container> {
		return {
			id: "mock-container-id",
			name: spec.name,
			state: "created",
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

	async inspect(id: string): Promise<ContainerInfo> {
		return {
			id,
			name: "mock-container",
			state: "running",
			runtime: "mock",
			image: "mock:latest",
			config: { name: "mock-container", image: "mock:latest" },
		};
	}

	async logs(id: string, options?: any): Promise<ReadableStream> {
		return new ReadableStream();
	}

	async stats(id: string): Promise<ContainerStats> {
		return {
			cpu: { usage: 0, systemUsage: 0, onlineCpus: 1, throttledTime: 0 },
			memory: { usage: 0, limit: 0, stats: {} },
			network: {},
			blockIO: { read: 0, write: 0 },
			pids: { current: 0 },
		};
	}

	getCapabilities(): RuntimeCapabilities {
		return this.capabilities;
	}

	async healthCheck(): Promise<RuntimeHealth> {
		return this.health;
	}

	async listContainers(filters?: any): Promise<Container[]> {
		return [];
	}

	async listImages(filters?: any): Promise<any[]> {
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

describe("RuntimeAdapterRegistry", () => {
	let registry: RuntimeAdapterRegistry;

	beforeEach(() => {
		registry = new RuntimeAdapterRegistry();
	});

	test("should register a valid adapter", async () => {
		const adapter = new MockRuntimeAdapter();

		await registry.register("mock", adapter);

		expect(registry.has("mock")).toBe(true);
		expect(registry.get("mock")).toBe(adapter);
		expect(registry.listNames()).toContain("mock");
	});

	test("should set first healthy adapter as default", async () => {
		const adapter = new MockRuntimeAdapter();

		await registry.register("mock", adapter);

		expect(registry.getDefault()).toBe(adapter);
	});

	test("should reject adapter with missing methods", async () => {
		const incompleteAdapter = new IncompleteAdapter() as any;

		await expect(
			registry.register("incomplete", incompleteAdapter),
		).rejects.toThrow(RACOError);
	});

	test("should reject adapter with invalid capabilities", async () => {
		const adapter = new MockRuntimeAdapter({
			supportedVolumeTypes: "invalid" as any, // Should be array
		});

		await expect(registry.register("invalid", adapter)).rejects.toThrow(
			RACOError,
		);
	});

	test("should unregister adapter", async () => {
		const adapter = new MockRuntimeAdapter();
		await registry.register("mock", adapter);

		const result = registry.unregister("mock");

		expect(result).toBe(true);
		expect(registry.has("mock")).toBe(false);
		expect(registry.get("mock")).toBeUndefined();
	});

	test("should update default when default adapter is unregistered", async () => {
		const adapter1 = new MockRuntimeAdapter();
		const adapter2 = new MockRuntimeAdapter();

		await registry.register("mock1", adapter1);
		await registry.register("mock2", adapter2);

		expect(registry.getDefault()).toBe(adapter1); // First registered

		registry.unregister("mock1");

		expect(registry.getDefault()).toBe(adapter2); // Should switch to second
	});

	test("should set custom default adapter", async () => {
		const adapter1 = new MockRuntimeAdapter();
		const adapter2 = new MockRuntimeAdapter();

		await registry.register("mock1", adapter1);
		await registry.register("mock2", adapter2);

		registry.setDefault("mock2");

		expect(registry.getDefault()).toBe(adapter2);
	});

	test("should throw when setting non-existent adapter as default", async () => {
		expect(() => registry.setDefault("nonexistent")).toThrow(RACOError);
	});

	test("should find adapters with specific capabilities", async () => {
		const adapterWithHealth = new MockRuntimeAdapter({
			supportsHealthChecks: true,
		});
		const adapterWithoutHealth = new MockRuntimeAdapter({
			supportsHealthChecks: false,
		});

		await registry.register("with-health", adapterWithHealth);
		await registry.register("without-health", adapterWithoutHealth);

		const withHealthCheck = registry.getAdaptersWithCapability(
			"supportsHealthChecks",
		);

		expect(withHealthCheck).toHaveLength(1);
		expect(withHealthCheck[0].name).toBe("with-health");
	});

	test("should get best adapter for capability", async () => {
		const healthyAdapter = new MockRuntimeAdapter(
			{ supportsNetworking: true },
			{ status: "healthy" },
		);
		const unhealthyAdapter = new MockRuntimeAdapter(
			{ supportsNetworking: true },
			{ status: "unhealthy" },
		);

		await registry.register("unhealthy", unhealthyAdapter);
		await registry.register("healthy", healthyAdapter);

		const best = registry.getBestAdapterFor("supportsNetworking");

		expect(best).toBe(healthyAdapter); // Should prefer healthy adapter
	});

	test("should perform health checks on all adapters", async () => {
		const healthyAdapter = new MockRuntimeAdapter({}, { status: "healthy" });
		const unhealthyAdapter = new MockRuntimeAdapter(
			{},
			{ status: "unhealthy" },
		);

		await registry.register("healthy", healthyAdapter);
		await registry.register("unhealthy", unhealthyAdapter);

		const results = await registry.healthCheckAll();

		expect(results.get("healthy")?.status).toBe("healthy");
		expect(results.get("unhealthy")?.status).toBe("unhealthy");
	});

	test("should provide registry statistics", async () => {
		const healthyAdapter = new MockRuntimeAdapter({}, { status: "healthy" });
		const unhealthyAdapter = new MockRuntimeAdapter(
			{},
			{ status: "unhealthy" },
		);

		await registry.register("healthy", healthyAdapter);
		await registry.register("unhealthy", unhealthyAdapter);

		const stats = registry.getStats();

		expect(stats.total).toBe(2);
		expect(stats.healthy).toBe(1);
		expect(stats.unhealthy).toBe(1);
		expect(stats.defaultAdapter).toBe("healthy");
	});

	test("should get registration info", async () => {
		const adapter = new MockRuntimeAdapter();
		await registry.register("mock", adapter);

		const registration = registry.getRegistration("mock");

		expect(registration).toBeDefined();
		expect(registration?.name).toBe("mock");
		expect(registration?.adapter).toBe(adapter);
		expect(registration?.registeredAt).toBeInstanceOf(Date);
		expect(registration?.capabilities).toBeDefined();
	});
});
