/**
 * Test setup and utilities for RACO
 */

import fc from "fast-check";
import type {
	ContainerSpec,
	FleetSpec,
	PortMapping,
	VolumeMount,
	ResourceRequirements,
} from "../types/index.js";
import type { RACOConfiguration, RACOCoreSchema } from "../config/schema.js";
import { RACO_CORE_SCHEMA_VERSION } from "../config/schema.js";

// Arbitraries for property-based testing

export const portMappingArbitrary = (): fc.Arbitrary<PortMapping> =>
	fc.record({
		containerPort: fc.integer({ min: 1, max: 65535 }),
		hostPort: fc.option(fc.integer({ min: 1, max: 65535 })),
		protocol: fc.constantFrom("tcp", "udp"),
		hostIP: fc.option(fc.ipV4()),
	});

export const volumeMountArbitrary = (): fc.Arbitrary<VolumeMount> =>
	fc.record({
		type: fc.constantFrom("bind", "volume", "tmpfs", "configMap", "secret"),
		source: fc
			.string({ minLength: 1, maxLength: 100 })
			.filter((s) => s.trim().length > 0),
		target: fc
			.string({ minLength: 1, maxLength: 100 })
			.filter((s) => s.trim().length > 0),
		readOnly: fc.option(fc.boolean()),
		options: fc.option(fc.dictionary(fc.string(), fc.string())),
	});

export const resourceRequirementsArbitrary =
	(): fc.Arbitrary<ResourceRequirements> =>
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
		});

export const containerSpecArbitrary = (): fc.Arbitrary<ContainerSpec> =>
	fc.record({
		name: fc
			.string({ minLength: 1, maxLength: 50 })
			.filter((s) => /^[a-zA-Z0-9-_]+$/.test(s)),
		image: fc.oneof(
			fc.constant("nginx:latest"),
			fc.constant("postgres:13"),
			fc.constant("redis:alpine"),
			fc.constant("ubuntu:20.04"),
			fc
				.string({ minLength: 3, maxLength: 100 })
				.filter(
					(s) =>
						s.trim().length > 0 &&
						!s.includes(" ") &&
						/^[a-zA-Z0-9._/-]+(:[\w.-]+)?$/.test(s),
				),
		),
		command: fc.option(fc.array(fc.string())),
		args: fc.option(fc.array(fc.string())),
		env: fc.option(fc.dictionary(fc.string(), fc.string())),
		ports: fc.option(fc.array(portMappingArbitrary(), { maxLength: 10 })),
		volumes: fc.option(fc.array(volumeMountArbitrary(), { maxLength: 10 })),
		resources: fc.option(resourceRequirementsArbitrary()),
		labels: fc.option(fc.dictionary(fc.string(), fc.string())),
		annotations: fc.option(fc.dictionary(fc.string(), fc.string())),
		dependsOn: fc.option(fc.array(fc.string(), { maxLength: 5 })),
		restartPolicy: fc.option(
			fc.constantFrom("always", "on-failure", "unless-stopped", "no"),
		),
		replicas: fc.option(fc.integer({ min: 0, max: 10 })),
	});

export const fleetSpecArbitrary = (): fc.Arbitrary<FleetSpec> =>
	fc.record({
		name: fc
			.string({ minLength: 1, maxLength: 50 })
			.filter((s) => /^[a-zA-Z0-9-_]+$/.test(s)),
		namespace: fc.option(fc.string()),
		containers: fc.array(containerSpecArbitrary(), {
			minLength: 1,
			maxLength: 5,
		}),
		networks: fc.option(
			fc.array(
				fc.record({
					name: fc.string(),
					driver: fc.string(),
					subnet: fc.option(fc.string()),
					gateway: fc.option(fc.string()),
					options: fc.option(fc.dictionary(fc.string(), fc.string())),
				}),
			),
		),
		volumes: fc.option(
			fc.array(
				fc.record({
					name: fc.string(),
					driver: fc.string(),
					options: fc.option(fc.dictionary(fc.string(), fc.string())),
				}),
			),
		),
		policies: fc.option(
			fc.array(
				fc.record({
					name: fc.string(),
					type: fc.constantFrom("security", "resource", "network"),
					rules: fc.dictionary(fc.string(), fc.anything()),
				}),
			),
		),
		metadata: fc.option(fc.dictionary(fc.string(), fc.string())),
	});

// Arbitrary for RACO Core Schema
export const racoCoreSchemaArbitrary = (): fc.Arbitrary<RACOCoreSchema> =>
	fc.oneof(
		// Container configuration
		fc.record({
			version: fc.constant(RACO_CORE_SCHEMA_VERSION),
			kind: fc.constant("Container" as const),
			metadata: fc.option(
				fc.record({
					name: fc
						.string({ minLength: 1, maxLength: 50 })
						.filter((s) => /^[a-zA-Z0-9-_]+$/.test(s)),
					namespace: fc.option(fc.string()),
					labels: fc.option(fc.dictionary(fc.string(), fc.string())),
					annotations: fc.option(fc.dictionary(fc.string(), fc.string())),
				}),
			),
			spec: containerSpecArbitrary(),
		}),
		// Fleet configuration
		fc.record({
			version: fc.constant(RACO_CORE_SCHEMA_VERSION),
			kind: fc.constant("Fleet" as const),
			metadata: fc.option(
				fc.record({
					name: fc
						.string({ minLength: 1, maxLength: 50 })
						.filter((s) => /^[a-zA-Z0-9-_]+$/.test(s)),
					namespace: fc.option(fc.string()),
					labels: fc.option(fc.dictionary(fc.string(), fc.string())),
					annotations: fc.option(fc.dictionary(fc.string(), fc.string())),
				}),
			),
			spec: fleetSpecArbitrary(),
		}),
	);

// Arbitrary for RACO Configuration
export const racoConfigurationArbitrary = (): fc.Arbitrary<RACOConfiguration> =>
	fc.record({
		core: racoCoreSchemaArbitrary(),
		extensions: fc.option(
			fc.array(
				fc.record({
					runtime: fc.constantFrom("podman", "apple-container", "kubernetes"),
					version: fc.string(),
					extensions: fc.dictionary(fc.string(), fc.anything()),
				}),
				{ maxLength: 3 },
			),
		),
	});

// Test utilities
export function generateCorrelationId(): string {
	return `test-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
}

export function createMockContainer(
	overrides: Partial<ContainerSpec> = {},
): ContainerSpec {
	return {
		name: "test-container",
		image: "nginx:latest",
		...overrides,
	};
}
