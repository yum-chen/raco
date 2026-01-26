/**
 * Runtime adapter interface and related types
 */

import type { ContainerSpec } from "./core.js";

// Container runtime types
export interface Container {
	id: string;
	name: string;
	state: "created" | "running" | "stopped" | "error";
	runtime: string;
	image: string;
	startedAt?: Date;
	finishedAt?: Date;
	exitCode?: number;
	error?: string;
	healthStatus?: "healthy" | "unhealthy" | "starting";
	metadata?: Record<string, any>;
}

export interface ContainerInfo extends Container {
	config: ContainerSpec;
	networkSettings?: NetworkSettings;
	mounts?: MountInfo[];
}

export interface NetworkSettings {
	networks: Record<string, NetworkEndpoint>;
	ports?: Record<string, PortBinding[]>;
}

export interface NetworkEndpoint {
	networkId: string;
	endpointId: string;
	gateway: string;
	ipAddress: string;
	ipPrefixLen: number;
	macAddress: string;
}

export interface PortBinding {
	hostIp: string;
	hostPort: string;
}

export interface MountInfo {
	type: string;
	source: string;
	destination: string;
	mode: string;
	rw: boolean;
	propagation: string;
}

export interface ContainerStats {
	cpu: {
		usage: number;
		systemUsage: number;
		onlineCpus: number;
		throttledTime: number;
	};
	memory: {
		usage: number;
		limit: number;
		stats: Record<string, number>;
	};
	network: Record<string, NetworkStats>;
	blockIO: {
		read: number;
		write: number;
	};
	pids: {
		current: number;
		limit?: number;
	};
}

export interface NetworkStats {
	rxBytes: number;
	rxPackets: number;
	rxErrors: number;
	rxDropped: number;
	txBytes: number;
	txPackets: number;
	txErrors: number;
	txDropped: number;
}

export interface LogOptions {
	follow?: boolean;
	stdout?: boolean;
	stderr?: boolean;
	since?: string;
	until?: string;
	timestamps?: boolean;
	tail?: number;
}

export interface ContainerFilter {
	name?: string;
	status?: string[];
	labels?: Record<string, string>;
	before?: string;
	since?: string;
}

export interface Image {
	id: string;
	repoTags: string[];
	repoDigests: string[];
	size: number;
	created: Date;
	labels?: Record<string, string>;
}

export interface ImageFilter {
	reference?: string;
	before?: string;
	since?: string;
	labels?: Record<string, string>;
}

export interface RuntimeCapabilities {
	supportsHealthChecks: boolean;
	supportsNetworking: boolean;
	supportsVolumes: boolean;
	supportedVolumeTypes: string[];
	supportedNetworkModes: string[];
	maxConcurrentContainers?: number;
}

export interface RuntimeHealth {
	status: "healthy" | "unhealthy" | "degraded";
	version?: string;
	apiVersion?: string;
	details?: Record<string, any>;
}

// Runtime adapter interface
export interface RuntimeAdapter {
	// Lifecycle Management
	create(spec: ContainerSpec): Promise<Container>;
	start(id: string): Promise<void>;
	stop(id: string, timeout?: number): Promise<void>;
	delete(id: string): Promise<void>;

	// State and Monitoring
	inspect(id: string): Promise<ContainerInfo>;
	logs(id: string, options?: LogOptions): Promise<ReadableStream>;
	stats(id: string): Promise<ContainerStats>;

	// Capability Discovery
	getCapabilities(): RuntimeCapabilities;
	healthCheck(): Promise<RuntimeHealth>;

	// Resource Management
	listContainers(filters?: ContainerFilter): Promise<Container[]>;
	listImages(filters?: ImageFilter): Promise<Image[]>;
}
