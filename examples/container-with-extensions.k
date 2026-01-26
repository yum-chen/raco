# Container configuration with runtime extensions
import .schemas.core
import .schemas.extensions

# Container with Podman-specific extensions
config: core.RACOConfiguration = {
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
podmanExtensions: extensions.PodmanExtensions = {
    systemdGenerate = True
    cgroupsMode = "enabled"
    podOptions = {
        "network" = "host"
        "security-opt" = "no-new-privileges"
    }
}

# Kubernetes-specific extensions
kubernetesExtensions: extensions.KubernetesExtensions = {
    apiVersion = "v1"
    serviceAccount = "redis-service-account"
    nodeSelector = {
        "node-type" = "cache"
    }
}
