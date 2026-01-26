/**
 * Podman REST API adapter implementation
 */

import type {
	RuntimeAdapter,
	RuntimeCapabilities,
	RuntimeHealth,
	Container,
	ContainerInfo,
	ContainerStats,
	ContainerFilter,
	Image,
	ImageFilter,
	LogOptions,
} from "../../types/runtime.js";
import type { ContainerSpec } from "../../types/core.js";
import { RACOError } from "../../errors/RACOError.js";

export interface PodmanAdapterOptions {
	socketPath?: string;
	timeout?: number;
	apiVersion?: string;
}

export interface PodmanContainerCreateRequest {
	name: string;
	image: string;
	command?: string[];
	env?: string[];
	exposed_ports?: Record<string, any>;
	host_config?: {
		port_bindings?: Record<
			string,
			Array<{ host_ip?: string; host_port?: string }>
		>;
		binds?: string[];
		memory?: number;
		cpu_quota?: number;
		cpu_period?: number;
		restart_policy?: { name: string; maximum_retry_count?: number };
	};
	labels?: Record<string, string>;
	healthcheck?: {
		test?: string[];
		interval?: number;
		timeout?: number;
		retries?: number;
		start_period?: number;
	};
}

export interface PodmanContainerResponse {
	Id: string;
	Names: string[];
	Image: string;
	State: string;
	Status: string;
	Created: number;
	Ports?: Array<{
		IP?: string;
		PrivatePort: number;
		PublicPort?: number;
		Type: string;
	}>;
	Labels?: Record<string, string>;
}

export interface PodmanContainerInspectResponse {
	Id: string;
	Name: string;
	Image: string;
	State: {
		Status: string;
		Running: boolean;
		Paused: boolean;
		Restarting: boolean;
		OOMKilled: boolean;
		Dead: boolean;
		Pid: number;
		ExitCode: number;
		Error: string;
		StartedAt: string;
		FinishedAt: string;
		Health?: {
			Status: string;
			FailingStreak: number;
			Log: Array<{
				Start: string;
				End: string;
				ExitCode: number;
				Output: string;
			}>;
		};
	};
	Config: {
		Hostname: string;
		Env: string[];
		Cmd: string[];
		Image: string;
		Labels: Record<string, string>;
		ExposedPorts?: Record<string, any>;
		Healthcheck?: {
			Test: string[];
			Interval: number;
			Timeout: number;
			Retries: number;
			StartPeriod: number;
		};
	};
	HostConfig: {
		Binds: string[];
		PortBindings: Record<string, Array<{ HostIp: string; HostPort: string }>>;
		Memory: number;
		CpuQuota: number;
		CpuPeriod: number;
		RestartPolicy: { Name: string; MaximumRetryCount: number };
	};
	NetworkSettings: {
		Networks: Record<
			string,
			{
				NetworkID: string;
				EndpointID: string;
				Gateway: string;
				IPAddress: string;
				IPPrefixLen: number;
				MacAddress: string;
			}
		>;
		Ports: Record<string, Array<{ HostIp: string; HostPort: string }>>;
	};
	Mounts: Array<{
		Type: string;
		Source: string;
		Destination: string;
		Mode: string;
		RW: boolean;
		Propagation: string;
	}>;
}

export class PodmanAdapter implements RuntimeAdapter {
	private socketPath: string;
	private timeout: number;
	private apiVersion: string;

	constructor(options: PodmanAdapterOptions = {}) {
		this.socketPath = options.socketPath || this.getDefaultSocketPath();
		this.timeout = options.timeout || 30000;
		this.apiVersion = options.apiVersion || "v4.0.0";
	}

	async create(spec: ContainerSpec): Promise<Container> {
		// Validate spec against Podman capabilities
		await this.validateSpec(spec);

		// Convert RACO spec to Podman API format
		const podmanSpec = this.convertToPodmanSpec(spec);

		try {
			// Create container via REST API
			const response = await this.makeRequest("POST", "/containers/create", {
				body: JSON.stringify(podmanSpec),
				headers: { "Content-Type": "application/json" },
			});

			const result = await response.json();

			if (!response.ok) {
				throw new RACOError("CONTAINER_START_FAILED", {
					podmanError: result.message || result.error,
					statusCode: response.status,
				});
			}

			return {
				id: result.Id,
				name: spec.name,
				state: "created",
				runtime: "podman",
				image: spec.image,
			};
		} catch (error) {
			if (error instanceof RACOError) {
				throw error;
			}
			throw new RACOError("CONTAINER_START_FAILED", {
				error: String(error),
				containerName: spec.name,
			});
		}
	}

	async start(id: string): Promise<void> {
		// Check current state for idempotency
		try {
			const container = await this.inspect(id);
			if (container.state === "running") {
				return; // Already running
			}
		} catch (error) {
			// Container might not exist, let start fail naturally
		}

		try {
			const response = await this.makeRequest(
				"POST",
				`/containers/${id}/start`,
			);

			if (!response.ok) {
				const result = await response.json();
				throw new RACOError("CONTAINER_START_FAILED", {
					podmanError: result.message || result.error,
					statusCode: response.status,
					containerId: id,
				});
			}

			// Wait for health checks if configured
			await this.waitForHealthy(id);
		} catch (error) {
			if (error instanceof RACOError) {
				throw error;
			}
			throw new RACOError("CONTAINER_START_FAILED", {
				error: String(error),
				containerId: id,
			});
		}
	}

	async stop(id: string, timeout: number = 10): Promise<void> {
		try {
			const searchParams = new URLSearchParams();
			searchParams.set("t", timeout.toString());

			const response = await this.makeRequest(
				"POST",
				`/containers/${id}/stop`,
				{
					searchParams,
				},
			);

			if (!response.ok && response.status !== 304) {
				// 304 means already stopped
				const result = await response.json();
				throw new RACOError("CONTAINER_STOP_FAILED", {
					podmanError: result.message || result.error,
					statusCode: response.status,
					containerId: id,
				});
			}
		} catch (error) {
			if (error instanceof RACOError) {
				throw error;
			}
			throw new RACOError("CONTAINER_STOP_FAILED", {
				error: String(error),
				containerId: id,
			});
		}
	}

	async delete(id: string): Promise<void> {
		// Stop if running
		try {
			await this.stop(id);
		} catch (error) {
			// Ignore if already stopped or doesn't exist
		}

		try {
			const searchParams = new URLSearchParams();
			searchParams.set("force", "true");

			const response = await this.makeRequest("DELETE", `/containers/${id}`, {
				searchParams,
			});

			if (!response.ok && response.status !== 404) {
				// 404 means already deleted
				const result = await response.json();
				throw new RACOError("RUNTIME_ERROR", {
					podmanError: result.message || result.error,
					statusCode: response.status,
					containerId: id,
				});
			}
		} catch (error) {
			if (error instanceof RACOError) {
				throw error;
			}
			throw new RACOError("RUNTIME_ERROR", {
				error: String(error),
				containerId: id,
			});
		}
	}

	async inspect(id: string): Promise<ContainerInfo> {
		try {
			const response = await this.makeRequest("GET", `/containers/${id}/json`);

			if (!response.ok) {
				if (response.status === 404) {
					throw new RACOError("CONTAINER_NOT_FOUND", { containerId: id });
				}
				const result = await response.json();
				throw new RACOError("RUNTIME_ERROR", {
					podmanError: result.message || result.error,
					statusCode: response.status,
					containerId: id,
				});
			}

			const data: PodmanContainerInspectResponse = await response.json();
			return this.convertToRACOContainerInfo(data);
		} catch (error) {
			if (error instanceof RACOError) {
				throw error;
			}
			throw new RACOError("RUNTIME_ERROR", {
				error: String(error),
				containerId: id,
			});
		}
	}

	async logs(id: string, options: LogOptions = {}): Promise<ReadableStream> {
		const searchParams = new URLSearchParams();
		if (options.follow) searchParams.set("follow", "true");
		if (options.stdout !== false) searchParams.set("stdout", "true");
		if (options.stderr !== false) searchParams.set("stderr", "true");
		if (options.since) searchParams.set("since", options.since);
		if (options.until) searchParams.set("until", options.until);
		if (options.timestamps) searchParams.set("timestamps", "true");
		if (options.tail) searchParams.set("tail", options.tail.toString());

		try {
			const response = await this.makeRequest("GET", `/containers/${id}/logs`, {
				searchParams,
			});

			if (!response.ok) {
				const result = await response.json();
				throw new RACOError("RUNTIME_ERROR", {
					podmanError: result.message || result.error,
					statusCode: response.status,
					containerId: id,
				});
			}

			return response.body!;
		} catch (error) {
			if (error instanceof RACOError) {
				throw error;
			}
			throw new RACOError("RUNTIME_ERROR", {
				error: String(error),
				containerId: id,
			});
		}
	}

	async stats(id: string): Promise<ContainerStats> {
		try {
			const response = await this.makeRequest(
				"GET",
				`/containers/${id}/stats`,
				{
					searchParams: { stream: "false" },
				},
			);

			if (!response.ok) {
				const result = await response.json();
				throw new RACOError("RUNTIME_ERROR", {
					podmanError: result.message || result.error,
					statusCode: response.status,
					containerId: id,
				});
			}

			const data = await response.json();
			return this.convertToRACOStats(data);
		} catch (error) {
			if (error instanceof RACOError) {
				throw error;
			}
			throw new RACOError("RUNTIME_ERROR", {
				error: String(error),
				containerId: id,
			});
		}
	}

	getCapabilities(): RuntimeCapabilities {
		return {
			supportsHealthChecks: true,
			supportsNetworking: true,
			supportsVolumes: true,
			supportedVolumeTypes: ["bind", "volume", "tmpfs"],
			supportedNetworkModes: ["bridge", "host", "none", "container"],
			maxConcurrentContainers: undefined, // No hard limit
		};
	}

	async healthCheck(): Promise<RuntimeHealth> {
		try {
			const response = await this.makeRequest("GET", "/version");

			if (!response.ok) {
				return {
					status: "unhealthy",
					details: { error: `HTTP ${response.status}` },
				};
			}

			const data = await response.json();
			return {
				status: "healthy",
				version: data.Version,
				apiVersion: data.ApiVersion,
				details: {
					buildTime: data.BuildTime,
					gitCommit: data.GitCommit,
					goVersion: data.GoVersion,
					os: data.Os,
					arch: data.Arch,
				},
			};
		} catch (error) {
			return {
				status: "unhealthy",
				details: { error: String(error) },
			};
		}
	}

	async listContainers(filters: ContainerFilter = {}): Promise<Container[]> {
		const searchParams = new URLSearchParams();
		searchParams.set("all", "true");

		if (filters.name) {
			searchParams.set("filters", JSON.stringify({ name: [filters.name] }));
		}
		if (filters.status) {
			searchParams.set("filters", JSON.stringify({ status: filters.status }));
		}
		if (filters.labels) {
			const labelFilters = Object.entries(filters.labels).map(
				([key, value]) => `${key}=${value}`,
			);
			searchParams.set("filters", JSON.stringify({ label: labelFilters }));
		}

		try {
			const response = await this.makeRequest("GET", "/containers/json", {
				searchParams,
			});

			if (!response.ok) {
				const result = await response.json();
				throw new RACOError("RUNTIME_ERROR", {
					podmanError: result.message || result.error,
					statusCode: response.status,
				});
			}

			const data: PodmanContainerResponse[] = await response.json();
			return data.map((container) => this.convertToRACOContainer(container));
		} catch (error) {
			if (error instanceof RACOError) {
				throw error;
			}
			throw new RACOError("RUNTIME_ERROR", {
				error: String(error),
			});
		}
	}

	async listImages(filters: ImageFilter = {}): Promise<Image[]> {
		const searchParams = new URLSearchParams();

		if (filters.reference) {
			searchParams.set(
				"filters",
				JSON.stringify({ reference: [filters.reference] }),
			);
		}

		try {
			const response = await this.makeRequest("GET", "/images/json", {
				searchParams,
			});

			if (!response.ok) {
				const result = await response.json();
				throw new RACOError("RUNTIME_ERROR", {
					podmanError: result.message || result.error,
					statusCode: response.status,
				});
			}

			const data = await response.json();
			return data.map((image: any) => ({
				id: image.Id,
				repoTags: image.RepoTags || [],
				repoDigests: image.RepoDigests || [],
				size: image.Size,
				created: new Date(image.Created * 1000),
				labels: image.Labels,
			}));
		} catch (error) {
			if (error instanceof RACOError) {
				throw error;
			}
			throw new RACOError("RUNTIME_ERROR", {
				error: String(error),
			});
		}
	}

	private async makeRequest(
		method: string,
		path: string,
		options: {
			body?: string;
			headers?: Record<string, string>;
			searchParams?: URLSearchParams;
		} = {},
	): Promise<Response> {
		let url = `http://localhost${path}`;
		if (options.searchParams) {
			url += `?${options.searchParams.toString()}`;
		}

		// Use Bun's fetch with Unix socket support
		const response = await fetch(url, {
			method,
			body: options.body,
			headers: {
				"Content-Type": "application/json",
				...options.headers,
			},
			// @ts-ignore - Bun-specific Unix socket support
			unix: this.socketPath,
		});

		return response;
	}

	private getDefaultSocketPath(): string {
		// Try common Podman socket locations
		const uid = process.getuid?.() || 1000;
		return `/run/user/${uid}/podman/podman.sock`;
	}

	private async validateSpec(spec: ContainerSpec): Promise<void> {
		if (!spec.name) {
			throw new RACOError("INVALID_CONFIG", {
				field: "name",
				message: "Container name is required",
			});
		}
		if (!spec.image) {
			throw new RACOError("INVALID_CONFIG", {
				field: "image",
				message: "Container image is required",
			});
		}

		// Validate resource limits
		if (spec.resources?.limits?.memory) {
			const memory = this.parseMemory(spec.resources.limits.memory);
			if (memory <= 0) {
				throw new RACOError("INVALID_CONFIG", {
					field: "resources.limits.memory",
					message: "Invalid memory limit",
				});
			}
		}
	}

	private convertToPodmanSpec(
		spec: ContainerSpec,
	): PodmanContainerCreateRequest {
		const podmanSpec: PodmanContainerCreateRequest = {
			name: spec.name,
			image: spec.image,
			command: spec.command,
			labels: spec.labels,
		};

		// Convert environment variables
		if (spec.env) {
			podmanSpec.env = Object.entries(spec.env).map(
				([key, value]) => `${key}=${value}`,
			);
		}

		// Convert port mappings
		if (spec.ports && spec.ports.length > 0) {
			podmanSpec.exposed_ports = {};
			podmanSpec.host_config = podmanSpec.host_config || {};
			podmanSpec.host_config.port_bindings = {};

			for (const port of spec.ports) {
				const containerPort = `${port.containerPort}/${port.protocol}`;
				podmanSpec.exposed_ports[containerPort] = {};

				if (port.hostPort) {
					podmanSpec.host_config.port_bindings[containerPort] = [
						{
							host_ip: port.hostIP || "0.0.0.0",
							host_port: port.hostPort.toString(),
						},
					];
				}
			}
		}

		// Convert volume mounts
		if (spec.volumes && spec.volumes.length > 0) {
			podmanSpec.host_config = podmanSpec.host_config || {};
			podmanSpec.host_config.binds = [];

			for (const volume of spec.volumes) {
				if (volume.type === "bind") {
					const bind = `${volume.source}:${volume.target}`;
					podmanSpec.host_config.binds.push(
						volume.readOnly ? `${bind}:ro` : bind,
					);
				}
			}
		}

		// Convert resource limits
		if (spec.resources?.limits) {
			podmanSpec.host_config = podmanSpec.host_config || {};

			if (spec.resources.limits.memory) {
				podmanSpec.host_config.memory = this.parseMemory(
					spec.resources.limits.memory,
				);
			}

			if (spec.resources.limits.cpu) {
				const cpuLimit = parseFloat(spec.resources.limits.cpu);
				podmanSpec.host_config.cpu_quota = Math.floor(cpuLimit * 100000);
				podmanSpec.host_config.cpu_period = 100000;
			}
		}

		// Convert restart policy
		if (spec.restartPolicy) {
			podmanSpec.host_config = podmanSpec.host_config || {};
			podmanSpec.host_config.restart_policy = {
				name:
					spec.restartPolicy === "on-failure"
						? "on-failure"
						: spec.restartPolicy,
			};
		}

		// Convert health check
		if (spec.healthCheck) {
			podmanSpec.healthcheck = {
				test: spec.healthCheck.command || [
					`CMD-SHELL`,
					`curl -f http://localhost:${spec.healthCheck.port}${spec.healthCheck.path || "/"} || exit 1`,
				],
				interval: (spec.healthCheck.periodSeconds || 30) * 1000000000, // Convert to nanoseconds
				timeout: (spec.healthCheck.timeoutSeconds || 30) * 1000000000,
				retries: spec.healthCheck.failureThreshold || 3,
				start_period: (spec.healthCheck.initialDelaySeconds || 0) * 1000000000,
			};
		}

		return podmanSpec;
	}

	private convertToRACOContainer(
		podmanContainer: PodmanContainerResponse,
	): Container {
		return {
			id: podmanContainer.Id,
			name: podmanContainer.Names[0]?.replace(/^\//, "") || "",
			state: this.mapPodmanState(podmanContainer.State),
			runtime: "podman",
			image: podmanContainer.Image,
			startedAt: new Date(podmanContainer.Created * 1000),
		};
	}

	private convertToRACOContainerInfo(
		podmanContainer: PodmanContainerInspectResponse,
	): ContainerInfo {
		const container: ContainerInfo = {
			id: podmanContainer.Id,
			name: podmanContainer.Name.replace(/^\//, ""),
			state: this.mapPodmanState(podmanContainer.State.Status),
			runtime: "podman",
			image: podmanContainer.Image,
			startedAt: podmanContainer.State.StartedAt
				? new Date(podmanContainer.State.StartedAt)
				: undefined,
			finishedAt: podmanContainer.State.FinishedAt
				? new Date(podmanContainer.State.FinishedAt)
				: undefined,
			exitCode: podmanContainer.State.ExitCode,
			error: podmanContainer.State.Error,
			config: {
				name: podmanContainer.Name.replace(/^\//, ""),
				image: podmanContainer.Config.Image,
				command: podmanContainer.Config.Cmd,
				env: this.parseEnvArray(podmanContainer.Config.Env),
				labels: podmanContainer.Config.Labels,
			},
		};

		// Add health status
		if (podmanContainer.State.Health) {
			container.healthStatus = this.mapPodmanHealthStatus(
				podmanContainer.State.Health.Status,
			);
		}

		// Add network settings
		if (podmanContainer.NetworkSettings) {
			container.networkSettings = {
				networks: {},
				ports: {},
			};

			for (const [name, network] of Object.entries(
				podmanContainer.NetworkSettings.Networks,
			)) {
				container.networkSettings.networks[name] = {
					networkId: network.NetworkID,
					endpointId: network.EndpointID,
					gateway: network.Gateway,
					ipAddress: network.IPAddress,
					ipPrefixLen: network.IPPrefixLen,
					macAddress: network.MacAddress,
				};
			}

			for (const [port, bindings] of Object.entries(
				podmanContainer.NetworkSettings.Ports,
			)) {
				container.networkSettings.ports![port] = bindings.map((binding) => ({
					hostIp: binding.HostIp,
					hostPort: binding.HostPort,
				}));
			}
		}

		// Add mount info
		if (podmanContainer.Mounts) {
			container.mounts = podmanContainer.Mounts.map((mount) => ({
				type: mount.Type,
				source: mount.Source,
				destination: mount.Destination,
				mode: mount.Mode,
				rw: mount.RW,
				propagation: mount.Propagation,
			}));
		}

		return container;
	}

	private convertToRACOStats(podmanStats: any): ContainerStats {
		return {
			cpu: {
				usage: podmanStats.cpu_stats?.cpu_usage?.total_usage || 0,
				systemUsage: podmanStats.cpu_stats?.system_cpu_usage || 0,
				onlineCpus: podmanStats.cpu_stats?.online_cpus || 1,
				throttledTime:
					podmanStats.cpu_stats?.throttling_data?.throttled_time || 0,
			},
			memory: {
				usage: podmanStats.memory_stats?.usage || 0,
				limit: podmanStats.memory_stats?.limit || 0,
				stats: podmanStats.memory_stats?.stats || {},
			},
			network: Object.fromEntries(
				Object.entries(podmanStats.networks || {}).map(
					([name, stats]: [string, any]) => [
						name,
						{
							rxBytes: stats.rx_bytes || 0,
							rxPackets: stats.rx_packets || 0,
							rxErrors: stats.rx_errors || 0,
							rxDropped: stats.rx_dropped || 0,
							txBytes: stats.tx_bytes || 0,
							txPackets: stats.tx_packets || 0,
							txErrors: stats.tx_errors || 0,
							txDropped: stats.tx_dropped || 0,
						},
					],
				),
			),
			blockIO: {
				read:
					podmanStats.blkio_stats?.io_service_bytes_recursive?.find(
						(item: any) => item.op === "Read",
					)?.value || 0,
				write:
					podmanStats.blkio_stats?.io_service_bytes_recursive?.find(
						(item: any) => item.op === "Write",
					)?.value || 0,
			},
			pids: {
				current: podmanStats.pids_stats?.current || 0,
				limit: podmanStats.pids_stats?.limit,
			},
		};
	}

	private async waitForHealthy(
		id: string,
		timeout: number = 30000,
	): Promise<void> {
		const startTime = Date.now();

		while (Date.now() - startTime < timeout) {
			try {
				const container = await this.inspect(id);

				if (container.state === "running") {
					if (!container.config.healthCheck) {
						return; // No health check configured
					}

					if (container.healthStatus === "healthy") {
						return; // Health check passed
					}
				}

				if (container.state === "error") {
					throw new RACOError("CONTAINER_START_FAILED", {
						containerId: id,
						error: container.error,
					});
				}
			} catch (error) {
				if (
					error instanceof RACOError &&
					error.errorCode.code === "RACO_E102"
				) {
					// Container not found, might still be starting
				} else {
					throw error;
				}
			}

			await new Promise((resolve) => setTimeout(resolve, 1000));
		}

		throw new RACOError("HEALTH_CHECK_FAILED", {
			containerId: id,
			timeout,
		});
	}

	private mapPodmanState(podmanState: string): Container["state"] {
		switch (podmanState.toLowerCase()) {
			case "created":
				return "created";
			case "running":
				return "running";
			case "stopped":
			case "exited":
				return "stopped";
			default:
				return "error";
		}
	}

	private mapPodmanHealthStatus(
		podmanHealth: string,
	): Container["healthStatus"] {
		switch (podmanHealth.toLowerCase()) {
			case "healthy":
				return "healthy";
			case "unhealthy":
				return "unhealthy";
			case "starting":
				return "starting";
			default:
				return "unhealthy";
		}
	}

	private parseMemory(memory: string): number {
		const units: Record<string, number> = {
			b: 1,
			k: 1024,
			m: 1024 * 1024,
			g: 1024 * 1024 * 1024,
		};

		const match = memory.toLowerCase().match(/^(\d+)([bkmg]?)$/);
		if (!match) {
			throw new Error(`Invalid memory format: ${memory}`);
		}

		const value = parseInt(match[1], 10);
		const unit = match[2] || "b";

		return value * units[unit];
	}

	private parseEnvArray(envArray: string[]): Record<string, string> {
		const env: Record<string, string> = {};
		for (const envVar of envArray) {
			const [key, ...valueParts] = envVar.split("=");
			env[key] = valueParts.join("=");
		}
		return env;
	}
}
