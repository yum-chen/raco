/**
 * Runtime adapter registry with capability discovery and validation
 */

import type {
	RuntimeAdapter,
	RuntimeCapabilities,
	RuntimeHealth,
} from "../types/runtime.js";
import { RACOError } from "../errors/RACOError.js";

export interface AdapterRegistration {
	name: string;
	adapter: RuntimeAdapter;
	capabilities: RuntimeCapabilities;
	registeredAt: Date;
	lastHealthCheck?: Date;
	healthStatus?: RuntimeHealth;
}

export class RuntimeAdapterRegistry {
	private adapters = new Map<string, AdapterRegistration>();
	private defaultAdapter?: string;

	/**
	 * Register a runtime adapter with validation
	 */
	async register(name: string, adapter: RuntimeAdapter): Promise<void> {
		// Validate adapter implements required interface methods
		await this.validateAdapter(adapter);

		// Get capabilities from adapter
		const capabilities = adapter.getCapabilities();

		// Perform initial health check
		let healthStatus: RuntimeHealth;
		try {
			healthStatus = await adapter.healthCheck();
		} catch (error) {
			throw new RACOError("RUNTIME_ADAPTER_HEALTH_CHECK_FAILED", {
				adapterName: name,
				error: String(error),
			});
		}

		const registration: AdapterRegistration = {
			name,
			adapter,
			capabilities,
			registeredAt: new Date(),
			lastHealthCheck: new Date(),
			healthStatus,
		};

		this.adapters.set(name, registration);

		// Set as default if it's the first healthy adapter
		if (!this.defaultAdapter && healthStatus.status === "healthy") {
			this.defaultAdapter = name;
		}
	}

	/**
	 * Unregister a runtime adapter
	 */
	unregister(name: string): boolean {
		const existed = this.adapters.delete(name);

		// Update default adapter if we removed it
		if (this.defaultAdapter === name) {
			this.defaultAdapter = this.findHealthyAdapter();
		}

		return existed;
	}

	/**
	 * Get a runtime adapter by name
	 */
	get(name: string): RuntimeAdapter | undefined {
		return this.adapters.get(name)?.adapter;
	}

	/**
	 * Get adapter registration info
	 */
	getRegistration(name: string): AdapterRegistration | undefined {
		return this.adapters.get(name);
	}

	/**
	 * Get the default runtime adapter
	 */
	getDefault(): RuntimeAdapter | undefined {
		if (!this.defaultAdapter) {
			return undefined;
		}
		return this.get(this.defaultAdapter);
	}

	/**
	 * Set the default runtime adapter
	 */
	setDefault(name: string): void {
		if (!this.adapters.has(name)) {
			throw new RACOError("RUNTIME_ADAPTER_NOT_FOUND", { adapterName: name });
		}
		this.defaultAdapter = name;
	}

	/**
	 * List all registered adapters
	 */
	list(): AdapterRegistration[] {
		return Array.from(this.adapters.values());
	}

	/**
	 * List adapter names
	 */
	listNames(): string[] {
		return Array.from(this.adapters.keys());
	}

	/**
	 * Check if an adapter is registered
	 */
	has(name: string): boolean {
		return this.adapters.has(name);
	}

	/**
	 * Get adapters with specific capabilities
	 */
	getAdaptersWithCapability(
		capability: keyof RuntimeCapabilities,
	): AdapterRegistration[] {
		return this.list().filter((registration) => {
			const value = registration.capabilities[capability];
			return typeof value === "boolean"
				? value
				: Array.isArray(value)
					? value.length > 0
					: !!value;
		});
	}

	/**
	 * Find the best adapter for a specific capability
	 */
	getBestAdapterFor(
		capability: keyof RuntimeCapabilities,
	): RuntimeAdapter | undefined {
		const candidates = this.getAdaptersWithCapability(capability);

		// Prefer healthy adapters
		const healthy = candidates.filter(
			(reg) => reg.healthStatus?.status === "healthy",
		);
		if (healthy.length > 0) {
			return healthy[0].adapter;
		}

		// Fall back to any available adapter
		return candidates[0]?.adapter;
	}

	/**
	 * Perform health checks on all registered adapters
	 */
	async healthCheckAll(): Promise<Map<string, RuntimeHealth>> {
		const results = new Map<string, RuntimeHealth>();

		for (const [name, registration] of this.adapters) {
			try {
				const health = await registration.adapter.healthCheck();
				registration.healthStatus = health;
				registration.lastHealthCheck = new Date();
				results.set(name, health);
			} catch (error) {
				const unhealthyStatus: RuntimeHealth = {
					status: "unhealthy",
					details: { error: String(error) },
				};
				registration.healthStatus = unhealthyStatus;
				registration.lastHealthCheck = new Date();
				results.set(name, unhealthyStatus);
			}
		}

		return results;
	}

	/**
	 * Get registry statistics
	 */
	getStats() {
		const total = this.adapters.size;
		const healthy = this.list().filter(
			(reg) => reg.healthStatus?.status === "healthy",
		).length;
		const unhealthy = this.list().filter(
			(reg) => reg.healthStatus?.status === "unhealthy",
		).length;
		const degraded = this.list().filter(
			(reg) => reg.healthStatus?.status === "degraded",
		).length;

		return {
			total,
			healthy,
			unhealthy,
			degraded,
			defaultAdapter: this.defaultAdapter,
		};
	}

	/**
	 * Validate that an adapter implements the required interface
	 */
	private async validateAdapter(adapter: RuntimeAdapter): Promise<void> {
		const requiredMethods = [
			"create",
			"start",
			"stop",
			"delete",
			"inspect",
			"logs",
			"stats",
			"getCapabilities",
			"healthCheck",
			"listContainers",
			"listImages",
		];

		const missing: string[] = [];

		for (const method of requiredMethods) {
			if (typeof (adapter as any)[method] !== "function") {
				missing.push(method);
			}
		}

		if (missing.length > 0) {
			throw new RACOError("RUNTIME_ADAPTER_INVALID_INTERFACE", {
				missingMethods: missing,
			});
		}

		// Validate capabilities method returns proper structure
		try {
			const capabilities = adapter.getCapabilities();
			this.validateCapabilities(capabilities);
		} catch (error) {
			throw new RACOError("RUNTIME_ADAPTER_INVALID_CAPABILITIES", {
				error: String(error),
			});
		}
	}

	/**
	 * Validate capabilities structure
	 */
	private validateCapabilities(capabilities: RuntimeCapabilities): void {
		const required = [
			"supportsHealthChecks",
			"supportsNetworking",
			"supportsVolumes",
			"supportedVolumeTypes",
			"supportedNetworkModes",
		];

		for (const field of required) {
			if (!(field in capabilities)) {
				throw new Error(`Missing required capability field: ${field}`);
			}
		}

		// Validate types
		if (typeof capabilities.supportsHealthChecks !== "boolean") {
			throw new Error("supportsHealthChecks must be boolean");
		}
		if (typeof capabilities.supportsNetworking !== "boolean") {
			throw new Error("supportsNetworking must be boolean");
		}
		if (typeof capabilities.supportsVolumes !== "boolean") {
			throw new Error("supportsVolumes must be boolean");
		}
		if (!Array.isArray(capabilities.supportedVolumeTypes)) {
			throw new Error("supportedVolumeTypes must be array");
		}
		if (!Array.isArray(capabilities.supportedNetworkModes)) {
			throw new Error("supportedNetworkModes must be array");
		}
		if (
			capabilities.maxConcurrentContainers !== undefined &&
			typeof capabilities.maxConcurrentContainers !== "number"
		) {
			throw new Error("maxConcurrentContainers must be number or undefined");
		}
	}

	/**
	 * Find a healthy adapter to use as default
	 */
	private findHealthyAdapter(): string | undefined {
		for (const [name, registration] of this.adapters) {
			if (registration.healthStatus?.status === "healthy") {
				return name;
			}
		}
		return undefined;
	}
}

// Global registry instance
export const runtimeRegistry = new RuntimeAdapterRegistry();
