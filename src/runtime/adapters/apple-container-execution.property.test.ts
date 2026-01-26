/**
 * Property-based tests for Apple Container CLI execution
 * Feature: raco, Property 21: Apple Container CLI Execution
 */

import { describe, test, expect, spyOn } from "bun:test";
import fc from "fast-check";
import { AppleContainerAdapter } from "./apple-container.js";
import type { ContainerSpec } from "../../types/core.js";

// Arbitraries for generating test data
const containerSpecArbitrary = (): fc.Arbitrary<ContainerSpec> =>
	fc.record({
		name: fc
			.string({ minLength: 1, maxLength: 30 })
			.filter((s) => /^[a-zA-Z0-9-_]+$/.test(s)),
		image: fc
			.string({ minLength: 5, maxLength: 50 })
			.filter((s) => s.includes(":")),
		command: fc.option(
			fc.array(fc.string({ minLength: 1, maxLength: 20 }), {
				minLength: 1,
				maxLength: 3,
			}),
		),
		env: fc.option(
			fc.dictionary(
				fc
					.string({ minLength: 1, maxLength: 15 })
					.filter((s) => /^[A-Z_][A-Z0-9_]*$/.test(s)),
				fc.string({ minLength: 0, maxLength: 50 }),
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
				{ minLength: 1, maxLength: 2 },
			),
		),
		volumes: fc.option(
			fc.array(
				fc.record({
					type: fc.constant("bind"), // Apple Container only supports bind mounts
					source: fc.string({ minLength: 1, maxLength: 30 }),
					target: fc.string({ minLength: 1, maxLength: 30 }),
					readOnly: fc.option(fc.boolean()),
				}),
				{ minLength: 1, maxLength: 2 },
			),
		),
		resources: fc.option(
			fc.record({
				limits: fc.option(
					fc.record({
						memory: fc.option(fc.constantFrom("128m", "256m", "512m", "1g")),
						cpu: fc.option(fc.constantFrom("0.1", "0.5", "1.0")),
					}),
				),
			}),
		),
		labels: fc.option(
			fc.dictionary(
				fc.string({ minLength: 1, maxLength: 15 }),
				fc.string({ minLength: 0, maxLength: 30 }),
			),
		),
		restartPolicy: fc.option(
			fc.constantFrom("always", "on-failure", "unless-stopped", "no"),
		),
	});

const macOSVersionArbitrary = () =>
	fc.constantFrom("26.0", "26.1", "25.0", "24.0");
const architectureArbitrary = () => fc.constantFrom("arm64", "x64");
const platformArbitrary = () => fc.constantFrom("darwin", "linux", "win32");

describe("Apple Container CLI Execution Properties", () => {
	test("Property 21: Apple Container CLI Execution - Environment validation should be consistent", () => {
		// Feature: raco, Property 21: Apple Container CLI Execution
		fc.assert(
			fc.asyncProperty(
				platformArbitrary(),
				architectureArbitrary(),
				macOSVersionArbitrary(),
				containerSpecArbitrary(),
				async (platform, arch, version, spec) => {
					const adapter = new AppleContainerAdapter({
						binaryPath: "/usr/local/bin/container",
						vmNetMode: "shared",
						timeout: 1000,
					});

					// Mock process properties
					Object.defineProperty(process, "platform", {
						value: platform,
						configurable: true,
					});
					Object.defineProperty(process, "arch", {
						value: arch,
						configurable: true,
					});

					// Mock spawnProcess method
					const mockSpawnProcess = spyOn(adapter as any, "spawnProcess");
					mockSpawnProcess.mockImplementation((command: string[]) => {
						if (command.includes("sw_vers")) {
							return Promise.resolve({ stdout: version, stderr: "" });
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

					// Should validate environment before proceeding
					if (
						platform !== "darwin" ||
						arch !== "arm64" ||
						parseFloat(version) < 26.0
					) {
						await expect(adapter.create(spec)).rejects.toThrow();
					} else {
						const result = await adapter.create(spec);
						expect(result.runtime).toBe("apple-container");
						expect(result.name).toBe(spec.name);
					}

					mockSpawnProcess.mockRestore();
				},
			),
			{ numRuns: 30 },
		);
	});

	test("Property 21: Apple Container CLI Execution - CLI commands should be properly constructed", () => {
		// Feature: raco, Property 21: Apple Container CLI Execution
		fc.assert(
			fc.asyncProperty(containerSpecArbitrary(), async (spec) => {
				const adapter = new AppleContainerAdapter({
					binaryPath: "/usr/local/bin/container",
					vmNetMode: "bridged",
					timeout: 1000,
				});

				// Mock successful environment
				Object.defineProperty(process, "platform", {
					value: "darwin",
					configurable: true,
				});
				Object.defineProperty(process, "arch", {
					value: "arm64",
					configurable: true,
				});

				// Mock spawnProcess to capture command arguments
				const mockSpawnProcess = spyOn(adapter as any, "spawnProcess");
				let capturedCommand: string[] = [];

				mockSpawnProcess.mockImplementation((command: string[]) => {
					capturedCommand = command;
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

				await adapter.create(spec);

				// Verify command structure
				const createCommand = capturedCommand;
				expect(createCommand[0]).toBe("/usr/local/bin/container");
				expect(createCommand).toContain("create");
				expect(createCommand).toContain("--name");
				expect(createCommand).toContain(spec.name);
				expect(createCommand).toContain("--vmnet-mode");
				expect(createCommand).toContain("bridged");
				expect(createCommand).toContain(spec.image);

				// Verify environment variables are properly formatted
				if (spec.env) {
					for (const [key, value] of Object.entries(spec.env)) {
						expect(createCommand).toContain("-e");
						expect(createCommand).toContain(`${key}=${value}`);
					}
				}

				// Verify volume mounts are properly formatted
				if (spec.volumes) {
					for (const volume of spec.volumes) {
						expect(createCommand).toContain("-v");
						const expectedMount = volume.readOnly
							? `${volume.source}:${volume.target}:ro`
							: `${volume.source}:${volume.target}`;
						expect(createCommand).toContain(expectedMount);
					}
				}

				// Verify port mappings are properly formatted
				if (spec.ports) {
					for (const port of spec.ports) {
						if (port.hostPort) {
							expect(createCommand).toContain("-p");
							const expectedPort = `${port.hostIP || "0.0.0.0"}:${port.hostPort}:${port.containerPort}/${port.protocol}`;
							expect(createCommand).toContain(expectedPort);
						}
					}
				}

				// Verify resource limits are properly formatted
				if (spec.resources?.limits?.memory) {
					expect(createCommand).toContain("--memory");
					expect(createCommand).toContain(spec.resources.limits.memory);
				}

				if (spec.resources?.limits?.cpu) {
					expect(createCommand).toContain("--cpus");
					expect(createCommand).toContain(spec.resources.limits.cpu);
				}

				// Verify labels are properly formatted
				if (spec.labels) {
					for (const [key, value] of Object.entries(spec.labels)) {
						expect(createCommand).toContain("--label");
						expect(createCommand).toContain(`${key}=${value}`);
					}
				}

				mockSpawnProcess.mockRestore();
			}),
			{ numRuns: 25 },
		);
	});

	test("Property 21: Apple Container CLI Execution - Volume type validation should be strict", () => {
		// Feature: raco, Property 21: Apple Container CLI Execution
		fc.assert(
			fc.asyncProperty(
				fc.constantFrom("volume", "tmpfs", "configMap", "secret"),
				fc.string({ minLength: 1, maxLength: 30 }),
				async (volumeType, volumeName) => {
					const adapter = new AppleContainerAdapter({
						binaryPath: "/usr/local/bin/container",
						vmNetMode: "shared",
						timeout: 1000,
					});

					const spec: ContainerSpec = {
						name: "test-container",
						image: "nginx:latest",
						volumes: [
							{
								type: volumeType as any,
								source: volumeName,
								target: "/app/data",
							},
						],
					};

					// Mock successful environment
					Object.defineProperty(process, "platform", {
						value: "darwin",
						configurable: true,
					});
					Object.defineProperty(process, "arch", {
						value: "arm64",
						configurable: true,
					});

					const mockSpawnProcess = spyOn(adapter as any, "spawnProcess");
					mockSpawnProcess.mockImplementation((command: string[]) => {
						if (command.includes("sw_vers")) {
							return Promise.resolve({ stdout: "15.0", stderr: "" });
						}
						if (command.includes("--version")) {
							return Promise.resolve({
								stdout: "container version 1.0.0",
								stderr: "",
							});
						}
						return Promise.reject(new Error("Unknown command"));
					});

					// Should reject non-bind volume types
					await expect(adapter.create(spec)).rejects.toThrow();

					mockSpawnProcess.mockRestore();
				},
			),
			{ numRuns: 20 },
		);
	});

	test("Property 21: Apple Container CLI Execution - Binary path should be configurable", () => {
		// Feature: raco, Property 21: Apple Container CLI Execution
		fc.assert(
			fc.property(
				fc
					.string({ minLength: 1, maxLength: 50 })
					.filter((s) => s.startsWith("/")),
				fc.constantFrom("shared", "bridged", "host"),
				(binaryPath, vmNetMode) => {
					const adapter = new AppleContainerAdapter({
						binaryPath,
						vmNetMode,
						timeout: 1000,
					});

					// Verify configuration is stored
					expect((adapter as any).binaryPath).toBe(binaryPath);
					expect((adapter as any).vmNetMode).toBe(vmNetMode);
				},
			),
			{ numRuns: 20 },
		);
	});

	test("Property 21: Apple Container CLI Execution - Capabilities should reflect Apple Container limitations", () => {
		// Feature: raco, Property 21: Apple Container CLI Execution
		fc.assert(
			fc.property(
				fc.record({
					binaryPath: fc.option(fc.string()),
					vmNetMode: fc.option(fc.constantFrom("shared", "bridged", "host")),
					timeout: fc.option(fc.integer({ min: 1000, max: 60000 })),
				}),
				(options) => {
					const adapter = new AppleContainerAdapter(options);
					const capabilities = adapter.getCapabilities();

					// Apple Container specific capabilities
					expect(capabilities.supportsHealthChecks).toBe(false);
					expect(capabilities.supportsNetworking).toBe(true);
					expect(capabilities.supportsVolumes).toBe(true);
					expect(capabilities.supportedVolumeTypes).toEqual(["bind"]);
					expect(capabilities.supportedNetworkModes).toEqual([
						"shared",
						"bridged",
						"host",
					]);
					expect(capabilities.maxConcurrentContainers).toBe(10);
				},
			),
			{ numRuns: 15 },
		);
	});

	test("Property 21: Apple Container CLI Execution - Error handling should be consistent across operations", () => {
		// Feature: raco, Property 21: Apple Container CLI Execution
		fc.assert(
			fc.asyncProperty(
				containerSpecArbitrary(),
				fc.string({ minLength: 1, maxLength: 64 }),
				fc.string({ minLength: 1, maxLength: 100 }),
				async (spec, containerId, errorMessage) => {
					const adapter = new AppleContainerAdapter({
						binaryPath: "/usr/local/bin/container",
						vmNetMode: "shared",
						timeout: 1000,
					});

					// Mock successful environment but failing operations
					Object.defineProperty(process, "platform", {
						value: "darwin",
						configurable: true,
					});
					Object.defineProperty(process, "arch", {
						value: "arm64",
						configurable: true,
					});

					const mockSpawnProcess = spyOn(adapter as any, "spawnProcess");
					mockSpawnProcess.mockImplementation((command: string[]) => {
						if (command.includes("sw_vers")) {
							return Promise.resolve({ stdout: "15.0", stderr: "" });
						}
						if (command.includes("--version")) {
							return Promise.resolve({
								stdout: "container version 1.0.0",
								stderr: "",
							});
						}
						// All other operations should fail
						return Promise.reject(new Error(errorMessage));
					});

					// All operations should handle errors consistently (throw, not return error values)
					await expect(adapter.create(spec)).rejects.toThrow();
					await expect(adapter.start(containerId)).rejects.toThrow();
					await expect(adapter.stop(containerId)).rejects.toThrow();
					await expect(adapter.delete(containerId)).rejects.toThrow();
					await expect(adapter.inspect(containerId)).rejects.toThrow();
					await expect(adapter.logs(containerId)).rejects.toThrow();
					await expect(adapter.stats(containerId)).rejects.toThrow();
					await expect(adapter.listContainers()).rejects.toThrow();
					await expect(adapter.listImages()).rejects.toThrow();

					// Health check should handle errors gracefully (return unhealthy status)
					const health = await adapter.healthCheck();
					expect(health.status).toBe("unhealthy");
					expect(health.details?.error).toContain(errorMessage);

					mockSpawnProcess.mockRestore();
				},
			),
			{ numRuns: 15 },
		);
	});

	test("Property 21: Apple Container CLI Execution - Command timeout should be respected", () => {
		// Feature: raco, Property 21: Apple Container CLI Execution
		fc.assert(
			fc.asyncProperty(
				fc.integer({ min: 100, max: 1000 }),
				containerSpecArbitrary(),
				async (timeout, spec) => {
					const adapter = new AppleContainerAdapter({
						binaryPath: "/usr/local/bin/container",
						vmNetMode: "shared",
						timeout,
					});

					// Mock successful environment but slow operations
					Object.defineProperty(process, "platform", {
						value: "darwin",
						configurable: true,
					});
					Object.defineProperty(process, "arch", {
						value: "arm64",
						configurable: true,
					});

					const mockSpawnProcess = spyOn(adapter as any, "spawnProcess");
					mockSpawnProcess.mockImplementation((command: string[]) => {
						if (command.includes("sw_vers")) {
							return Promise.resolve({ stdout: "15.0", stderr: "" });
						}
						if (command.includes("--version")) {
							return Promise.resolve({
								stdout: "container version 1.0.0",
								stderr: "",
							});
						}
						// Simulate slow operation that exceeds timeout
						return new Promise((_, reject) =>
							setTimeout(
								() => reject(new Error("Command timeout")),
								timeout + 100,
							),
						);
					});

					// Operations should timeout and throw
					const startTime = Date.now();
					await expect(adapter.create(spec)).rejects.toThrow();
					const endTime = Date.now();

					// Should have timed out within reasonable bounds
					expect(endTime - startTime).toBeLessThan(timeout + 500);

					mockSpawnProcess.mockRestore();
				},
			),
			{ numRuns: 10 },
		);
	});

	test("Property 21: Apple Container CLI Execution - State mapping should be consistent", () => {
		// Feature: raco, Property 21: Apple Container CLI Execution
		fc.assert(
			fc.asyncProperty(
				fc.constantFrom(
					"created",
					"running",
					"up",
					"stopped",
					"exited",
					"error",
					"unknown",
				),
				fc.string({ minLength: 1, maxLength: 64 }),
				async (appleState, containerId) => {
					const adapter = new AppleContainerAdapter({
						binaryPath: "/usr/local/bin/container",
						vmNetMode: "shared",
						timeout: 1000,
					});

					const mockSpawnProcess = spyOn(adapter as any, "spawnProcess");
					mockSpawnProcess.mockImplementation((command: string[]) => {
						if (command.includes("inspect")) {
							const containerInfo = {
								Id: containerId,
								Name: `/test-container`,
								State: { Status: appleState },
								Config: { Image: "test:latest", Env: [], Cmd: [] },
							};
							return Promise.resolve({
								stdout: JSON.stringify([containerInfo]),
								stderr: "",
							});
						}
						return Promise.reject(new Error("Unknown command"));
					});

					const result = await adapter.inspect(containerId);

					// Verify state mapping consistency
					const expectedState = (adapter as any).mapAppleContainerState(
						appleState,
					);
					expect(result.state).toBe(expectedState);

					// Verify state mapping logic
					if (appleState.toLowerCase().includes("created")) {
						expect(result.state).toBe("created");
					} else if (
						appleState.toLowerCase().includes("running") ||
						appleState.toLowerCase().includes("up")
					) {
						expect(result.state).toBe("running");
					} else if (
						appleState.toLowerCase().includes("stopped") ||
						appleState.toLowerCase().includes("exited")
					) {
						expect(result.state).toBe("stopped");
					} else {
						expect(result.state).toBe("error");
					}

					mockSpawnProcess.mockRestore();
				},
			),
			{ numRuns: 20 },
		);
	});
});
