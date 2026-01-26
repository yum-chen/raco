/**
 * Tests for Apple Container CLI adapter
 */

import { describe, test, expect, beforeEach, mock, spyOn } from "bun:test";
import { AppleContainerAdapter } from "./apple-container.js";
import type { ContainerSpec } from "../../types/core.js";
import { RACOError } from "../../errors/RACOError.js";

describe("AppleContainerAdapter", () => {
	let adapter: AppleContainerAdapter;
	let mockSpawnProcess: any;

	beforeEach(() => {
		adapter = new AppleContainerAdapter({
			binaryPath: "/usr/local/bin/container",
			vmNetMode: "shared",
			timeout: 5000,
		});

		// Mock the spawnProcess method instead of Bun.spawn
		mockSpawnProcess = spyOn(adapter as any, "spawnProcess");

		// Mock successful environment validation by default
		Object.defineProperty(process, "platform", {
			value: "darwin",
			configurable: true,
		});
		Object.defineProperty(process, "arch", {
			value: "arm64",
			configurable: true,
		});
	});

	describe("environment validation", () => {
		test("should validate macOS platform", async () => {
			Object.defineProperty(process, "platform", {
				value: "linux",
				configurable: true,
			});

			const spec: ContainerSpec = {
				name: "test-container",
				image: "nginx:latest",
			};

			await expect(adapter.create(spec)).rejects.toThrow(RACOError);
		});

		test("should validate Apple Silicon architecture", async () => {
			Object.defineProperty(process, "arch", {
				value: "x64",
				configurable: true,
			});

			const spec: ContainerSpec = {
				name: "test-container",
				image: "nginx:latest",
			};

			await expect(adapter.create(spec)).rejects.toThrow(RACOError);
		});

		test("should validate macOS version", async () => {
			const spec: ContainerSpec = {
				name: "test-container",
				image: "nginx:latest",
			};

			// Mock sw_vers command returning old version
			mockSpawnProcess.mockImplementation((command: string[]) => {
				if (command.includes("sw_vers")) {
					return Promise.resolve({ stdout: "14.0", stderr: "" });
				}
				return Promise.reject(new Error("Command not found"));
			});

			await expect(adapter.create(spec)).rejects.toThrow(RACOError);
		});
	});

	describe("create", () => {
		test("should create container successfully", async () => {
			const spec: ContainerSpec = {
				name: "test-container",
				image: "nginx:latest",
				ports: [{ containerPort: 80, hostPort: 8080, protocol: "tcp" }],
				env: { NODE_ENV: "production" },
				volumes: [{ type: "bind", source: "/host/data", target: "/app/data" }],
				resources: { limits: { memory: "512m", cpu: "0.5" } },
				labels: { app: "test" },
			};

			// Mock successful environment validation and container creation
			mockSpawnProcess.mockImplementation((command: string[]) => {
				if (command.includes("sw_vers")) {
					return Promise.resolve({ stdout: "26.0", stderr: "" });
				}
				if (command.includes("--version")) {
					return Promise.resolve({
						stdout: "container version 1.0.0",
						stderr: "",
					});
				}
				if (command.includes("create")) {
					return Promise.resolve({ stdout: "container123", stderr: "" });
				}
				return Promise.reject(new Error("Unknown command"));
			});

			const result = await adapter.create(spec);

			expect(result).toEqual({
				id: "container123",
				name: "test-container",
				state: "created",
				runtime: "apple-container",
				image: "nginx:latest",
			});

			// Verify the create command was called
			const createCall = mockSpawnProcess.mock.calls.find((call: any) =>
				call[0].includes("create"),
			);
			expect(createCall).toBeDefined();
		});

		test("should reject non-bind volume types", async () => {
			const spec: ContainerSpec = {
				name: "test-container",
				image: "nginx:latest",
				volumes: [{ type: "volume", source: "my-volume", target: "/app/data" }],
			};

			// Mock successful environment validation
			mockSpawnProcess.mockImplementation((command: string[]) => {
				if (command.includes("sw_vers")) {
					return Promise.resolve({ stdout: "26.0", stderr: "" });
				}
				if (command.includes("--version")) {
					return Promise.resolve({
						stdout: "container version 1.0.0",
						stderr: "",
					});
				}
				return Promise.reject(new Error("Unknown command"));
			});

			await expect(adapter.create(spec)).rejects.toThrow(RACOError);
		});
	});

	describe("getCapabilities", () => {
		test("should return correct capabilities", () => {
			const capabilities = adapter.getCapabilities();

			expect(capabilities).toEqual({
				supportsHealthChecks: false,
				supportsNetworking: true,
				supportsVolumes: true,
				supportedVolumeTypes: ["bind"],
				supportedNetworkModes: ["shared", "bridged", "host"],
				maxConcurrentContainers: 10,
			});
		});
	});

	describe("healthCheck", () => {
		test("should return healthy status", async () => {
			mockSpawnProcess.mockImplementation((command: string[]) => {
				if (command.includes("version")) {
					return Promise.resolve({
						stdout: "container version 1.0.0",
						stderr: "",
					});
				}
				return Promise.reject(new Error("Unknown command"));
			});

			const result = await adapter.healthCheck();

			expect(result.status).toBe("healthy");
			expect(result.version).toBe("1.0.0");
			expect(result.details?.binaryPath).toBe("/usr/local/bin/container");
		});

		test("should return unhealthy status on error", async () => {
			mockSpawnProcess.mockImplementation(() => {
				return Promise.reject(new Error("Command not found"));
			});

			const result = await adapter.healthCheck();

			expect(result.status).toBe("unhealthy");
			expect(result.details?.error).toContain("Command not found");
		});
	});

	describe("inspect", () => {
		test("should inspect container successfully", async () => {
			const mockContainerInfo = {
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
				NetworkSettings: {
					Networks: {},
					Ports: {},
				},
				Mounts: [],
			};

			mockSpawnProcess.mockImplementation((command: string[]) => {
				if (command.includes("inspect")) {
					return Promise.resolve({
						stdout: JSON.stringify([mockContainerInfo]),
						stderr: "",
					});
				}
				return Promise.reject(new Error("Unknown command"));
			});

			const result = await adapter.inspect("container123");

			expect(result.id).toBe("container123");
			expect(result.name).toBe("test-container");
			expect(result.state).toBe("running");
			expect(result.runtime).toBe("apple-container");
			expect(result.config.env).toEqual({ NODE_ENV: "production" });
		});

		test("should throw error for non-existent container", async () => {
			mockSpawnProcess.mockImplementation((command: string[]) => {
				if (command.includes("inspect")) {
					return Promise.reject(new Error("No such container"));
				}
				return Promise.reject(new Error("Unknown command"));
			});

			await expect(adapter.inspect("nonexistent")).rejects.toThrow(RACOError);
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
					Created: "2023-01-01T00:00:00Z",
				},
				{
					Id: "container2",
					Names: ["/test2"],
					Image: "redis:latest",
					State: "stopped",
					Created: "2023-01-01T01:00:00Z",
				},
			];

			mockSpawnProcess.mockImplementation((command: string[]) => {
				if (command.includes("ps")) {
					return Promise.resolve({
						stdout: JSON.stringify(mockContainers),
						stderr: "",
					});
				}
				return Promise.reject(new Error("Unknown command"));
			});

			const result = await adapter.listContainers();

			expect(result).toHaveLength(2);
			expect(result[0].name).toBe("test1");
			expect(result[0].state).toBe("running");
			expect(result[1].name).toBe("test2");
			expect(result[1].state).toBe("stopped");
		});

		test("should handle empty container list", async () => {
			mockSpawnProcess.mockImplementation((command: string[]) => {
				if (command.includes("ps")) {
					return Promise.resolve({ stdout: "", stderr: "" });
				}
				return Promise.reject(new Error("Unknown command"));
			});

			const result = await adapter.listContainers();

			expect(result).toHaveLength(0);
		});
	});
});
