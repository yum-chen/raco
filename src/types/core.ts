/**
 * Core type definitions for RACO (Runtime-Agnostic Container Orchestrator)
 */

// Error handling types
export enum ErrorSeverity {
	INFO = "info",
	WARN = "warn",
	ERROR = "error",
	FATAL = "fatal",
}

export enum ErrorCategory {
	USER_ERROR = "user_error", // Invalid input, configuration errors
	RUNTIME_ERROR = "runtime_error", // Runtime unavailable, operation failed
	SYSTEM_FAULT = "system_fault", // Internal errors, resource exhaustion
}

export interface ErrorCode {
	code: string;
	severity: ErrorSeverity;
	category: ErrorCategory;
	retryable: boolean;
	message: string;
	context?: Record<string, any>;
	correlationId: string;
}

// Container specification types
export interface PortMapping {
	containerPort: number;
	hostPort?: number;
	protocol: "tcp" | "udp";
	hostIP?: string;
}

export interface VolumeMount {
	type: "bind" | "volume" | "tmpfs" | "configMap" | "secret";
	source: string;
	target: string;
	readOnly?: boolean;
	options?: Record<string, string>;
}

export interface ResourceRequirements {
	limits?: {
		cpu?: string;
		memory?: string;
		storage?: string;
	};
	requests?: {
		cpu?: string;
		memory?: string;
		storage?: string;
	};
}

export interface HealthCheckConfig {
	type: "http" | "tcp" | "exec";
	path?: string; // for HTTP
	port?: number; // for HTTP/TCP
	command?: string[]; // for exec
	initialDelaySeconds?: number;
	periodSeconds?: number;
	timeoutSeconds?: number;
	failureThreshold?: number;
	successThreshold?: number;
}

export interface SecurityContext {
	runAsUser?: number;
	runAsGroup?: number;
	runAsNonRoot?: boolean;
	capabilities?: {
		add?: string[];
		drop?: string[];
	};
	seLinuxOptions?: Record<string, string>;
}

export type RestartPolicy = "always" | "on-failure" | "unless-stopped" | "no";

export interface ContainerSpec {
	name: string;
	image: string;
	command?: string[];
	args?: string[];
	env?: Record<string, string>;
	ports?: PortMapping[];
	volumes?: VolumeMount[];
	resources?: ResourceRequirements;
	healthCheck?: HealthCheckConfig;
	securityContext?: SecurityContext;
	labels?: Record<string, string>;
	annotations?: Record<string, string>;
	dependsOn?: string[];
	restartPolicy?: RestartPolicy;
	replicas?: number;
}

// Fleet specification types
export interface NetworkSpec {
	name: string;
	driver: string;
	subnet?: string;
	gateway?: string;
	options?: Record<string, string>;
}

export interface VolumeSpec {
	name: string;
	driver: string;
	options?: Record<string, string>;
}

export interface PolicySpec {
	name: string;
	type: "security" | "resource" | "network";
	rules: Record<string, any>;
}

export interface FleetSpec {
	name: string;
	namespace?: string;
	containers: ContainerSpec[];
	networks?: NetworkSpec[];
	volumes?: VolumeSpec[];
	policies?: PolicySpec[];
	metadata?: Record<string, string>;
}
