# RACO Demo Configuration
# This example demonstrates RACO's core capabilities
import .schemas.core

# Simple web server container
config: core.RACOConfiguration = {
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
