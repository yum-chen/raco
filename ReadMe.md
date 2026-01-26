# Runtime-Agnostic Container Orchestrator (RACO)

A unified container orchestration system that provides a consistent interface for managing containers across multiple runtime environments using KCL (Kubernetes Configuration Language) for strongly-typed configuration.

## Quick Start

### Running the Demo

To see RACO in action with example configurations:

```bash
# Run all examples
bun start

# Run a specific example
bun run demo container-simple.k

# Run the RACO demo configuration
bun run demo raco-demo.k

# Show help
bun run demo --help
```

### Available Examples

- `raco-standalone.k` - Complete standalone RACO demo with inline schema
- `container-simple.k` - Basic nginx container configuration
- `container-with-extensions.k` - Container with runtime-specific extensions
- `fleet-webapp.k` - Multi-container web application stack
- `raco-demo.k` - RACO demonstration configuration (requires schema imports)

### Example Output

When you run `bun start`, you'll see both the KCL execution results and RACO's analysis:

```
🚀 RACO Demo - Runtime-Agnostic Container Orchestrator

📄 Processing: raco-standalone.k
==================================================
Configuration Content (preview):
# RACO Standalone Demo Configuration
# This example demonstrates RACO's core capabilities with inline schema
...

🚀 Executing KCL Configuration...
✅ KCL execution successful!
KCL Output:
config:
  version: v1.0.0
  kind: Container
  metadata:
    name: raco-demo-web
    labels:
      app: raco-demo
      component: web
      managed-by: raco
  spec:
    name: raco-demo-web
    image: nginx:alpine
    ports:
    - containerPort: 80
      hostPort: 8080
      protocol: tcp
    env:
      NGINX_HOST: localhost
      NGINX_PORT: '80'
      RACO_DEMO: 'true'
    resources:
      limits:
        cpu: 500m
        memory: 256Mi
    healthCheck:
      type: http
      path: /
      port: 80
      initialDelaySeconds: 5
      periodSeconds: 10
    restartPolicy: always

🔍 RACO Configuration Analysis...
✅ RACO parsing successful!
RACO Parse Metadata:
  - Schema Version: v1.0.0
  - Parse Time: 5ms
  - Warnings: 0

📋 RACO Parsed Configuration:
  - Kind: Container
  - Version: v1.0.0
  - Name: raco-demo-web

Container Details:
  - Name: raco-demo-web
  - Image: nginx:alpine
  - Ports: 80/tcp
  - Environment Variables: 3
  - Resource Limits: Yes

🔄 Testing Round-Trip Conversion...
✅ Round-trip consistency: PASSED

🎯 RACO Processing Summary:
  - Configuration Type: Container
  - Schema Validation: ✅ Passed
  - Runtime Compatibility: Multi-runtime (Podman, Apple Container, Kubernetes)
  - Deployment Target: Single container
  - Resource Management: Enabled
  - Next Steps: Ready for deployment with 'raco deploy <config>'
```

## Development

### Running Tests

```bash
# Run all tests
bun test

# Run tests in watch mode
bun test:watch

# Run specific test file
bun test src/config/parser.test.ts
```

### Formatting Code

```bash
# Format all code
bun run format

# Format only JavaScript/TypeScript
bun run format:js

# Format only KCL files
bun run format:kcl
```

### Scripts

- `bun start` - Run the RACO demo with all examples
- `bun run demo <file>` - Run demo with specific configuration file
- `bun test` - Run test suite
- `bun run format` - Format all code
- `bun run start:kcl` - Run the original KCL example (app/main.k)

## Architecture Overview

RACO provides a unified interface for container orchestration across multiple runtimes:

- **KCL Configuration**: Strongly-typed configuration with built-in validation
- **Runtime Adapters**: Pluggable adapters for Podman, Apple Container, and Kubernetes
- **Schema Validation**: Comprehensive validation with detailed error reporting
- **Multi-Runtime Support**: Deploy the same configuration to different container runtimes

### Key Features

- ✅ **Strongly-typed configurations** using KCL schema validation
- ✅ **Multi-runtime compatibility** (Podman, Apple Container, Kubernetes)
- ✅ **Property-based testing** for correctness guarantees
- ✅ **Round-trip consistency** for configuration parsing and printing
- ✅ **Comprehensive error handling** with standardized error codes
- ✅ **Fleet orchestration** with dependency management
- 🚧 **Runtime adapters** (in development)
- 🚧 **CLI interface** (planned)
- 🚧 **REST API** (planned)

## Configuration Examples

### Simple Container

```kcl
# examples/container-simple.k
import .schemas.core

config: core.RACOConfiguration = {
    version = "v1.0.0"
    kind = "Container"
    metadata = {
        name = "nginx-web"
        labels = {
            "app" = "nginx"
            "version" = "1.0"
        }
    }
    spec = {
        name = "nginx-web"
        image = "nginx:latest"
        ports = [{
            containerPort = 80
            protocol = "tcp"
        }]
        resources = {
            limits = {
                cpu = "500m"
                memory = "512Mi"
            }
        }
    }
}
```

### Multi-Container Fleet

```kcl
# examples/fleet-webapp.k
import .schemas.core

config: core.RACOConfiguration = {
    version = "v1.0.0"
    kind = "Fleet"
    spec = {
        name = "webapp-stack"
        containers = [
            {
                name = "web"
                image = "nginx:latest"
                dependsOn = ["api"]
            }
            {
                name = "api"
                image = "node:18-alpine"
                dependsOn = ["db"]
                healthCheck = {
                    type = "http"
                    path = "/health"
                    port = 3000
                }
            }
            {
                name = "db"
                image = "postgres:13"
                volumes = [{
                    type = "volume"
                    source = "postgres-data"
                    target = "/var/lib/postgresql/data"
                }]
            }
        ]
    }
}
```

## Project Status

RACO is currently in active development. The core configuration management and schema validation system is implemented and tested. Runtime adapters and orchestration features are being developed according to the [implementation plan](.kiro/specs/raco/tasks.md).

### Completed Features

- ✅ KCL schema definition and validation
- ✅ Configuration parsing with error reporting
- ✅ Property-based testing framework
- ✅ Round-trip configuration consistency
- ✅ TypeScript type definitions
- ✅ Comprehensive test suite

### In Development

- 🚧 Runtime adapter system
- 🚧 Container lifecycle management
- 🚧 Fleet orchestration
- 🚧 CLI interface
- 🚧 REST API

See the [tasks.md](.kiro/specs/raco/tasks.md) file for the complete implementation roadmap.

---

## Executive Summary: 

**API Architecture:**
- Dual API surface: Docker-compatible endpoint at root path and Podman-native Libpod API at /libpod path, exposed via systemd socket activation using Unix sockets like /run/user/UID/podman/podman.sock
- Accessible via HTTP over Unix sockets (e.g., curl --unix-socket /run/podman/podman.sock http://d/v1.0.0/libpod/info)
- Can expose TCP endpoints for remote access, though strongly discouraged without mutual TLS authentication

**Security Model:**
Security is based on Unix socket file permissions; the API grants full access to Podman's capabilities and should be treated as allowing arbitrary code execution, making network exposure without mutual TLS highly dangerous.

---

## Comprehensive Runtime Comparison Matrix

| Runtime | API Type | Transport | Governance | OCI Compliance | Primary Use Case |
|---------|----------|-----------|------------|----------------|------------------|
| **Podman** | REST (HTTP) + CLI | Unix socket / TCP | Red Hat → CNCF (sandbox) | Full OCI | Developer workstations, rootless |
| **containerd** | gRPC (CRI) | Unix socket | CNCF (graduated) | Full OCI | Kubernetes runtime |
| **Apple Container** | CLI + Swift frameworks | Process exec / gRPC (internal) | Apple Inc. | OCI images only | macOS local development |
| **Docker** | REST (HTTP) | Unix socket / TCP | Docker Inc. (Mirantis acquisition) | Full OCI | Legacy deployments |
| **CRI-O** | gRPC (CRI) | Unix socket | CNCF (Red Hat-backed) | Full OCI | OpenShift, Kubernetes |

**Key Observations:**

1. **Podman = Docker API compatibility** by design—can be a drop-in Docker replacement
2. **containerd/CRI-O = Kubernetes-centric**, not general-purpose container APIs
3. Container Runtime Interface (CRI) defines the gRPC protocol between kubelet and container runtime, designed specifically for Kubernetes integration rather than general container orchestration
4. **Apple Container = macOS-exclusive**, no cross-platform portability

---

## Principal Architect Design: Production-Grade RACO

### Design Philosophy

As a **Principal System Architect**, I would approach this with these core tenets:

1. **Separation of Concerns**: Adapter pattern isolates runtime-specific implementation
2. **12-Factor Methodology**: Stateless adapters, configuration via environment
3. **Observability-First**: Structured logging, metrics, distributed tracing from day one
4. **Security by Design**: Least privilege, defense in depth, zero-trust networking
5. **Operational Excellence**: Self-healing, graceful degradation, chaos engineering-ready

### High-Level Architecture (Revised)

```
┌─────────────────────────────────────────────────────────────┐
│  Application Layer (User-Facing)                            │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐      │
│  │ CLI Tool     │  │ REST API     │  │ gRPC Service │      │
│  │ (cobra)      │  │ (Gin/Fiber)  │  │ (protobuf)   │      │
│  └──────────────┘  └──────────────┘  └──────────────┘      │
└────────────────────────────┬────────────────────────────────┘
                             │
┌────────────────────────────▼────────────────────────────────┐
│  Orchestration Engine (Core Business Logic)                 │
│  ┌──────────────────────────────────────────────────────┐   │
│  │ Fleet Manager                                        │   │
│  │  • Dependency graph resolution (topological sort)    │   │
│  │  • State machine (FSM) for lifecycle management      │   │
│  │  • Event-driven architecture (pub/sub)               │   │
│  └──────────────────────────────────────────────────────┘   │
│  ┌──────────────────────────────────────────────────────┐   │
│  │ Policy Engine                                        │   │
│  │  • Admission control (resource quotas, limits)       │   │
│  │  • RBAC / AuthZ (OPA / Cedar integration)            │   │
│  │  • Network policies (declarative firewall rules)     │   │
│  └──────────────────────────────────────────────────────┘   │
│  ┌──────────────────────────────────────────────────────┐   │
│  │ Scheduler                                            │   │
│  │  • Resource-aware placement (bin packing)            │   │
│  │  • Affinity/anti-affinity rules                      │   │
│  │  • Multi-constraint optimization (CPU, mem, I/O)     │   │
│  └──────────────────────────────────────────────────────┘   │
└────────────────────────────┬────────────────────────────────┘
                             │
┌────────────────────────────▼────────────────────────────────┐
│  Adapter Abstraction Layer                                  │
│  ┌──────────────────────────────────────────────────────┐   │
│  │ Runtime Interface (Go interface / Rust trait)        │   │
│  │   type Runtime interface {                           │   │
│  │     Create(ctx, spec) (*Container, error)            │   │
│  │     Start(ctx, id) error                             │   │
│  │     Stop(ctx, id, timeout) error                     │   │
│  │     Delete(ctx, id) error                            │   │
│  │     Logs(ctx, id, opts) (io.ReadCloser, error)       │   │
│  │     Exec(ctx, id, cmd) (*ExecSession, error)         │   │
│  │     Stats(ctx, id) (*Stats, error)                   │   │
│  │     Inspect(ctx, id) (*ContainerInfo, error)         │   │
│  │   }                                                   │   │
│  └──────────────────────────────────────────────────────┘   │
└────────────────────────────┬────────────────────────────────┘
                             │
┌────────────────────────────▼────────────────────────────────┐
│  Runtime Adapters (Implementation Layer)                    │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────┐    │
│  │ Podman   │  │ Apple    │  │ containerd│  │Kubernetes│    │
│  │ Adapter  │  │ Container│  │ (CRI)    │  │ CRD Gen  │    │
│  │          │  │ Adapter  │  │ Adapter  │  │ Adapter  │    │
│  │ REST API │  │ CLI/Swift│  │ gRPC/CRI │  │ client-go│    │
│  └──────────┘  └──────────┘  └──────────┘  └──────────┘    │
└────────────────────────────┬────────────────────────────────┘
                             │
┌────────────────────────────▼────────────────────────────────┐
│  Cross-Cutting Concerns                                     │
│  ┌────────────┐ ┌────────────┐ ┌────────────┐              │
│  │ Observ.    │ │ Storage    │ │ Networking │              │
│  │ • Metrics  │ │ • State DB │ │ • CNI      │              │
│  │ • Tracing  │ │ • Volumes  │ │ • DNS      │              │
│  │ • Logging  │ │ • Secrets  │ │ • LB       │              │
│  └────────────┘ └────────────┘ └────────────┘              │
└─────────────────────────────────────────────────────────────┘
```

---

## Implementation Strategy 

### 1. **Language Selection**

**KCL + TypeScript**: Use **Bun runtime** for native performance with TypeScript + FFI to native libraries

### 2. **Adapter Implementation Details**

#### **Podman Adapter (Production-Grade)**

```go
package adapters

import (
    "context"
    "fmt"
    "io"
    "net"
    "net/http"
    "time"
    
    "github.com/containers/podman/v5/pkg/bindings"
    "github.com/containers/podman/v5/pkg/bindings/containers"
    "github.com/containers/podman/v5/pkg/bindings/images"
)

type PodmanAdapter struct {
    client  *http.Client
    conn    context.Context
    socket  string
    timeout time.Duration
}

func NewPodmanAdapter(socketPath string) (*PodmanAdapter, error) {
    // Use Unix socket for security
    httpClient := &http.Client{
        Transport: &http.Transport{
            DialContext: func(ctx context.Context, _, _ string) (net.Conn, error) {
                return (&net.Dialer{}).DialContext(ctx, "unix", socketPath)
            },
        },
        Timeout: 30 * time.Second,
    }
    
    // Create Podman bindings connection
    conn, err := bindings.NewConnection(context.Background(), 
        fmt.Sprintf("unix://%s", socketPath))
    if err != nil {
        return nil, fmt.Errorf("podman connection failed: %w", err)
    }
    
    return &PodmanAdapter{
        client:  httpClient,
        conn:    conn,
        socket:  socketPath,
        timeout: 30 * time.Second,
    }, nil
}

func (p *PodmanAdapter) Create(ctx context.Context, spec *ContainerSpec) (*Container, error) {
    // Input validation
    if err := spec.Validate(); err != nil {
        return nil, fmt.Errorf("invalid spec: %w", err)
    }
    
    // Pull image if not present (idempotent)
    if _, err := images.Pull(p.conn, spec.Image, &images.PullOptions{
        Policy: "missing", // Only pull if missing
    }); err != nil {
        return nil, fmt.Errorf("image pull failed: %w", err)
    }
    
    // Create container via Podman bindings (not raw HTTP)
    createOpts := &containers.CreateOptions{
        Name:    &spec.Name,
        Command: spec.Command,
        Env:     spec.Env,
    }
    
    resp, err := containers.CreateWithSpec(p.conn, &spec.Spec, createOpts)
    if err != nil {
        return nil, fmt.Errorf("container creation failed: %w", err)
    }
    
    return &Container{
        ID:      resp.ID,
        Name:    spec.Name,
        State:   "created",
        Runtime: "podman",
    }, nil
}

func (p *PodmanAdapter) Start(ctx context.Context, id string) error {
    // Idempotency: check current state first
    inspect, err := containers.Inspect(p.conn, id, &containers.InspectOptions{})
    if err != nil {
        return fmt.Errorf("inspect failed: %w", err)
    }
    
    if inspect.State.Running {
        return nil // Already running, no-op
    }
    
    if err := containers.Start(p.conn, id, &containers.StartOptions{}); err != nil {
        return fmt.Errorf("start failed: %w", err)
    }
    
    // Wait for healthy state with timeout
    return p.waitForHealthy(ctx, id, 10*time.Second)
}

func (p *PodmanAdapter) Logs(ctx context.Context, id string, opts LogOptions) (io.ReadCloser, error) {
    logOpts := &containers.LogOptions{
        Follow: &opts.Follow,
        Tail:   &opts.Tail,
        Since:  &opts.Since,
    }
    
    return containers.Logs(p.conn, id, logOpts)
}

// Health check helper
func (p *PodmanAdapter) waitForHealthy(ctx context.Context, id string, timeout time.Duration) error {
    ctx, cancel := context.WithTimeout(ctx, timeout)
    defer cancel()
    
    ticker := time.NewTicker(500 * time.Millisecond)
    defer ticker.Stop()
    
    for {
        select {
        case <-ctx.Done():
            return fmt.Errorf("timeout waiting for container health")
        case <-ticker.C:
            inspect, err := containers.Inspect(p.conn, id, nil)
            if err != nil {
                return err
            }
            if inspect.State.Running && inspect.State.Health.Status == "healthy" {
                return nil
            }
        }
    }
}
```

**Key Production Features:**
- Uses official `podman/v5/pkg/bindings` library (not raw HTTP)
- Idempotency: operations safe to retry
- Health checks with configurable timeouts
- Context-aware cancellation
- Structured error wrapping

#### **Apple Container Adapter**

```go
package adapters

import (
    "context"
    "fmt"
    "os/exec"
    "strings"
)

type AppleContainerAdapter struct {
    binaryPath string
    vmNetMode  string // "shared" | "bridged" | "host"
}

func NewAppleContainerAdapter(vmNetMode string) (*AppleContainerAdapter, error) {
    // Verify container binary exists
    path, err := exec.LookPath("container")
    if err != nil {
        return nil, fmt.Errorf("apple container not found: %w", err)
    }
    
    // Validate macOS version (require 26+)
    if err := validateMacOSVersion(26, 0, 0); err != nil {
        return nil, err
    }
    
    return &AppleContainerAdapter{
        binaryPath: path,
        vmNetMode:  vmNetMode,
    }, nil
}

func (a *AppleContainerAdapter) Create(ctx context.Context, spec *ContainerSpec) (*Container, error) {
    args := []string{
        "create",
        "--name", spec.Name,
        "--vmnet-mode", a.vmNetMode,
    }
    
    // Add environment variables
    for k, v := range spec.Env {
        args = append(args, "-e", fmt.Sprintf("%s=%s", k, v))
    }
    
    // Add volumes (VirtioFS)
    for _, vol := range spec.Volumes {
        if vol.Type == "virtiofs" {
            args = append(args, "-v", fmt.Sprintf("%s:%s", vol.Source, vol.Target))
        }
    }
    
    args = append(args, spec.Image)
    args = append(args, spec.Command...)
    
    cmd := exec.CommandContext(ctx, a.binaryPath, args...)
    output, err := cmd.CombinedOutput()
    if err != nil {
        return nil, fmt.Errorf("create failed: %w\nOutput: %s", err, output)
    }
    
    // Parse container ID from output
    id := strings.TrimSpace(string(output))
    
    return &Container{
        ID:      id,
        Name:    spec.Name,
        State:   "created",
        Runtime: "apple-container",
    }, nil
}
```

**Apple-Specific Considerations:**
- vmnet mode selection (shared, bridged, host)
- VirtioFS for directory sharing (no single-file mounts)
- macOS version validation (entitlement checks)
- Graceful fallback to Podman on non-macOS systems

#### **containerd Adapter (CRI gRPC)**

```go
package adapters

import (
    "context"
    "fmt"
    
    "github.com/containerd/containerd"
    "github.com/containerd/containerd/cio"
    "github.com/containerd/containerd/namespaces"
    "github.com/containerd/containerd/oci"
    runtimeapi "k8s.io/cri-api/pkg/apis/runtime/v1"
    "google.golang.org/grpc"
)

type ContainerdAdapter struct {
    client    *containerd.Client
    criClient runtimeapi.RuntimeServiceClient
    namespace string
}

func NewContainerdAdapter(socket, namespace string) (*ContainerdAdapter, error) {
    // Connect to containerd gRPC socket
    client, err := containerd.New(socket)
    if err != nil {
        return nil, fmt.Errorf("containerd connection failed: %w", err)
    }
    
    // CRI gRPC client for Kubernetes-style operations
    conn, err := grpc.Dial(socket, grpc.WithInsecure())
    if err != nil {
        return nil, fmt.Errorf("cri grpc dial failed: %w", err)
    }
    
    criClient := runtimeapi.NewRuntimeServiceClient(conn)
    
    return &ContainerdAdapter{
        client:    client,
        criClient: criClient,
        namespace: namespace,
    }, nil
}

func (c *ContainerdAdapter) Create(ctx context.Context, spec *ContainerSpec) (*Container, error) {
    ctx = namespaces.WithNamespace(ctx, c.namespace)
    
    // Pull image
    image, err := c.client.Pull(ctx, spec.Image, containerd.WithPullUnpack)
    if err != nil {
        return nil, fmt.Errorf("image pull failed: %w", err)
    }
    
    // Create container with OCI spec
    container, err := c.client.NewContainer(
        ctx,
        spec.Name,
        containerd.WithImage(image),
        containerd.WithNewSnapshot(spec.Name+"-snapshot", image),
        containerd.WithNewSpec(
            oci.WithImageConfig(image),
            oci.WithEnv(mapToSlice(spec.Env)),
            oci.WithProcessArgs(spec.Command...),
        ),
    )
    if err != nil {
        return nil, fmt.Errorf("container creation failed: %w", err)
    }
    
    return &Container{
        ID:      container.ID(),
        Name:    spec.Name,
        State:   "created",
        Runtime: "containerd",
    }, nil
}

func (c *ContainerdAdapter) Start(ctx context.Context, id string) error {
    ctx = namespaces.WithNamespace(ctx, c.namespace)
    
    container, err := c.client.LoadContainer(ctx, id)
    if err != nil {
        return fmt.Errorf("load container failed: %w", err)
    }
    
    // Create task (equivalent to container start)
    task, err := container.NewTask(ctx, cio.NewCreator(cio.WithStdio))
    if err != nil {
        return fmt.Errorf("task creation failed: %w", err)
    }
    
    return task.Start(ctx)
}
```

**containerd Considerations:**
- CRI (Container Runtime Interface) gRPC API is used by Kubernetes kubelet, and while under development, is designed for container lifecycle and image management
- Namespace isolation for multi-tenancy
- Snapshot management for layered filesystems
- Task abstraction for process lifecycle

---

### 3. **State Management & Persistence**

**Design Decision: Distributed State Store**

```go
package state

import (
    "context"
    "encoding/json"
    "time"
    
    clientv3 "go.etcd.io/etcd/client/v3"
)

type StateStore interface {
    SaveFleet(ctx context.Context, fleet *Fleet) error
    LoadFleet(ctx context.Context, id string) (*Fleet, error)
    Watch(ctx context.Context, prefix string) <-chan FleetEvent
}

type EtcdStateStore struct {
    client *clientv3.Client
    prefix string
}

func NewEtcdStore(endpoints []string) (*EtcdStateStore, error) {
    cli, err := clientv3.New(clientv3.Config{
        Endpoints:   endpoints,
        DialTimeout: 5 * time.Second,
    })
    if err != nil {
        return nil, err
    }
    
    return &EtcdStateStore{
        client: cli,
        prefix: "/raco/fleets/",
    }, nil
}

func (e *EtcdStateStore) SaveFleet(ctx context.Context, fleet *Fleet) error {
    data, err := json.Marshal(fleet)
    if err != nil {
        return err
    }
    
    key := e.prefix + fleet.ID
    _, err = e.client.Put(ctx, key, string(data))
    return err
}

func (e *EtcdStateStore) Watch(ctx context.Context, prefix string) <-chan FleetEvent {
    ch := make(chan FleetEvent)
    watchChan := e.client.Watch(ctx, e.prefix+prefix, clientv3.WithPrefix())
    
    go func() {
        defer close(ch)
        for watchResp := range watchChan {
            for _, event := range watchResp.Events {
                var fleet Fleet
                json.Unmarshal(event.Kv.Value, &fleet)
                ch <- FleetEvent{
                    Type:  event.Type,
                    Fleet: &fleet,
                }
            }
        }
    }()
    
    return ch
}
```

**Storage Alternatives:**
- **etcd**: Strong consistency, watches, TTL support (recommended for multi-node)
- **SQLite** + Litestream: Single-node with continuous backup to S3
- **PostgreSQL**: ACID transactions, rich queries (overkill for most use cases)

---

### 4. **Networking Architecture**

**Multi-Runtime Network Abstraction:**

```go
package network

type NetworkProvider interface {
    CreateNetwork(ctx context.Context, spec NetworkSpec) error
    DeleteNetwork(ctx context.Context, id string) error
    ConnectContainer(ctx context.Context, networkID, containerID string) error
}

type NetworkSpec struct {
    Name    string
    Driver  string // "bridge" | "overlay" | "macvlan" | "vmnet"
    Subnet  string
    Gateway string
    Options map[string]string
}

// Podman CNI implementation
type PodmanNetwork struct {
    adapter *PodmanAdapter
}

func (p *PodmanNetwork) CreateNetwork(ctx context.Context, spec NetworkSpec) error {
    // Use Podman's CNI plugin system
    // Supports bridge, macvlan, ipvlan
    return p.adapter.NetworkCreate(ctx, spec)
}

// Apple vmnet implementation
type AppleVMNet struct {
    mode string // "shared" | "bridged" | "host"
}

func (a *AppleVMNet) CreateNetwork(ctx context.Context, spec NetworkSpec) error {
    // vmnet networks are pre-configured
    // Selection happens at container creation via --vmnet-mode flag
    if spec.Driver != "vmnet-"+a.mode {
        return fmt.Errorf("unsupported: Apple vmnet only supports %s mode", a.mode)
    }
    return nil // No explicit network creation needed
}
```

**Network Policy Enforcement (Future):**
- **Cilium** for Kubernetes CNI + eBPF-based enforcement
- **Calico** for overlay networks + network policy
- **OVN** (Open Virtual Network) for SDN capabilities

---

### 5. **Observability Stack**

```go
package observability

import (
    "context"
    
    "go.opentelemetry.io/otel"
    "go.opentelemetry.io/otel/exporters/prometheus"
    "go.opentelemetry.io/otel/metric"
    "go.opentelemetry.io/otel/sdk/metric"
    "go.uber.org/zap"
)

type Observability struct {
    logger        *zap.Logger
    meterProvider *metric.MeterProvider
    tracer        trace.Tracer
}

func NewObservability() (*Observability, error) {
    // Structured logging
    logger, _ := zap.NewProduction()
    
    // Metrics (OpenTelemetry + Prometheus)
    exporter, _ := prometheus.New()
    meterProvider := metric.NewMeterProvider(metric.WithReader(exporter))
    otel.SetMeterProvider(meterProvider)
    
    // Distributed tracing (Jaeger/Tempo)
    tracer := otel.Tracer("raco")
    
    return &Observability{
        logger:        logger,
        meterProvider: meterProvider,
        tracer:        tracer,
    }, nil
}

// Middleware for automatic trace propagation
func (o *Observability) TraceMiddleware(next http.Handler) http.Handler {
    return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
        ctx, span := o.tracer.Start(r.Context(), r.URL.Path)
        defer span.End()
        
        next.ServeHTTP(w, r.WithContext(ctx))
    })
}
```

**Metrics to Capture:**
- Container lifecycle events (create, start, stop, delete)
- Resource utilization (CPU, memory, I/O per container)
- API latency distributions (p50, p95, p99)
- Error rates by adapter type
- Network throughput per container

---

### 6. **Security Hardening**

```go
package security

import (
    "context"
    
    "github.com/open-policy-agent/opa/rego"
)

type PolicyEngine struct {
    rego *rego.Rego
}

func NewPolicyEngine(policyPath string) (*PolicyEngine, error) {
    r := rego.New(
        rego.Query("data.raco.allow"),
        rego.Load([]string{policyPath}, nil),
    )
    
    return &PolicyEngine{rego: r}, nil
}

func (p *PolicyEngine) Admit(ctx context.Context, spec *ContainerSpec) error {
    rs, err := p.rego.Eval(ctx, rego.EvalInput(spec))
    if err != nil {
        return err
    }
    
    if !rs.Allowed() {
        return fmt.Errorf("policy violation: %s", rs[0].Expressions[0].Value)
    }
    
    return nil
}
```

**Security Policies (OPA Rego Example):**

```rego
package raco

# Deny privileged containers in production
deny[msg] {
    input.privileged == true
    input.environment == "production"
    msg := "Privileged containers not allowed in production"
}

# Require resource limits
deny[msg] {
    not input.resources.limits.memory
    msg := "Memory limit required for all containers"
}

# Enforce image registry allowlist
deny[msg] {
    not startswith(input.image, "ghcr.io/myorg/")
    not startswith(input.image, "registry.mycompany.com/")
    msg := "Only trusted registries allowed"
}
```

**Additional Security Layers:**
- **Secret management**: HashiCorp Vault / AWS Secrets Manager integration
- **Image scanning**: Trivy / Grype for vulnerability detection
- **Runtime protection**: Falco for anomaly detection
- **Network segmentation**: Zero-trust micro-segmentation

---

## Production Deployment Recommendations

### **For Local Development:**
```
Apple Container (macOS) → Podman (Linux/macOS) → Docker (fallback)
```

### **For CI/CD Pipelines:**
```
Podman (rootless) → containerd (Kubernetes jobs) → GitHub Actions containers
```

### **For Production:**
```
Kubernetes (containerd/CRI-O) → ECS (AWS) → Cloud Run (GCP)
```

### **Hybrid Strategy:**
```yaml
# .raco.yaml (declarative fleet configuration)
runtime:
  local: apple-container  # macOS dev
  ci: podman              # CI pipelines
  prod: kubernetes        # Production

fleet:
  name: my-app
  services:
    - name: api
      image: ghcr.io/myorg/api:v1.0.0
      replicas: 3
      resources:
        limits:
          memory: 512Mi
          cpu: "1"
      healthCheck:
        http:
          path: /health
          port: 8080
      dependsOn: [db]
      
    - name: db
      image: postgres:16
      volumes:
        - type: virtiofs  # Apple Container
          source: ./data
          target: /var/lib/postgresql/data
      secrets:
        - DB_PASSWORD: vault://prod/db/password
```

---

## Governance & Ecosystem Neutrality

| Aspect | RACO Design Philosophy |
|--------|------------------------|
| **Open Source** | Apache 2.0 license, vendor-neutral |
| **Multi-Runtime** | No vendor lock-in, graceful fallbacks |
| **Standards-Based** | OCI compliance, CRI interoperability |
| **Community-Driven** | CNCF donation path, public roadmap |
| **Security-First** | OPA policies, image signing (cosign/Notary) |

**Alternative Runtime Support (Future):**
- **LXC/Incus**: System containers (Canonical/LinuxContainers.org)
- **Firecracker**: microVM-based isolation (AWS)
- **gVisor**: User-space kernel (Google)
- **Kata Containers**: VM-based container runtime (CNCF)

---

## Final Recommendation

**Implement RACO in Go** with this phased approach:

### **Phase 1: MVP (3 months)**
- Core adapters: Podman (REST), Apple Container (CLI), containerd (gRPC)
- Basic lifecycle: create, start, stop, delete
- Dependency graph resolution
- SQLite state store

### **Phase 2: Production Hardening (3 months)**
- etcd state store with leader election
- OPA policy engine
- Prometheus metrics + Jaeger tracing
- Health checks & readiness probes

### **Phase 3: Advanced Features (6 months)**
- Kubernetes CRD generation
- Network policies (Cilium integration)
- Volume plugins (CSI adapter)
- Multi-cluster federation

**Total Time to Production:** 12 months with 3-5 senior engineers
