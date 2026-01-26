# Runtime Extension Schema Template
# Extends core RACO schema with runtime-specific features

schema RuntimeExtension:
    runtime: str
    version: str
    extensions: {str: any}

# Example Podman extensions
schema PodmanExtensions:
    podOptions?: {str: str}
    systemdGenerate?: bool
    cgroupsMode?: "disabled" | "enabled" | "no-conmon"

# Example Kubernetes extensions  
schema KubernetesExtensions:
    apiVersion?: str
    namespace?: str
    serviceAccount?: str
    nodeSelector?: {str: str}
    tolerations?: [Toleration]

schema Toleration:
    key?: str
    operator?: "Equal" | "Exists"
    value?: str
    effect?: "NoSchedule" | "PreferNoSchedule" | "NoExecute"

# Example Apple Container extensions
schema AppleContainerExtensions:
    vmNetMode?: "shared" | "bridged" | "host"
    virtiofsOptions?: {str: str}
    resourceLimits?: AppleResourceLimits

schema AppleResourceLimits:
    maxContainers?: int = 10
    vmMemory?: str
    vmCpus?: int
