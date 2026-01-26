/**
 * Apple Container CLI adapter implementation
 *
 * Note: Apple Container requires macOS 26+ and uses a system service approach.
 * The tool is installed to /usr/local/bin/container and requires starting
 * a system service for full functionality.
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

export interface AppleContainerAdapterOptions {
	binaryPath?: string;
	timeout?: number;
}

export interface AppleContainerInfo {
	id: string;
	name: string;
	status: string;
	image: string;
	created: string;
	ports?: string;
	command?: string;
}

export class AppleContainerAdapter implements RuntimeAdapter {
	private binaryPath: string;
	private timeout: number;

	constructor(options: AppleContainerAdapterOptions = {}) {
		this.binaryPath = options.binaryPath || "/usr/local/bin/container";
		this.timeout = options.timeout || 30000;
	}

	async create(spec: ContainerSpec, id?: string): Promise<Container> {
		// Validate environment and spec
		await this.validateEnvironment();
		await this.validateSpec(spec);

		// Build container CLI command
		const args = ["create", "--detach", "--name", id || spec.name];

		// Add environment variables
		if (spec.env) {
			for (const [key, value] of Object.entries(spec.env)) {
				args.push("-e", `${key}=${value}`);
			}
		}

		// Add volume mounts (VirtioFS only)
		if (spec.volumes) {
			for (const volume of spec.volumes) {
				if (volume.type === "bind") {
					const mount = volume.readOnly
						? `${volume.source}:${volume.target}:ro`
						: `${volume.source}:${volume.target}`;
					args.push("-v", mount);
				} else {
					throw new RACOError("INVALID_CONFIG", {
						field: "volumes",
						message: `Apple Container only supports bind mounts, got: ${volume.type}`,
					});
				}
			}
		}

		// Add port mappings
		if (spec.ports) {
			for (const port of spec.ports) {
				if (port.hostPort) {
					const portMapping = `${port.hostIP || "0.0.0.0"}:${port.hostPort}:${port.containerPort}/${port.protocol}`;
					args.push("-p", portMapping);
				} else {
					args.push("--expose", `${port.containerPort}/${port.protocol}`);
				}
			}
		}

		// Add resource limits
		if (spec.resources?.limits) {
			if (spec.resources.limits.memory) {
				args.push("--memory", spec.resources.limits.memory);
			}
			if (spec.resources.limits.cpu) {
				// Apple Container expects integer CPU values
				const cpuValue = spec.resources.limits.cpu;
				const cpuNumber = parseFloat(cpuValue);
				const cpuInt = Math.max(1, Math.ceil(cpuNumber)); // Round up to at least 1
				args.push("--cpus", cpuInt.toString());
			}
		}

		// Add labels
		if (spec.labels) {
			for (const [key, value] of Object.entries(spec.labels)) {
				args.push("--label", `${key}=${value}`);
			}
		}

		// Note: Apple Container doesn't support --restart policy like Docker
		// Restart behavior is handled by the container runtime/system

		// Add image and command
		args.push(spec.image);
		if (spec.command) {
			args.push(...spec.command);
		}
		if (spec.args) {
			args.push(...spec.args);
		}

		try {
			// Execute container create command
			const result = await this.executeCommand(args);
			const containerId = result.stdout.trim();

			return {
				id: containerId,
				name: spec.name,
				state: "created",
				runtime: "apple-container",
				image: spec.image,
			};
		} catch (error) {
			throw new RACOError("CONTAINER_START_FAILED", {
				error: String(error),
				containerName: spec.name,
				command: args.join(" "),
			});
		}
	}

	async start(id: string): Promise<void> {
		// Check if already running for idempotency
		try {
			const container = await this.inspect(id);
			if (container.state === "running") {
				return;
			}
		} catch (error) {
			// Container might not exist, let start fail naturally
		}

		try {
			await this.executeCommand(["start", id]);
		} catch (error) {
			throw new RACOError("CONTAINER_START_FAILED", {
				error: String(error),
				containerId: id,
			});
		}
	}

	async stop(id: string, timeout: number = 10): Promise<void> {
		try {
			await this.executeCommand(["stop", "--time", timeout.toString(), id]);
		} catch (error) {
			// Check if container is already stopped
			try {
				const container = await this.inspect(id);
				if (container.state === "stopped") {
					return; // Already stopped
				}
			} catch (inspectError) {
				// Container might not exist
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
			await this.executeCommand(["rm", id]);
		} catch (error) {
			// Check if container is already deleted
			try {
				await this.inspect(id);
				// If inspect succeeds, container still exists, so deletion failed
				throw new RACOError("RUNTIME_ERROR", {
					error: String(error),
					containerId: id,
				});
			} catch (inspectError) {
				// Container doesn't exist, deletion was successful
				return;
			}
		}
	}

	async inspect(id: string): Promise<ContainerInfo> {
		try {
			const result = await this.executeCommand(["inspect", id]);
			const data = JSON.parse(result.stdout);

			// Apple Container returns empty array when container doesn't exist
			if (!data || (Array.isArray(data) && data.length === 0)) {
				throw new RACOError("CONTAINER_NOT_FOUND", { containerId: id });
			}

			const containerData = Array.isArray(data) ? data[0] : data;
			return this.convertToRACOContainerInfo(containerData);
		} catch (error) {
			if (error instanceof RACOError) {
				throw error;
			}

			// Check if it's a "not found" error
			if (String(error).includes("No such container")) {
				throw new RACOError("CONTAINER_NOT_FOUND", { containerId: id });
			}

			throw new RACOError("RUNTIME_ERROR", {
				error: String(error),
				containerId: id,
			});
		}
	}

	async logs(id: string, options: LogOptions = {}): Promise<ReadableStream> {
		const args = ["logs"];

		if (options.follow) args.push("-f");
		if (options.timestamps) args.push("-t");
		if (options.tail) args.push("--tail", options.tail.toString());
		if (options.since) args.push("--since", options.since);
		if (options.until) args.push("--until", options.until);

		args.push(id);

		try {
			// For streaming logs, we need to handle this differently
			const process = Bun.spawn([this.binaryPath, ...args], {
				stdout: "pipe",
				stderr: "pipe",
			});

			// Create a readable stream from the process output
			return new ReadableStream({
				start(controller) {
					const reader = process.stdout.getReader();

					const pump = async () => {
						try {
							while (true) {
								const { done, value } = await reader.read();
								if (done) break;
								controller.enqueue(value);
							}
							controller.close();
						} catch (error) {
							controller.error(error);
						}
					};

					pump();
				},
				cancel() {
					process.kill();
				},
			});
		} catch (error) {
			throw new RACOError("RUNTIME_ERROR", {
				error: String(error),
				containerId: id,
			});
		}
	}

	async stats(id: string): Promise<ContainerStats> {
		try {
			const result = await this.executeCommand(["stats", "--no-stream", id]);
			const data = JSON.parse(result.stdout);

			return this.convertToRACOStats(data);
		} catch (error) {
			throw new RACOError("RUNTIME_ERROR", {
				error: String(error),
				containerId: id,
			});
		}
	}

	getCapabilities(): RuntimeCapabilities {
		return {
			supportsHealthChecks: false, // Limited health check support
			supportsNetworking: true,
			supportsVolumes: true,
			supportedVolumeTypes: ["bind"], // VirtioFS only
			supportedNetworkModes: [], // Apple Container CLI doesn't expose network mode options
			maxConcurrentContainers: 10, // Reasonable limit for local development
		};
	}

	async healthCheck(): Promise<RuntimeHealth> {
		try {
			// Check if Apple Container binary exists and is executable
			const result = await this.executeCommand(["--version"]);

			// Parse version information
			const versionMatch = result.stdout.match(/version\s+(\S+)/i);
			const version = versionMatch ? versionMatch[1] : "unknown";

			return {
				status: "healthy",
				version,
				details: {
					binaryPath: this.binaryPath,
					platform: "darwin",
					arch: process.arch,
				},
			};
		} catch (error) {
			return {
				status: "unhealthy",
				details: {
					error: String(error),
					binaryPath: this.binaryPath,
				},
			};
		}
	}

	async listContainers(filters: ContainerFilter = {}): Promise<Container[]> {
		const args = ["ps", "-a", "--format", "json"];

		// Add filters
		if (filters.name) {
			args.push("--filter", `name=${filters.name}`);
		}
		if (filters.status) {
			for (const status of filters.status) {
				args.push("--filter", `status=${status}`);
			}
		}
		if (filters.labels) {
			for (const [key, value] of Object.entries(filters.labels)) {
				args.push("--filter", `label=${key}=${value}`);
			}
		}

		try {
			const result = await this.executeCommand(args);

			if (!result.stdout.trim()) {
				return [];
			}

			const data = JSON.parse(result.stdout);
			const containers = Array.isArray(data) ? data : [data];

			return containers.map((container: any) =>
				this.convertToRACOContainer(container),
			);
		} catch (error) {
			throw new RACOError("RUNTIME_ERROR", {
				error: String(error),
			});
		}
	}

	async listImages(filters: ImageFilter = {}): Promise<Image[]> {
		const args = ["images", "--format", "json"];

		if (filters.reference) {
			args.push(filters.reference);
		}

		try {
			const result = await this.executeCommand(args);

			if (!result.stdout.trim()) {
				return [];
			}

			const data = JSON.parse(result.stdout);
			const images = Array.isArray(data) ? data : [data];

			return images.map((image: any) => ({
				id: image.Id || image.ID,
				repoTags: image.RepoTags || [],
				repoDigests: image.RepoDigests || [],
				size: image.Size || 0,
				created: new Date(image.Created || Date.now()),
				labels: image.Labels || {},
			}));
		} catch (error) {
			throw new RACOError("RUNTIME_ERROR", {
				error: String(error),
			});
		}
	}

	private async executeCommand(
		args: string[],
	): Promise<{ stdout: string; stderr: string }> {
		return this.spawnProcess([this.binaryPath, ...args]);
	}

	// Separate method for easier testing
	private async spawnProcess(
		command: string[],
	): Promise<{ stdout: string; stderr: string }> {
		return new Promise((resolve, reject) => {
			const process = Bun.spawn(command, {
				stdout: "pipe",
				stderr: "pipe",
			});

			const timeoutId = setTimeout(() => {
				process.kill();
				reject(new Error(`Command timeout after ${this.timeout}ms`));
			}, this.timeout);

			Promise.all([
				new Response(process.stdout).text(),
				new Response(process.stderr).text(),
				process.exited,
			])
				.then(([stdout, stderr, exitCode]) => {
					clearTimeout(timeoutId);

					if (exitCode !== 0) {
						reject(
							new Error(
								`Apple Container command failed (exit code ${exitCode}): ${stderr || stdout}`,
							),
						);
					} else {
						resolve({ stdout, stderr });
					}
				})
				.catch((error) => {
					clearTimeout(timeoutId);
					reject(error);
				});
		});
	}

	private async validateEnvironment(): Promise<void> {
		// Check for macOS
		if (process.platform !== "darwin") {
			throw new RACOError("RUNTIME_UNAVAILABLE", {
				message: "Apple Container requires macOS",
				platform: process.platform,
			});
		}

		// Check for Apple Silicon
		if (process.arch !== "arm64") {
			throw new RACOError("RUNTIME_UNAVAILABLE", {
				message: "Apple Container requires Apple Silicon (arm64)",
				arch: process.arch,
			});
		}

		// Check macOS version
		try {
			const result = await this.spawnProcess(["sw_vers", "-productVersion"]);
			const version = result.stdout.trim();
			const versionNumber = parseFloat(version);

			if (versionNumber < 26.0) {
				throw new RACOError("RUNTIME_UNAVAILABLE", {
					message: "Apple Container requires macOS 26 or later",
					currentVersion: version,
				});
			}
		} catch (error) {
			throw new RACOError("RUNTIME_UNAVAILABLE", {
				message: "Unable to determine macOS version",
				error: String(error),
			});
		}

		// Check if Apple Container binary exists
		try {
			await this.executeCommand(["--version"]);
		} catch (error) {
			throw new RACOError("RUNTIME_UNAVAILABLE", {
				message: "Apple Container binary not found or not executable",
				binaryPath: this.binaryPath,
				error: String(error),
			});
		}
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

		// Validate image format (should have at least name:tag or name@digest)
		const trimmedImage = spec.image.trim();
		if (trimmedImage.length < 3 || 
			(!trimmedImage.includes(":") && !trimmedImage.includes("@")) ||
			trimmedImage.startsWith(":") || trimmedImage.endsWith(":") ||
			trimmedImage.includes("::") || trimmedImage.includes("  ")) {
			throw new RACOError("INVALID_CONFIG", {
				field: "image",
				message: "Invalid image format. Use format like 'nginx:alpine' or 'nginx@sha256:...'",
			});
		}

		// Validate volume types
		if (spec.volumes) {
			for (const volume of spec.volumes) {
				if (volume.type !== "bind") {
					throw new RACOError("INVALID_CONFIG", {
						field: "volumes",
						message: `Apple Container only supports bind mounts, got: ${volume.type}`,
					});
				}
			}
		}

		// Validate resource limits format
		if (spec.resources?.limits?.memory) {
			// Support both simple formats (1g, 512m) and Kubernetes formats (1Gi, 512Mi)
			if (!/^\d+([bkmg]i?|[BKMG]i?)$/i.test(spec.resources.limits.memory)) {
				throw new RACOError("INVALID_CONFIG", {
					field: "resources.limits.memory",
					message:
						"Invalid memory format. Use format like '512m', '1g', '512Mi', '1Gi'",
				});
			}
		}

		if (spec.resources?.limits?.cpu) {
			const cpuLimit = parseFloat(spec.resources.limits.cpu);
			if (isNaN(cpuLimit) || cpuLimit <= 0) {
				throw new RACOError("INVALID_CONFIG", {
					field: "resources.limits.cpu",
					message: "Invalid CPU limit. Use decimal format like '0.5', '2.0'",
				});
			}
		}
	}

	private convertToRACOContainer(appleContainer: any): Container {
		return {
			id: appleContainer.Id || appleContainer.ID,
			name:
				appleContainer.Names?.[0]?.replace(/^\//, "") || appleContainer.Name,
			state: this.mapAppleContainerState(
				appleContainer.State || appleContainer.Status,
			),
			runtime: "apple-container",
			image: appleContainer.Image,
			startedAt: appleContainer.Created
				? new Date(appleContainer.Created)
				: undefined,
		};
	}

	private convertToRACOContainerInfo(appleContainer: any): ContainerInfo {
		const container: ContainerInfo = {
			id: appleContainer.Id || appleContainer.ID,
			name: appleContainer.Name?.replace(/^\//, "") || "",
			state: this.mapAppleContainerState(
				appleContainer.State?.Status || appleContainer.Status,
			),
			runtime: "apple-container",
			image: appleContainer.Config?.Image || appleContainer.Image,
			startedAt: appleContainer.State?.StartedAt
				? new Date(appleContainer.State.StartedAt)
				: undefined,
			finishedAt: appleContainer.State?.FinishedAt
				? new Date(appleContainer.State.FinishedAt)
				: undefined,
			exitCode: appleContainer.State?.ExitCode,
			error: appleContainer.State?.Error,
			config: {
				name: appleContainer.Name?.replace(/^\//, "") || "",
				image: appleContainer.Config?.Image || appleContainer.Image,
				command: appleContainer.Config?.Cmd || [],
				env: this.parseEnvArray(appleContainer.Config?.Env || []),
				labels: appleContainer.Config?.Labels || {},
			},
		};

		// Add network settings if available
		if (appleContainer.NetworkSettings) {
			container.networkSettings = {
				networks: {},
				ports: {},
			};

			// Convert network settings
			for (const [name, network] of Object.entries(
				appleContainer.NetworkSettings.Networks || {},
			)) {
				container.networkSettings.networks[name] = {
					networkId: (network as any).NetworkID || "",
					endpointId: (network as any).EndpointID || "",
					gateway: (network as any).Gateway || "",
					ipAddress: (network as any).IPAddress || "",
					ipPrefixLen: (network as any).IPPrefixLen || 0,
					macAddress: (network as any).MacAddress || "",
				};
			}

			// Convert port bindings
			for (const [port, bindings] of Object.entries(
				appleContainer.NetworkSettings.Ports || {},
			)) {
				if (bindings && Array.isArray(bindings)) {
					container.networkSettings.ports![port] = bindings.map(
						(binding: any) => ({
							hostIp: binding.HostIp || "0.0.0.0",
							hostPort: binding.HostPort || "",
						}),
					);
				}
			}
		}

		// Add mount info if available
		if (appleContainer.Mounts) {
			container.mounts = appleContainer.Mounts.map((mount: any) => ({
				type: mount.Type || "bind",
				source: mount.Source || "",
				destination: mount.Destination || "",
				mode: mount.Mode || "",
				rw: mount.RW !== false,
				propagation: mount.Propagation || "",
			}));
		}

		return container;
	}

	private convertToRACOStats(appleStats: any): ContainerStats {
		return {
			cpu: {
				usage: appleStats.cpu?.usage || 0,
				systemUsage: appleStats.cpu?.system_usage || 0,
				onlineCpus: appleStats.cpu?.online_cpus || 1,
				throttledTime: appleStats.cpu?.throttled_time || 0,
			},
			memory: {
				usage: appleStats.memory?.usage || 0,
				limit: appleStats.memory?.limit || 0,
				stats: appleStats.memory?.stats || {},
			},
			network: Object.fromEntries(
				Object.entries(appleStats.networks || {}).map(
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
				read: appleStats.blkio?.read || 0,
				write: appleStats.blkio?.write || 0,
			},
			pids: {
				current: appleStats.pids?.current || 0,
				limit: appleStats.pids?.limit,
			},
		};
	}

	private mapAppleContainerState(appleState: string): Container["state"] {
		if (!appleState) return "error";

		const state = appleState.toLowerCase();
		if (state.includes("created")) return "created";
		if (state.includes("running") || state.includes("up")) return "running";
		if (state.includes("stopped") || state.includes("exited")) return "stopped";
		return "error";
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
