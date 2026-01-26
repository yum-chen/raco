# Web application fleet configuration example
import .schemas.core

# Web application with database
config: core.RACOConfiguration = {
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
