# RACO Demo Configuration (inline schema)
# This example demonstrates RACO's core capabilities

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
    timeoutSeconds?: int = 1
    failureThreshold?: int = 3

# Simple web server container
config: RACOConfiguration = {
    version = "v1.0.0"
    kind = "Container"
    metadata = {
        name = "raco-demo-web"
        labels = {
            "app" = "raco-demo"
            "component" = "web"
            "managed-by" = "raco"
        }
        annotations = {
            "raco.io/description" = "RACO demonstration web server"
            "raco.io/runtime-target" = "multi"
        }
    }
    spec = {
        name = "raco-demo-web"
        image = "nginx:alpine"
        ports = [{
            containerPort = 80
            hostPort = 8080
            protocol = "tcp"
        }]
        env = {
            "NGINX_HOST" = "localhost"
            "NGINX_PORT" = "80"
            "RACO_DEMO" = "true"
        }
        resources = {
            limits = {
                cpu = "500m"
                memory = "256Mi"
            }
            requests = {
                cpu = "100m"
                memory = "128Mi"
            }
        }
        healthCheck = {
            type = "http"
            path = "/"
            port = 80
            initialDelaySeconds = 5
            periodSeconds = 10
            timeoutSeconds = 3
            failureThreshold = 3
        }
        restartPolicy = "always"
    }
}
