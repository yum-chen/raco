# Simple container configuration example (with inline schema)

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

# Basic nginx container
config: RACOConfiguration = {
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
        env = {
            "NGINX_PORT" = "80"
        }
        resources = {
            limits = {
                cpu = "500m"
                memory = "512Mi"
            }
            requests = {
                cpu = "250m"
                memory = "256Mi"
            }
        }
    }
}
