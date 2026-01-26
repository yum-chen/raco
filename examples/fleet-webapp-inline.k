# Web application fleet configuration example (with inline schema)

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
    dependsOn?: [str]
    restartPolicy?: "always" | "on-failure" | "unless-stopped" | "no"

schema FleetSpec:
    name: str
    containers: [ContainerSpec]
    networks?: [NetworkSpec]
    volumes?: [VolumeSpec]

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

schema NetworkSpec:
    name: str
    driver: str

schema VolumeSpec:
    name: str
    driver: str

# Web application with database
config: RACOConfiguration = {
    version = "v1.0.0"
    kind = "Fleet"
    metadata = {
        name = "webapp-stack"
        labels = {
            "app" = "webapp"
            "tier" = "full-stack"
        }
    }
    spec = {
        name = "webapp-stack"
        containers = [
            {
                name = "web"
                image = "nginx:latest"
                ports = [{
                    containerPort = 80
                    hostPort = 8080
                }]
                env = {
                    "BACKEND_URL" = "http://api:3000"
                }
                dependsOn = ["api"]
            }
            {
                name = "api"
                image = "node:18-alpine"
                ports = [{
                    containerPort = 3000
                }]
                env = {
                    "DATABASE_URL" = "postgresql://db:5432/webapp"
                    "NODE_ENV" = "production"
                }
                dependsOn = ["db"]
                healthCheck = {
                    type = "http"
                    path = "/health"
                    port = 3000
                    initialDelaySeconds = 30
                    periodSeconds = 10
                }
            }
            {
                name = "db"
                image = "postgres:13"
                env = {
                    "POSTGRES_DB" = "webapp"
                    "POSTGRES_USER" = "webapp"
                    "POSTGRES_PASSWORD" = "secret"
                }
                volumes = [{
                    type = "volume"
                    source = "postgres-data"
                    target = "/var/lib/postgresql/data"
                }]
                resources = {
                    limits = {
                        memory = "1Gi"
                        cpu = "1000m"
                    }
                }
            }
        ]
        volumes = [{
            name = "postgres-data"
            driver = "local"
        }]
        networks = [{
            name = "webapp-network"
            driver = "bridge"
        }]
    }
}