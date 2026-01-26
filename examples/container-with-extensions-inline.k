# Container configuration with runtime extensions (inline schema)

# RACO Core Schema (inline for demo)
schema RACOConfiguration:
    version: str = "v1.0.0"
    kind: "Container" | "Fleet"
    metadata?: Metadata
    spec: ContainerSpec | FleetSpec

schema Metadata:
    name: str
    namespace?: str
    labels?: {str: str}
    annotations?: {str: str}

schema ContainerSpec:
    name: str
    image: str
    command?: [str]
    args?: [str]
    env?: {str: str}
    ports?: [PortMapping]
    volumes?: [VolumeMount]
    resources?: ResourceRequirements
    healthCheck?: HealthCheckConfig
    securityContext?: SecurityContext
    restartPolicy?: "always" | "on-failure" | "unless-stopped" | "no"

schema FleetSpec:
    name: str
    containers: [ContainerSpec]

schema PortMapping:
    containerPort: int
    hostPort?: int
    protocol: "tcp" | "udp" = "tcp"

schema VolumeMount:
    type: "bind" | "volume" | "tmpfs"
    source: str
    target: str
    readOnly?: bool = False

schema ResourceRequirements:
    limits?: ResourceLimits
    requests?: ResourceRequests

schema ResourceLimits:
    cpu?: str
    memory?: str

schema ResourceRequests:
    cpu?: str
    memory?: str

schema HealthCheckConfig:
    type: "http" | "tcp" | "exec"
    path?: str
    port?: int
    command?: [str]
    initialDelaySeconds?: int = 0
    periodSeconds?: int = 10

schema SecurityContext:
    runAsUser?: int
    runAsGroup?: int
    runAsNonRoot?: bool = False
    capabilities?: Capabilities

schema Capabilities:
    add?: [str]
    drop?: [str]

# Extension schemas
schema PodmanExtensions:
    podOptions?: {str: str}
    systemdGenerate?: bool
    cgroupsMode?: "disabled" | "enabled" | "no-conmon"

schema KubernetesExtensions:
    apiVersion?: str
    namespace?: str
    serviceAccount?: str
    nodeSelector?: {str: str}

# Container with Podman-specific extensions
config: RACOConfiguration = {
    version = "v1.0.0"
    kind = "Container"
    metadata = {
        name = "redis-cache"
    }
    spec = {
        name = "redis-cache"
        image = "redis:7-alpine"
        ports = [{
            containerPort = 6379
        }]
        resources = {
            limits = {
                memory = "256Mi"
                cpu = "200m"
            }
        }
        securityContext = {
            runAsNonRoot = True
            runAsUser = 999
            capabilities = {
                drop = ["ALL"]
                add = ["NET_BIND_SERVICE"]
            }
        }
    }
}

# Podman-specific extensions
podmanExtensions: PodmanExtensions = {
    systemdGenerate = True
    cgroupsMode = "enabled"
    podOptions = {
        "network" = "host"
        "security-opt" = "no-new-privileges"
    }
}

# Kubernetes-specific extensions
kubernetesExtensions: KubernetesExtensions = {
    apiVersion = "v1"
    serviceAccount = "redis-service-account"
    nodeSelector = {
        "node-type" = "cache"
    }
}
