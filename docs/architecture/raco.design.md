# RACO Design Document

## Overview

RACO (Runtime-Agnostic Container Orchestrator) is a unified container orchestration system that provides a consistent interface for managing containers across multiple runtime environments. The system is built using TypeScript with Bun runtime and leverages KCL (Kubernetes Configuration Language) for strongly-typed configuration management.

The core design philosophy centers on runtime abstraction through a pluggable adapter pattern, enabling seamless operation across Podman (REST API), Apple Container (CLI), and Kubernetes (manifest generation) while maintaining consistent semantics and behavior.

## Architecture

### High-Level System Architecture

```mermaid
graph TB
    subgraph "User Interface Layer"
        CLI[CLI Tool]
        REST[REST API]
        SDK[TypeScript SDK]
    end
    
    subgraph "Core Orchestration Engine"
        FM[Fleet Manager]
        CM[Configuration Manager]
        SM[State Manager]
        PM[Policy Manager]
    end
    
    subgraph "Runtime Abstraction Layer"
        RAI[Runtime Adapter Interface]
        PA[Podman Adapter]
        ACA[Apple Container Adapter]
        KA[Kubernetes Adapter]
    end
    
    subgraph "Cross-Cutting Services"
        OM[Observability Manager]
        NM[Network Manager]
        VM[Volume Manager]
        RM[Resource Manager]
    end
    
    subgraph "External Systems"
        PODMAN[Podman Engine]
        APPLE[Apple Container]
        K8S[Kubernetes Cluster]
        ETCD[State Store]
    end
    
    CLI --> FM
    REST --> FM
    SDK --> FM
    
    FM --> RAI
    CM --> RAI
    SM --> ETCD
    PM --> RAI
    
    RAI --> PA
    RAI --> ACA
    RAI --> KA
    
    PA --> PODMAN
    ACA --> APPLE
    KA --> K8S
    
    FM --> OM
    FM --> NM
    FM --> VM
    FM --> RM
```

### Execution Model

RACO operates in two primary modes:

1. **CLI Mode**: Stateless execution for single operations and development workflows
2. **Daemon Mode**: Long-running service with persistent state management and continuous reconciliation

The system maintains a clear separation between stateless operations (container lifecycle) and stateful operations (fleet management, monitoring).

## Components and Interfaces

### Core Runtime Adapter Interface

The runtime adapter interface provides a unified abstraction over different container runtimes:

```typescript
interface RuntimeAdapter {
  // Lifecycle Management
  create(spec: ContainerSpec): Promise<Container>;
  start(id: string): Promise<void>;
  stop(id: string, timeout?: number): Promise<void>;
  delete(id: string): Promise<void>;
  
  // State and Monitoring
  inspect(id: string): Promise<ContainerInfo>;
  logs(id: string, options: LogOptions): Promise<ReadableStream>;
  stats(id: string): Promise<ContainerStats>;
  
  // Capability Discovery
  getCapabilities(): RuntimeCapabilities;
  healthCheck(): Promise<RuntimeHealth>;
  
  // Resource Management
  listContainers(filters?: ContainerFilter): Promise<Container[]>;
  listImages(filters?: ImageFilter): Promise<Image[]>;
}

interface RuntimeCapabilities {
  supportsHealthChecks: boolean;
  supportsNetworking: boolean;
  supportsVolumes: boolean;
  supportedVolumeTypes: string[];
  supportedNetworkModes: string[];
  maxConcurrentContainers?: number;
}
```

### Podman Adapter Implementation

The Podman adapter communicates with Podman's REST API over Unix sockets:

```typescript
class PodmanAdapter implements RuntimeAdapter {
  private client: HTTPClient;
  private socketPath: string;
  
  constructor(socketPath: string = '/run/user/1000/podman/podman.sock') {
    this.socketPath = socketPath;
    this.client = new HTTPClient({
      socketPath: this.socketPath,
      timeout: 30000
    });
  }
  
  async create(spec: ContainerSpec): Promise<Container> {
    // Validate spec against Podman capabilities
    await this.validateSpec(spec);
    
    // Convert RACO spec to Podman API format
    const podmanSpec = this.convertToPodmanSpec(spec);
    
    // Create container via REST API
    const response = await this.client.post('/containers/create', {
      body: JSON.stringify(podmanSpec),
      headers: { 'Content-Type': 'application/json' }
    });
    
    const result = await response.json();
    return this.convertToRACOContainer(result);
  }
  
  async start(id: string): Promise<void> {
    // Check current state for idempotency
    const container = await this.inspect(id);
    if (container.state === 'running') {
      return; // Already running
    }
    
    await this.client.post(`/containers/${id}/start`);
    
    // Wait for health checks if configured
    await this.waitForHealthy(id);
  }
  
  private async waitForHealthy(id: string, timeout: number = 30000): Promise<void> {
    const startTime = Date.now();
    
    while (Date.now() - startTime < timeout) {
      const container = await this.inspect(id);
      
      if (container.state === 'running') {
        if (!container.healthCheck) {
          return; // No health check configured
        }
        
        if (container.healthCheck.status === 'healthy') {
          return; // Health check passed
        }
      }
      
      await new Promise(resolve => setTimeout(resolve, 1000));
    }
    
    throw new Error(`Container ${id} failed to become healthy within ${timeout}ms`);
  }
  
  getCapabilities(): RuntimeCapabilities {
    return {
      supportsHealthChecks: true,
      supportsNetworking: true,
      supportsVolumes: true,
      supportedVolumeTypes: ['bind', 'volume', 'tmpfs'],
      supportedNetworkModes: ['bridge', 'host', 'none', 'container'],
      maxConcurrentContainers: undefined // No hard limit
    };
  }
}
```

### Apple Container Adapter Implementation

The Apple Container adapter executes CLI commands and parses output:

```typescript
class AppleContainerAdapter implements RuntimeAdapter {
  private binaryPath: string;
  private vmNetMode: string;
  
  constructor(vmNetMode: string = 'shared') {
    this.binaryPath = '/usr/local/bin/container';
    this.vmNetMode = vmNetMode;
  }
  
  async create(spec: ContainerSpec): Promise<Container> {
    // Validate macOS version and Apple Silicon
    await this.validateEnvironment();
    
    // Build container CLI command
    const args = [
      'create',
      '--name', spec.name,
      '--vmnet-mode', this.vmNetMode
    ];
    
    // Add environment variables
    for (const [key, value] of Object.entries(spec.env || {})) {
      args.push('-e', `${key}=${value}`);
    }
    
    // Add volume mounts (VirtioFS only)
    for (const volume of spec.volumes || []) {
      if (volume.type === 'bind') {
        args.push('-v', `${volume.source}:${volume.target}`);
      }
    }
    
    // Add resource limits
    if (spec.resources?.limits?.memory) {
      args.push('--memory', spec.resources.limits.memory);
    }
    
    if (spec.resources?.limits?.cpu) {
      args.push('--cpus', spec.resources.limits.cpu);
    }
    
    args.push(spec.image);
    if (spec.command) {
      args.push(...spec.command);
    }
    
    // Execute container create command
    const result = await this.executeCommand(args);
    const containerId = result.stdout.trim();
    
    return {
      id: containerId,
      name: spec.name,
      state: 'created',
      runtime: 'apple-container',
      image: spec.image
    };
  }
  
  async start(id: string): Promise<void> {
    // Check if already running
    const container = await this.inspect(id);
    if (container.state === 'running') {
      return;
    }
    
    await this.executeCommand(['start', id]);
  }
  
  async stop(id: string, timeout: number = 10): Promise<void> {
    await this.executeCommand(['stop', '--time', timeout.toString(), id]);
  }
  
  async delete(id: string): Promise<void> {
    // Stop if running
    try {
      await this.stop(id);
    } catch (error) {
      // Ignore if already stopped
    }
    
    await this.executeCommand(['rm', id]);
  }
  
  private async executeCommand(args: string[]): Promise<{stdout: string, stderr: string}> {
    const process = Bun.spawn([this.binaryPath, ...args], {
      stdout: 'pipe',
      stderr: 'pipe'
    });
    
    const stdout = await new Response(process.stdout).text();
    const stderr = await new Response(process.stderr).text();
    
    const exitCode = await process.exited;
    
    if (exitCode !== 0) {
      throw new Error(`Apple Container command failed: ${stderr}`);
    }
    
    return { stdout, stderr };
  }
  
  private async validateEnvironment(): Promise<void> {
    // Check for Apple Silicon
    const arch = await this.executeCommand(['uname', '-m']);
    if (!arch.stdout.includes('arm64')) {
      throw new Error('Apple Container requires Apple Silicon (arm64)');
    }
    
    // Check macOS version
    const version = await this.executeCommand(['sw_vers', '-productVersion']);
    const versionNumber = parseFloat(version.stdout.trim());
    if (versionNumber < 15.0) {
      throw new Error('Apple Container requires macOS 15.0 or later');
    }
  }
  
  getCapabilities(): RuntimeCapabilities {
    return {
      supportsHealthChecks: false, // Limited health check support
      supportsNetworking: true,
      supportsVolumes: true,
      supportedVolumeTypes: ['bind'], // VirtioFS only
      supportedNetworkModes: ['shared', 'bridged', 'host'],
      maxConcurrentContainers: 10 // Reasonable limit for local development
    };
  }
}
```

### Kubernetes Adapter Implementation

The Kubernetes adapter generates manifests rather than directly managing containers:

```typescript
class KubernetesAdapter implements RuntimeAdapter {
  private outputPath: string;
  private namespace: string;
  
  constructor(outputPath: string = './k8s-manifests', namespace: string = 'default') {
    this.outputPath = outputPath;
    this.namespace = namespace;
  }
  
  async create(spec: ContainerSpec): Promise<Container> {
    // Generate Kubernetes Deployment manifest
    const deployment = this.generateDeployment(spec);
    
    // Generate Service manifest if ports are exposed
    const service = spec.ports ? this.generateService(spec) : null;
    
    // Write manifests to files
    const deploymentPath = `${this.outputPath}/${spec.name}-deployment.yaml`;
    const servicePath = service ? `${this.outputPath}/${spec.name}-service.yaml` : null;
    
    await Bun.write(deploymentPath, this.toYAML(deployment));
    if (service && servicePath) {
      await Bun.write(servicePath, this.toYAML(service));
    }
    
    return {
      id: `${this.namespace}/${spec.name}`,
      name: spec.name,
      state: 'created',
      runtime: 'kubernetes',
      image: spec.image,
      metadata: {
        deploymentPath,
        servicePath
      }
    };
  }
  
  private generateDeployment(spec: ContainerSpec): any {
    return {
      apiVersion: 'apps/v1',
      kind: 'Deployment',
      metadata: {
        name: spec.name,
        namespace: this.namespace,
        labels: {
          'app.kubernetes.io/name': spec.name,
          'app.kubernetes.io/managed-by': 'raco'
        }
      },
      spec: {
        replicas: spec.replicas || 1,
        selector: {
          matchLabels: {
            'app.kubernetes.io/name': spec.name
          }
        },
        template: {
          metadata: {
            labels: {
              'app.kubernetes.io/name': spec.name
            }
          },
          spec: {
            containers: [{
              name: spec.name,
              image: spec.image,
              command: spec.command,
              env: this.convertEnvVars(spec.env),
              ports: this.convertPorts(spec.ports),
              resources: this.convertResources(spec.resources),
              volumeMounts: this.convertVolumeMounts(spec.volumes),
              livenessProbe: this.convertHealthCheck(spec.healthCheck),
              readinessProbe: this.convertHealthCheck(spec.healthCheck)
            }],
            volumes: this.convertVolumes(spec.volumes)
          }
        }
      }
    };
  }
  
  getCapabilities(): RuntimeCapabilities {
    return {
      supportsHealthChecks: true,
      supportsNetworking: true,
      supportsVolumes: true,
      supportedVolumeTypes: ['configMap', 'secret', 'persistentVolumeClaim', 'emptyDir'],
      supportedNetworkModes: ['cluster', 'host'],
      maxConcurrentContainers: undefined // Cluster-dependent
    };
  }
  
  // Note: Kubernetes adapter generates manifests but doesn't directly manage runtime
  async start(id: string): Promise<void> {
    throw new Error('Kubernetes adapter generates manifests. Use kubectl apply to deploy.');
  }
  
  async stop(id: string): Promise<void> {
    throw new Error('Kubernetes adapter generates manifests. Use kubectl delete to remove.');
  }
}
```

## Data Models

### Core Container Specification

```typescript
interface ContainerSpec {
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
}

interface PortMapping {
  containerPort: number;
  hostPort?: number;
  protocol: 'tcp' | 'udp';
  hostIP?: string;
}

interface VolumeMount {
  type: 'bind' | 'volume' | 'tmpfs' | 'configMap' | 'secret';
  source: string;
  target: string;
  readOnly?: boolean;
  options?: Record<string, string>;
}

interface ResourceRequirements {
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

interface HealthCheckConfig {
  type: 'http' | 'tcp' | 'exec';
  path?: string; // for HTTP
  port?: number; // for HTTP/TCP
  command?: string[]; // for exec
  initialDelaySeconds?: number;
  periodSeconds?: number;
  timeoutSeconds?: number;
  failureThreshold?: number;
  successThreshold?: number;
}
```

### Fleet Configuration

```typescript
interface FleetSpec {
  name: string;
  namespace?: string;
  containers: ContainerSpec[];
  networks?: NetworkSpec[];
  volumes?: VolumeSpec[];
  policies?: PolicySpec[];
  metadata?: Record<string, string>;
}

interface NetworkSpec {
  name: string;
  driver: string;
  subnet?: string;
  gateway?: string;
  options?: Record<string, string>;
}

interface VolumeSpec {
  name: string;
  driver: string;
  options?: Record<string, string>;
}
```

### State Management Models

```typescript
interface ContainerState {
  id: string;
  name: string;
  state: 'created' | 'running' | 'stopped' | 'error';
  runtime: string;
  image: string;
  startedAt?: Date;
  finishedAt?: Date;
  exitCode?: number;
  error?: string;
  healthStatus?: 'healthy' | 'unhealthy' | 'starting';
  resourceUsage?: ResourceUsage;
}

interface FleetState {
  name: string;
  containers: ContainerState[];
  status: 'deploying' | 'running' | 'stopped' | 'error';
  lastUpdated: Date;
  reconciliationStatus: ReconciliationStatus;
}

interface ReconciliationStatus {
  desired: number;
  current: number;
  ready: number;
  lastReconciled: Date;
  errors?: string[];
}
```

Now I need to use the prework tool to analyze the acceptance criteria before writing the Correctness Properties section:

<function_calls>
<invoke name="prework">
<parameter name="featureName">raco

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system—essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Correctness Scope

These properties guarantee functional correctness and behavioral consistency but do not guarantee:
- Performance characteristics or SLA timing
- External runtime bugs or limitations  
- Resource availability or system capacity
- Network connectivity or external service availability

### Property Reflection

After analyzing all acceptance criteria, I identified several areas where properties can be consolidated to eliminate redundancy:

- **Configuration round-trip properties**: Multiple criteria about parsing, printing, and validation can be combined into comprehensive round-trip properties
- **Error handling properties**: Standardized error handling across different components can be unified
- **State persistence properties**: Container and fleet state persistence can be combined into general persistence properties
- **Resource management properties**: CPU, memory, and other resource constraints follow similar patterns

### Core System Properties

#### Configuration & Schema

**Property 1: Configuration Round-Trip Consistency**
*For any* valid RACO configuration object, parsing then pretty-printing then parsing again SHALL produce a semantically equivalent configuration object with canonical ordering and normalization applied
**Validates: Requirements 1.8**

**Property 2: Schema Validation Completeness**
*For any* configuration file, the KCL parser SHALL either successfully validate it against RACO_Core_Schema or return a standardized error with line number information
**Validates: Requirements 1.1, 1.2**

#### Runtime Abstraction

**Property 3: Runtime Adapter Interface Completeness**
*For any* registered runtime adapter, it SHALL implement all required interface methods as defined in the RuntimeAdapter interface
**Validates: Requirements 2.1, 2.2, 2.3**

**Property 4: Container Operation Idempotency**
*For any* container with stable logical identity and under stable external conditions, performing any lifecycle operation (create, start, stop) multiple times SHALL have the same effect as performing it once
**Validates: Requirements 3.2**

**Property 5: Capability Discovery Semantic Truthfulness**
*For any* runtime adapter, the reported capabilities SHALL accurately reflect the actual features supported by the underlying runtime, and system behavior SHALL adjust accordingly when capabilities are limited
**Validates: Requirements 13.7, 2.9**

#### Fleet Orchestration

**Property 6: Dependency Resolution Correctness**
*For any* fleet with container dependencies, the Fleet_Manager SHALL start containers in an order that respects all dependency relationships (topological ordering)
**Validates: Requirements 4.1, 4.3**

**Property 7: Reconciliation Convergence**
*For any* divergence between desired fleet state and observed state, the system SHALL converge to desired state or report a terminal error within bounded retry attempts
**Validates: Requirements 4.2, 3.3**

#### State & Persistence

**Property 8: State Persistence Across Restarts**
*For any* managed container or fleet, its state information SHALL persist across daemon restarts, be accurately restored, and not exhibit spurious state transitions during restoration
**Validates: Requirements 3.7, 4.7**

**Property 9: System Operation Idempotency**
*For any* system operation including manifest generation, state restoration, and fleet application, performing the operation multiple times SHALL have the same effect as performing it once
**Validates: Requirements 3.2**

#### Security & Isolation

**Property 10: Security Policy Enforcement**
*For any* container specification that violates configured security policies, the Policy_Engine SHALL reject the specification before deployment
**Validates: Requirements 7.3**

**Property 11: Network Isolation Correctness**
*For any* two containers assigned to different isolated networks, they SHALL not be able to communicate unless explicitly connected
**Validates: Requirements 8.1, 8.4**

#### Resource Management

**Property 12: Resource Constraint Enforcement**
*For any* container with specified resource limits, the system SHALL enforce those limits through the underlying runtime and reject requests that exceed available system resources
**Validates: Requirements 5.1, 5.2, 5.3**

**Property 13: Volume Lifecycle Management**
*For any* named volume, it SHALL persist after container deletion unless explicitly requested to be removed, while temporary volumes SHALL be cleaned up automatically
**Validates: Requirements 9.5, 9.4**

**Property 14: Health Check Integration**
*For any* container with configured health checks, the system SHALL not report the container as successfully started until health checks pass or timeout
**Validates: Requirements 3.4, 6.1**

#### Integration & Extensibility

**Property 15: API Interface Completeness**
*For any* core system operation (lifecycle, inspect, logs, deploy), it SHALL be available through both CLI and REST API interfaces with functionally equivalent behavior
**Validates: Requirements 12.1**

**Property 16: Error Classification Consistency**
*For any* error condition, the system SHALL classify it correctly as user error, runtime error, or system fault with appropriate severity level and retryability flag
**Validates: Requirements 12.2, 12.3, 12.4**

**Property 17: Plugin System Compatibility**
*For any* custom runtime adapter loaded through the plugin system, it SHALL integrate seamlessly with the core system if it implements the required interface
**Validates: Requirements 13.3**

**Property 18: Configuration Template Parameterization**
*For any* configuration template with parameters, different parameter values SHALL produce different but valid configuration outputs
**Validates: Requirements 13.4**

**Property 19: Multi-Format Export Consistency** *(Deferred - Non-MVP)*
*For any* configuration exported in different formats (YAML, JSON, Docker Compose), the semantic meaning SHALL remain equivalent across all formats
**Validates: Requirements 13.5**

### Runtime-Specific Properties

**Property 20: Podman REST API Communication**
*For any* Podman adapter operation, communication SHALL occur via REST API over Unix sockets with proper error handling and timeout management
**Validates: Requirements 2.4**

**Property 21: Apple Container CLI Execution**
*For any* Apple Container adapter operation on macOS systems, it SHALL execute appropriate CLI commands with correct vmnet configuration and environment validation
**Validates: Requirements 2.5, 8.5**

**Property 22: Kubernetes Manifest Generation**
*For any* container specification processed by the Kubernetes adapter, it SHALL generate valid Kubernetes YAML manifests that conform to the Kubernetes API schema
**Validates: Requirements 2.6**

**Property 23: Apple Container VirtioFS Configuration**
*For any* volume mount when using Apple Container runtime, the system SHALL configure VirtioFS appropriately for directory sharing
**Validates: Requirements 9.2**

## Error Handling

### Standardized Error Taxonomy

RACO implements a comprehensive error classification system:

```typescript
enum ErrorSeverity {
  INFO = 'info',
  WARN = 'warn', 
  ERROR = 'error',
  FATAL = 'fatal'
}

enum ErrorCategory {
  USER_ERROR = 'user_error',      // Invalid input, configuration errors
  RUNTIME_ERROR = 'runtime_error', // Runtime unavailable, operation failed
  SYSTEM_FAULT = 'system_fault'    // Internal errors, resource exhaustion
}

interface ErrorCode {
  code: string;
  severity: ErrorSeverity;
  category: ErrorCategory;
  retryable: boolean;
  message: string;
  context?: Record<string, any>;
  correlationId: string;
}
```

### Error Handling Patterns

1. **Graceful Degradation**: When a preferred runtime is unavailable, the system provides opt-in fallback with explicit feature degradation reporting
2. **Correlation Tracking**: All errors include correlation IDs for distributed tracing
3. **Context Preservation**: Error messages include relevant context (line numbers, resource names, operation details)
4. **Retry Guidance**: Errors indicate whether the operation is retryable and suggest appropriate backoff strategies

## Testing Strategy

### Dual Testing Approach

RACO employs both unit testing and property-based testing for comprehensive coverage:

**Unit Tests**:
- Specific examples and edge cases
- Integration points between components  
- Error conditions and boundary cases
- Runtime-specific adapter behavior
- CLI and API interface validation

**Property-Based Tests**:
- Universal properties across all inputs
- Configuration parsing and validation
- Container lifecycle operations
- Fleet orchestration behavior
- Resource management and constraints
- State persistence and recovery

### Property-Based Testing Configuration

- **Framework**: fast-check for TypeScript property-based testing
- **Iterations**: Minimum 100 iterations per property test
- **Test Tagging**: Each property test references its design document property
- **Tag Format**: `Feature: raco, Property {number}: {property_text}`

Example property test structure:

```typescript
import fc from 'fast-check';

describe('RACO Configuration Properties', () => {
  test('Property 1: Configuration Round-Trip Consistency', () => {
    // Feature: raco, Property 1: Configuration Round-Trip Consistency
    fc.assert(fc.property(
      validConfigurationArbitrary(),
      (config) => {
        const parsed = parseConfiguration(config);
        const printed = prettyPrintConfiguration(parsed);
        const reparsed = parseConfiguration(printed);
        
        expect(reparsed).toEqual(parsed);
      }
    ), { numRuns: 100 });
  });
  
  test('Property 4: Container Operation Idempotency', () => {
    // Feature: raco, Property 4: Container Operation Idempotency
    fc.assert(fc.property(
      containerSpecArbitrary(),
      async (spec) => {
        const adapter = new MockRuntimeAdapter();
        
        // Perform operation twice
        const result1 = await adapter.create(spec);
        const result2 = await adapter.create(spec);
        
        // Should have same effect
        expect(result1).toEqual(result2);
      }
    ), { numRuns: 100 });
  });
});
```

### Testing Coverage Strategy

1. **Configuration Layer**: Round-trip properties, schema validation, parameter substitution
2. **Runtime Adapters**: Capability discovery, operation idempotency, error handling
3. **Fleet Management**: Dependency resolution, state reconciliation, rolling updates
4. **Cross-Cutting Concerns**: Security policies, resource management, observability
5. **Integration Points**: API compatibility, SDK functionality, webhook delivery

The combination of unit tests for specific scenarios and property tests for universal behaviors ensures both concrete correctness and general system reliability.