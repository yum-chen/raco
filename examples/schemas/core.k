# RACO Core Schema v1.0.0
# Runtime-agnostic container orchestration configuration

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
    labels?: {str: str}
    annotations?: {str: str}
    dependsOn?: [str]
    restartPolicy?: "always" | "on-failure" | "unless-stopped" | "no"
    replicas?: int

schema FleetSpec:
    name: str
    namespace?: str
    containers: [ContainerSpec]
    networks?: [NetworkSpec]
    volumes?: [VolumeSpec]
    policies?: [PolicySpec]
    metadata?: {str: str}

schema PortMapping:
    containerPort: int
    hostPort?: int
    protocol: "tcp" | "udp" = "tcp"
    hostIP?: str

schema VolumeMount:
    type: "bind" | "volume" | "tmpfs" | "configMap" | "secret"
    source: str
    target: str
    readOnly?: bool = False
    options?: {str: str}

schema ResourceRequirements:
    limits?: ResourceLimits
    requests?: ResourceRequests

schema ResourceLimits:
    cpu?: str
    memory?: str
    storage?: str

schema ResourceRequests:
    cpu?: str
    memory?: str
    storage?: str

schema HealthCheckConfig:
    type: "http" | "tcp" | "exec"
    path?: str
    port?: int
    command?: [str]
    initialDelaySeconds?: int = 0
    periodSeconds?: int = 10
    timeoutSeconds?: int = 1
    failureThreshold?: int = 3
    successThreshold?: int = 1

schema SecurityContext:
    runAsUser?: int
    runAsGroup?: int
    runAsNonRoot?: bool = False
    capabilities?: Capabilities
    seLinuxOptions?: {str: str}

schema Capabilities:
    add?: [str]
    drop?: [str]

schema NetworkSpec:
    name: str
    driver: str
    subnet?: str
    gateway?: str
    options?: {str: str}

schema VolumeSpec:
    name: str
    driver: str
    options?: {str: str}

schema PolicySpec:
    name: str
    type: "security" | "resource" | "network"
    rules: {str: any}
