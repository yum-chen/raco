/**
 * Tests for Podman REST API adapter
 */

import { describe, test, expect, beforeEach, mock } from "bun:test";
import { PodmanAdapter } from "./podman.js";
import type { ContainerSpec } from "../../types/core.js";
import { RACOError } from "../../errors/RACOError.js";

// Mock fetch for testing
const mockFetch = mock();
global.fetch = mockFetch;

describe("PodmanAdapter", () => {
	let adapter: PodmanAdapter;

	beforeEach(() => {
		adapter = new PodmanAdapter({
			socketPath: "/tmp/test-podman.sock",
			timeout: 5000,
		});
		mockFetch.mockClear();
	});

	describe("create", () => {
		test("should create container successfully", async () => {
			const spec: ContainerSpec = {
				name: "test-container",
				image: "nginx:latest",
				ports: [{ containerPort: 80, hostPort: 8080, protocol: "tcp" }],
				env: { NODE_ENV: "production" },
			};

			mockFetch.mockResolvedValueOnce({
				ok: true,
				json: async () => ({ Id: "container123" }),
			});

			const result = await adapter.create(spec);

			expect(result).toEqual({
				id: "container123",
				name: "test-container",
				state: "created",
				runtime: "podman",
				image: "nginx:latest",
			});

			expect(mockFetch).toHaveBeenCalledWith(
				"http://localhost/containers/create",
				expect.objectContaining({
					method: "POST",
					headers: expect.objectContaining({
						"Content-Type": "application/json",
					}),
					unix: "/tmp/test-podman.sock",
				}),
			);
		});

		test("should throw error for invalid spec", async () => {
			const spec: ContainerSpec = {
				name: "",
				image: "nginx:latest",
			};

			await expect(adapter.create(spec)).rejects.toThrow(RACOError);
		});

		test("should handle Podman API errors", async () => {
			const spec: ContainerSpec = {
				name: "test-container",
				image: "nginx:latest",
			};

			mockFetch.mockResolvedValueOnce({
				ok: false,
				status: 400,
				json: async () => ({ message: "Invalid image" }),
			});

			await expect(adapter.create(spec)).rejects.toThrow(RACOError);
		});
	});

	describe("start", () => {
		test("should start container successfully", async () => {
			// Mock inspect call (idempotency check)
			mockFetch.mockResolvedValueOnce({
				ok: true,
				json: async () => ({
					Id: "container123",
					Name: "/test-container",
					State: { Status: "created" },
					Config: { Image: "nginx:latest", Env: [], Cmd: [] },
				}),
			});

			// Mock start call
			mockFetch.mockResolvedValueOnce({
				ok: true,
			});

			// Mock inspect call for health check
			mockFetch.mockResolvedValueOnce({
				ok: true,
				json: async () => ({
					Id: "container123",
					Name: "/test-container",
					State: { Status: "running" },
					Config: { Image: "nginx:latest", Env: [], Cmd: [] },
				}),
			});

			await adapter.start("container123");

			expect(mockFetch).toHaveBeenCalledWith(
				"http://localhost/containers/container123/start",
				expect.objectContaining({
					method: "POST",
					unix: "/tmp/test-podman.sock",
				}),
			);
		});

		test("should be idempotent for already running container", async () => {
			// Mock inspect call showing container is already running
			mockFetch.mockResolvedValueOnce({
				ok: true,
				json: async () => ({
					Id: "container123",
					Name: "/test-container",
					State: { Status: "running" },
					Config: { Image: "nginx:latest", Env: [], Cmd: [] },
				}),
			});

			await adapter.start("container123");

			// Should only call inspect, not start
			expect(mockFetch).toHaveBeenCalledTimes(1);
		});
	});

	describe("stop", () => {
		test("should stop container successfully", async () => {
			mockFetch.mockResolvedValueOnce({
				ok: true,
			});

			await adapter.stop("container123", 15);

			expect(mockFetch).toHaveBeenCalledWith(
				"http://localhost/containers/container123/stop?t=15",
				expect.objectContaining({
					method: "POST",
					unix: "/tmp/test-podman.sock",
				}),
			);
		});

		test("should handle already stopped container", async () => {
			mockFetch.mockResolvedValueOnce({
				ok: false,
				status: 304, // Already stopped
			});

			// Should not throw error for 304 status
			await expect(adapter.stop("container123")).resolves.toBeUndefined();
		});
	});

	describe("delete", () => {
		test("should delete container successfully", async () => {
			// Mock stop call
			mockFetch.mockResolvedValueOnce({
				ok: true,
			});

			// Mock delete call
			mockFetch.mockResolvedValueOnce({
				ok: true,
			});

			await adapter.delete("container123");

			expect(mockFetch).toHaveBeenCalledWith(
				"http://localhost/containers/container123?force=true",
				expect.objectContaining({
					method: "DELETE",
					unix: "/tmp/test-podman.sock",
				}),
			);
		});
	});

	describe("inspect", () => {
		test("should inspect container successfully", async () => {
			const mockResponse = {
				Id: "container123",
				Name: "/test-container",
				Image: "nginx:latest",
				State: {
					Status: "running",
					StartedAt: "2023-01-01T00:00:00Z",
					ExitCode: 0,
					Error: "",
				},
				Config: {
					Image: "nginx:latest",
					Env: ["NODE_ENV=production"],
					Cmd: ["nginx", "-g", "daemon off;"],
					Labels: { app: "test" },
				},
				HostConfig: {
					Binds: [],
					PortBindings: {},
					Memory: 0,
					CpuQuota: 0,
					CpuPeriod: 0,
					RestartPolicy: { Name: "no", MaximumRetryCount: 0 },
				},
				NetworkSettings: {
					Networks: {},
					Ports: {},
				},
				Mounts: [],
			};

			mockFetch.mockResolvedValueOnce({
				ok: true,
				json: async () => mockResponse,
			});

			const result = await adapter.inspect("container123");

			expect(result.id).toBe("container123");
			expect(result.name).toBe("test-container");
			expect(result.state).toBe("running");
			expect(result.runtime).toBe("podman");
			expect(result.config.env).toEqual({ NODE_ENV: "production" });
		});

		test("should throw error for non-existent container", async () => {
			mockFetch.mockResolvedValueOnce({
				ok: false,
				status: 404,
				json: async () => ({ message: "No such container" }),
			});

			await expect(adapter.inspect("nonexistent")).rejects.toThrow(RACOError);
		});
	});

	describe("healthCheck", () => {
		test("should return healthy status", async () => {
			mockFetch.mockResolvedValueOnce({
				ok: true,
				json: async () => ({
					Version: "4.0.0",
					ApiVersion: "4.0.0",
					BuildTime: "2023-01-01T00:00:00Z",
					GitCommit: "abc123",
					GoVersion: "go1.19",
					Os: "linux",
					Arch: "amd64",
				}),
			});

			const result = await adapter.healthCheck();

			expect(result.status).toBe("healthy");
			expect(result.version).toBe("4.0.0");
			expect(result.apiVersion).toBe("4.0.0");
		});

		test("should return unhealthy status on error", async () => {
			mockFetch.mockRejectedValueOnce(new Error("Connection refused"));

			const result = await adapter.healthCheck();

			expect(result.status).toBe("unhealthy");
			expect(result.details?.error).toContain("Connection refused");
		});
	});

	describe("getCapabilities", () => {
		test("should return correct capabilities", () => {
			const capabilities = adapter.getCapabilities();

			expect(capabilities).toEqual({
				supportsHealthChecks: true,
				supportsNetworking: true,
				supportsVolumes: true,
				supportedVolumeTypes: ["bind", "volume", "tmpfs"],
				supportedNetworkModes: ["bridge", "host", "none", "container"],
				maxConcurrentContainers: undefined,
			});
		});
	});

	describe("listContainers", () => {
		test("should list containers successfully", async () => {
			const mockContainers = [
				{
					Id: "container1",
					Names: ["/test1"],
					Image: "nginx:latest",
					State: "running",
					Status: "Up 5 minutes",
					Created: 1672531200,
				},
				{
					Id: "container2",
					Names: ["/test2"],
					Image: "redis:latest",
					State: "stopped",
					Status: "Exited (0) 1 hour ago",
					Created: 1672527600,
				},
			];

			mockFetch.mockResolvedValueOnce({
				ok: true,
				json: async () => mockContainers,
			});

			const result = await adapter.listContainers();

			expect(result).toHaveLength(2);
			expect(result[0].name).toBe("test1");
			expect(result[0].state).toBe("running");
			expect(result[1].name).toBe("test2");
			expect(result[1].state).toBe("stopped");
		});
	});

	describe("conversion methods", () => {
		test("should convert RACO spec to Podman spec correctly", async () => {
			const spec: ContainerSpec = {
				name: "test-app",
				image: "node:18",
				command: ["npm", "start"],
				env: { NODE_ENV: "production", PORT: "3000" },
				ports: [
					{ containerPort: 3000, hostPort: 8080, protocol: "tcp" },
					{ containerPort: 9090, protocol: "tcp" },
				],
				volumes: [
					{
						type: "bind",
						source: "/host/data",
						target: "/app/data",
						readOnly: true,
					},
				],
				resources: {
					limits: { memory: "512m", cpu: "0.5" },
				},
				restartPolicy: "always",
				labels: { app: "test", version: "1.0" },
			};

			// Mock successful creation
			mockFetch.mockResolvedValueOnce({
				ok: true,
				json: async () => ({ Id: "container123" }),
			});

			await adapter.create(spec);

			const callArgs = mockFetch.mock.calls[0];
			const requestBody = JSON.parse(callArgs[1].body);

			expect(requestBody.name).toBe("test-app");
			expect(requestBody.image).toBe("node:18");
			expect(requestBody.command).toEqual(["npm", "start"]);
			expect(requestBody.env).toEqual(["NODE_ENV=production", "PORT=3000"]);
			expect(requestBody.labels).toEqual({ app: "test", version: "1.0" });

			// Check port mappings
			expect(requestBody.exposed_ports).toHaveProperty("3000/tcp");
			expect(requestBody.exposed_ports).toHaveProperty("9090/tcp");
			expect(requestBody.host_config.port_bindings).toHaveProperty("3000/tcp");

			// Check volume mounts
			expect(requestBody.host_config.binds).toContain(
				"/host/data:/app/data:ro",
			);

			// Check resource limits
			expect(requestBody.host_config.memory).toBe(512 * 1024 * 1024);
			expect(requestBody.host_config.cpu_quota).toBe(50000);
			expect(requestBody.host_config.cpu_period).toBe(100000);

			// Check restart policy
			expect(requestBody.host_config.restart_policy.name).toBe("always");
		});
	});
});
