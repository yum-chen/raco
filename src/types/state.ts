/**
 * State management types for RACO
 */

import type { Container, ContainerStats } from "./runtime.js";

// Resource usage tracking
export interface ResourceUsage {
	cpu: number;
	memory: number;
	storage?: number;
	network?: {
		rxBytes: number;
		txBytes: number;
	};
}

// Container state management
export interface ContainerState {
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
	resourceUsage?: ResourceUsage;
}

// Fleet state management
export interface ReconciliationStatus {
	desired: number;
	current: number;
	ready: number;
	lastReconciled: Date;
	errors?: string[];
}

export interface FleetState {
	name: string;
	containers: ContainerState[];
	status: "deploying" | "running" | "stopped" | "error";
	lastUpdated: Date;
	reconciliationStatus: ReconciliationStatus;
}

// Deployment tracking
export interface DeploymentStatus {
	phase: "pending" | "deploying" | "running" | "failed" | "succeeded";
	startTime: Date;
	completionTime?: Date;
	conditions: DeploymentCondition[];
	replicas: {
		desired: number;
		current: number;
		ready: number;
		available: number;
	};
}

export interface DeploymentCondition {
	type: string;
	status: "True" | "False" | "Unknown";
	lastUpdateTime: Date;
	lastTransitionTime: Date;
	reason?: string;
	message?: string;
}
