/**
 * Property-based tests for Podman REST API communication
 * Feature: raco, Property 20: Podman REST API Communication
 */

import { describe, test, expect, mock } from "bun:test";
import fc from "fast-check";
import { PodmanAdapter } from "./podman.js";
import type { ContainerSpec } from "../../types/core.js";

// Mock fetch for testing
const mockFetch = mock();
global.fetch = mockFetch;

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
				maxLength: 5,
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
				{ minLength: 1, maxLength: 3 },
			),
		),
		volumes: fc.option(
			fc.array(
				fc.record({
					type: fc.constantFrom("bind", "volume", "tmpfs"),
					source: fc.string({ minLength: 1, maxLength: 50 }),
					target: fc.string({ minLength: 1, maxLength: 50 }),
					readOnly: fc.option(fc.boolean()),
				}),
				{ minLength: 1, maxLength: 3 },
			),
		),
		resources: fc.option(
			fc.record({
				limits: fc.option(
					fc.record({
						memory: fc.option(
							fc.constantFrom("128m", "256m", "512m", "1g", "2g"),
						),
						cpu: fc.option(fc.constantFrom("0.1", "0.5", "1.0", "2.0")),
					}),
				),
			}),
		),
		labels: fc.option(
			fc.dictionary(
				fc.string({ minLength: 1, maxLength: 20 }),
				fc.string({ minLength: 0, maxLength: 50 }),
			),
		),
		restartPolicy: fc.option(
			fc.constantFrom("always", "on-failure", "unless-stopped", "no"),
		),
	});

const httpStatusArbitrary = () =>
	fc.constantFrom(200, 201, 204, 304, 400, 404, 409, 500, 503);

const podmanResponseArbitrary = () =>
	fc.record({
		Id: fc.string({ minLength: 12, maxLength: 64 }),
		Names: fc.array(fc.string({ minLength: 1, maxLength: 50 }), {
			minLength: 1,
			maxLength: 1,
		}),
		Image: fc.string({ minLength: 1, maxLength: 100 }),
		State: fc.constantFrom("created", "running", "stopped", "exited"),
		Status: fc.string({ minLength: 1, maxLength: 100 }),
		Created: fc.integer({ min: 1600000000, max: 2000000000 }),
	});

describe("Podman REST API Communication Properties", () => {
	test("Property 20: Podman REST API Communication - All API calls should use Unix socket", () => {
		// Feature: raco, Property 20: Podman REST API Communication
		fc.assert(
			fc.asyncProperty(
				containerSpecArbitrary(),
				fc.string({ minLength: 1, maxLength: 64 }),
				async (spec, containerId) => {
					const adapter = new PodmanAdapter({
						socketPath: "/tmp/test-podman.sock",
						timeout: 5000,
					});
					mockFetch.mockClear();

					// Mock successful responses for all operations
					mockFetch.mockResolvedValue({
						ok: true,
						status: 200,
						json: async () => ({ Id: containerId }),
					});

					// Test create operation
					await adapter.create(spec);

					// Verify Unix socket is used
					const createCall = mockFetch.mock.calls.find((call) =>
						call[0].includes("/containers/create"),
					);
					expect(createCall).toBeDefined();
					expect(createCall[1]).toHaveProperty("unix", "/tmp/test-podman.sock");

					// Test other operations
					mockFetch.mockClear();
					mockFetch.mockResolvedValue({
						ok: true,
						status: 200,
						json: async () => ({}),
					});

					await adapter.start(containerId);
					await adapter.stop(containerId);
					await adapter.delete(containerId);

					// All calls should use Unix socket
					for (const call of mockFetch.mock.calls) {
						expect(call[1]).toHaveProperty("unix", "/tmp/test-podman.sock");
					}
				},
			),
			{ numRuns: 20 },
		);
	});

	test("Property 20: Podman REST API Communication - HTTP methods should be correct for operations", () => {
		// Feature: raco, Property 20: Podman REST API Communication
		fc.assert(
			fc.asyncProperty(
				containerSpecArbitrary(),
				fc.string({ minLength: 1, maxLength: 64 }),
				async (spec, containerId) => {
					const adapter = new PodmanAdapter({
						socketPath: "/tmp/test-podman.sock",
						timeout: 5000,
					});
					mockFetch.mockClear();

					// Mock successful responses
					mockFetch.mockResolvedValue({
						ok: true,
						status: 200,
						json: async () => ({ Id: containerId }),
					});

					// Test create (POST)
					await adapter.create(spec);
					const createCall = mockFetch.mock.calls.find((call) =>
						call[0].includes("/containers/create"),
					);
					expect(createCall[1].method).toBe("POST");

					mockFetch.mockClear();
					mockFetch.mockResolvedValue({
						ok: true,
						status: 200,
						json: async () => ({}),
					});

					// Test start (POST)
					await adapter.start(containerId);
					const startCall = mockFetch.mock.calls.find((call) =>
						call[0].includes(`/containers/${containerId}/start`),
					);
					expect(startCall[1].method).toBe("POST");

					// Test stop (POST)
					await adapter.stop(containerId);
					const stopCall = mockFetch.mock.calls.find((call) =>
						call[0].includes(`/containers/${containerId}/stop`),
					);
					expect(stopCall[1].method).toBe("POST");

					// Test delete (DELETE)
					await adapter.delete(containerId);
					const deleteCall = mockFetch.mock.calls.find((call) =>
						call[0].includes(`/containers/${containerId}`),
					);
					expect(deleteCall[1].method).toBe("DELETE");
				},
			),
			{ numRuns: 15 },
		);
	});

	test("Property 20: Podman REST API Communication - Error responses should be handled consistently", () => {
		// Feature: raco, Property 20: Podman REST API Communication
		fc.assert(
			fc.asyncProperty(
				containerSpecArbitrary(),
				httpStatusArbitrary().filter((status) => status >= 400),
				fc.string({ minLength: 1, maxLength: 100 }),
				async (spec, errorStatus, errorMessage) => {
					const adapter = new PodmanAdapter({
						socketPath: "/tmp/test-podman.sock",
						timeout: 5000,
					});
					mockFetch.mockClear();

					// Mock error response
					mockFetch.mockResolvedValue({
						ok: false,
						status: errorStatus,
						json: async () => ({ message: errorMessage }),
					});

					// All operations should throw on error responses
					await expect(adapter.create(spec)).rejects.toThrow();

					const containerId = "test-container-id";
					await expect(adapter.start(containerId)).rejects.toThrow();
					await expect(adapter.stop(containerId)).rejects.toThrow();
					await expect(adapter.delete(containerId)).rejects.toThrow();
					await expect(adapter.inspect(containerId)).rejects.toThrow();
					await expect(adapter.logs(containerId)).rejects.toThrow();
					await expect(adapter.stats(containerId)).rejects.toThrow();
					await expect(adapter.listContainers()).rejects.toThrow();
					await expect(adapter.listImages()).rejects.toThrow();
				},
			),
			{ numRuns: 10 },
		);
	});

	test("Property 20: Podman REST API Communication - Request headers should be consistent", () => {
		// Feature: raco, Property 20: Podman REST API Communication
		fc.assert(
			fc.asyncProperty(containerSpecArbitrary(), async (spec) => {
				const adapter = new PodmanAdapter({
					socketPath: "/tmp/test-podman.sock",
					timeout: 5000,
				});
				mockFetch.mockClear();

				// Mock successful response
				mockFetch.mockResolvedValue({
					ok: true,
					status: 200,
					json: async () => ({ Id: "test-id" }),
				});

				await adapter.create(spec);

				// All POST requests should have Content-Type header
				const postCalls = mockFetch.mock.calls.filter(
					(call) => call[1].method === "POST",
				);

				for (const call of postCalls) {
					expect(call[1].headers).toHaveProperty(
						"Content-Type",
						"application/json",
					);
				}
			}),
			{ numRuns: 20 },
		);
	});

	test("Property 20: Podman REST API Communication - Timeout handling should be consistent", () => {
		// Feature: raco, Property 20: Podman REST API Communication
		fc.assert(
			fc.asyncProperty(containerSpecArbitrary(), async (spec) => {
				const adapter = new PodmanAdapter({
					socketPath: "/tmp/test-podman.sock",
					timeout: 5000,
				});
				mockFetch.mockClear();

				// Mock timeout by rejecting after delay
				mockFetch.mockImplementation(
					() =>
						new Promise((_, reject) =>
							setTimeout(() => reject(new Error("Timeout")), 100),
						),
				);

				// All operations should handle timeouts consistently
				await expect(adapter.create(spec)).rejects.toThrow();

				const containerId = "test-container-id";
				await expect(adapter.start(containerId)).rejects.toThrow();
				await expect(adapter.stop(containerId)).rejects.toThrow();
				await expect(adapter.inspect(containerId)).rejects.toThrow();
			}),
			{ numRuns: 10 },
		);
	});

	test("Property 20: Podman REST API Communication - URL construction should be correct", () => {
		// Feature: raco, Property 20: Podman REST API Communication
		fc.assert(
			fc.asyncProperty(
				containerSpecArbitrary(),
				fc
					.string({ minLength: 1, maxLength: 64 })
					.filter((s) => /^[a-zA-Z0-9-_]+$/.test(s)),
				fc.integer({ min: 1, max: 300 }),
				async (spec, containerId, timeout) => {
					const adapter = new PodmanAdapter({
						socketPath: "/tmp/test-podman.sock",
						timeout: 5000,
					});
					mockFetch.mockClear();

					// Mock successful responses
					mockFetch.mockResolvedValue({
						ok: true,
						status: 200,
						json: async () => ({ Id: containerId }),
					});

					// Test various operations
					await adapter.create(spec);
					await adapter.start(containerId);
					await adapter.stop(containerId, timeout);
					await adapter.delete(containerId);

					// Verify URL patterns
					const calls = mockFetch.mock.calls;

					// Create should use /containers/create
					const createCall = calls.find((call) =>
						call[0].includes("/containers/create"),
					);
					expect(createCall).toBeDefined();
					expect(createCall[0]).toMatch(
						/^http:\/\/localhost\/containers\/create$/,
					);

					// Start should use /containers/{id}/start
					const startCall = calls.find((call) =>
						call[0].includes(`/containers/${containerId}/start`),
					);
					expect(startCall).toBeDefined();
					expect(startCall[0]).toMatch(
						new RegExp(`^http://localhost/containers/${containerId}/start$`),
					);

					// Stop should use /containers/{id}/stop with timeout parameter
					const stopCall = calls.find((call) =>
						call[0].includes(`/containers/${containerId}/stop`),
					);
					expect(stopCall).toBeDefined();
					expect(stopCall[0]).toMatch(
						new RegExp(
							`^http://localhost/containers/${containerId}/stop\\?t=${timeout}$`,
						),
					);

					// Delete should use /containers/{id} with force parameter
					const deleteCall = calls.find((call) =>
						call[0].includes(`/containers/${containerId}?force=true`),
					);
					expect(deleteCall).toBeDefined();
					expect(deleteCall[0]).toMatch(
						new RegExp(
							`^http://localhost/containers/${containerId}\\?force=true$`,
						),
					);
				},
			),
			{ numRuns: 15 },
		);
	});

	test("Property 20: Podman REST API Communication - Response parsing should handle valid JSON", () => {
		// Feature: raco, Property 20: Podman REST API Communication
		fc.assert(
			fc.asyncProperty(podmanResponseArbitrary(), async (podmanResponse) => {
				const adapter = new PodmanAdapter({
					socketPath: "/tmp/test-podman.sock",
					timeout: 5000,
				});
				mockFetch.mockClear();

				// Mock successful response with valid Podman data
				mockFetch.mockResolvedValue({
					ok: true,
					status: 200,
					json: async () => [podmanResponse],
				});

				const containers = await adapter.listContainers();

				// Should successfully parse and convert response
				expect(containers).toHaveLength(1);
				expect(containers[0].id).toBe(podmanResponse.Id);
				expect(containers[0].runtime).toBe("podman");
				expect(containers[0].image).toBe(podmanResponse.Image);
			}),
			{ numRuns: 20 },
		);
	});

	test("Property 20: Podman REST API Communication - Idempotent operations should check state", () => {
		// Feature: raco, Property 20: Podman REST API Communication
		fc.assert(
			fc.asyncProperty(
				fc
					.string({ minLength: 1, maxLength: 64 })
					.filter((s) => /^[a-zA-Z0-9-_]+$/.test(s)),
				fc.constantFrom("running", "stopped", "created"),
				async (containerId, currentState) => {
					const adapter = new PodmanAdapter({
						socketPath: "/tmp/test-podman.sock",
						timeout: 5000,
					});
					mockFetch.mockClear();

					// Mock inspect response showing current state
					mockFetch.mockImplementation((url) => {
						if (url.includes("/json")) {
							return Promise.resolve({
								ok: true,
								status: 200,
								json: async () => ({
									Id: containerId,
									Name: `/${containerId}`,
									State: { Status: currentState },
									Config: { Image: "test:latest", Env: [], Cmd: [] },
								}),
							});
						}
						return Promise.resolve({
							ok: true,
							status: 200,
							json: async () => ({}),
						});
					});

					// Start operation should check current state
					await adapter.start(containerId);

					// Should have called inspect to check state
					const inspectCall = mockFetch.mock.calls.find((call) =>
						call[0].includes(`/containers/${containerId}/json`),
					);
					expect(inspectCall).toBeDefined();

					// If already running, should not call start
					if (currentState === "running") {
						const startCall = mockFetch.mock.calls.find((call) =>
							call[0].includes(`/containers/${containerId}/start`),
						);
						expect(startCall).toBeUndefined();
					}
				},
			),
			{ numRuns: 15 },
		);
	});
});
