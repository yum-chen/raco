import manifests

schema DefaultBackend:
    enable: bool
    fullName: str
    serviceAccountName: str
    labels?: {str:str}
    serviceAccount: ServiceAccount
    service: Service
    replicaCount: int = 1
    podLabels?: {str:str}
    podAnnotations?: {str:str}

schema ServiceAccount:
    automountServiceAccountToken: str

schema Service:
    type: str
    clusterIP?: str
    externalIPs?: [str]
    loadBalancerIP?: str
    loadBalancerSourceRanges?: {str:str}
    servicePort: str

    labels?: {str:str}
    annotations?: {str:str}

name: str = option("name", help = "The workload name") or "my-app-name"
version: str = option("version") or "1.0.0"
image: str = option("image") or "my-app-image"
labels: {str:str} = option("labels") or {}
args: [str] = option("args") or []
selectorLabels: {str:str} = option("selectorLabels") or {}
replicas: int = option("replicas") or 2
namespace: str = option("namespace") or Undefined
defaultBackend: DefaultBackend = option("defaultBackend") or DefaultBackend {
    enable = True
    fullName = "svc-name"
    serviceAccountName = "sa-name"
    serviceAccount.automountServiceAccountToken = "sa-token"
    service.type = "LoadBalancer"
    service.servicePort = "80"
}

kubeVersion: float = option("kubeVersion") or 1.28


defaultLabels: {str:str} = {
    "app.kubernetes.io/component" = "default-backend"
}
assignLabels: {str:str} = defaultLabels | labels | defaultBackend.labels

# Construct the service account manifest.
if defaultBackend.enable:
    sa = {
        apiVersion = "v1"
        kind = "ServiceAccount"
        metadata.name = defaultBackend.serviceAccountName
        metadata.labels = assignLabels
        metadata.namespace = namespace
        automountServiceAccountToken = defaultBackend.serviceAccount.automountServiceAccountToken
    }

# Construct the deployment manifest.
deployment = {
    apiVersion = "apps/v1"
    kind = "Deployment"
    metadata.name = defaultBackend.fullName
    metadata.labels = assignLabels
    metadata.namespace = namespace
    spec = {
        selector.matchLabels = assignLabels
        replicas = defaultBackend.replicaCount
        template.metadata.labels = assignLabels | defaultBackend.podLabels
        template.spec.containers = [
            {
                name = "${name}-default-backend"
                image = image
                args = args
            }
        ]
    }
}

# Construct the service manifest.
service = {
    apiVersion = "v1"
    kind = "Service"
    metadata.name = defaultBackend.fullName
    if defaultBackend.service.annotations:
        metadata.annotations = defaultBackend.service.annotations
    metadata.labels = assignLabels
    metadata.namespace = namespace
    spec = {
        type = defaultBackend.service.type
        clusterIP = defaultBackend.service.clusterIP or Undefined
        externalIPs = defaultBackend.service.externalIPs or Undefined
        loadBalancerIP: defaultBackend.service.loadBalancerIP or Undefined
        loadBalancerSourceRanges = defaultBackend.service.loadBalancerSourceRanges or Undefined
        ports = [
            {
                name = "http"
                port = defaultBackend.service.servicePort
                protocol = "TCP"
                targetPort = "http"
                if kubeVersion >= 1.20:
                    appProtocol = "http"
            }
        ]
        selector = defaultLabels | selectorLabels
    }
}

manifests.yaml_stream([
    sa
    deployment
    service
])
