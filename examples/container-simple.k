# Simple container configuration example
import .schemas.core

# Basic nginx container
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
