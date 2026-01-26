# RACO Configuration Management

This module provides configuration management for RACO using external KCL (Kubernetes Configuration Language) files organized as proper KCL modules.

## Architecture

### KCL Module Structure

RACO uses a proper KCL module structure with external `.k` files:

- **`src/config/schemas/`** - Main KCL module for RACO schemas
  - `kcl.mod` - KCL module definition
  - `main.k` - Module entry point with re-exports
  - `core.k` - Core RACO schema definitions (runtime-agnostic)
  - `extensions.k` - Runtime-specific extension schemas
  - `test-config.k` - Test configuration for validation

- **`examples/`** - Example configurations with local schema copies
  - `container-simple.k` - Simple container example
  - `fleet-webapp.k` - Multi-container fleet example
  - `container-with-extensions.k` - Container with runtime extensions
  - `schemas/` - Local schema copies for examples (to avoid import path issues)

### KCL Module Configuration

The schemas are organized as a proper KCL module:

```toml
# src/config/schemas/kcl.mod
[package]
name = "raco-schemas"
edition = "v0.12.3"
version = "0.1.0"
description = "RACO (Runtime-Agnostic Container Orchestrator) configuration schemas"
```

### Key Components

1. **Schema Management** (`schema.ts`)
   - TypeScript interfaces for type safety
   - Functions to load external KCL schema files
   - Schema version management

2. **KCL Parser** (`parser.ts`)
   - Parses and validates KCL configurations
   - Schema validation with line number error reporting
   - Support for both JSON and KCL formats

3. **Configuration Printer** (`printer.ts`)
   - Pretty-prints configurations in KCL, JSON, or YAML formats
   - Configuration parameterization and template support
   - Backward compatibility checking

4. **Configuration Manager** (`manager.ts`)
   - High-level interface for configuration operations
   - Runtime extension validation
   - Comprehensive error handling

5. **KCL Utilities** (`kcl-utils.ts`)
   - File management for KCL schemas and configurations
   - Schema caching for performance
   - KCL file parsing and validation utilities

## Usage Examples

### Working with KCL Modules

```bash
# Initialize KCL module (already done)
cd src/config/schemas
kcl mod init

# Run KCL configurations
kcl run examples/container-simple.k
kcl run examples/fleet-webapp.k
kcl run examples/container-with-extensions.k

# Test schema module
cd src/config/schemas
kcl run test-config.k
```

### Loading and Parsing Configurations

```typescript
import { configurationManager } from "./config/index.js";

// Load from file
const result = await configurationManager.loadFromFile("examples/container-simple.k");
console.log(result.configuration);

// Load from string
const config = `{
  "version": "v1.0.0",
  "kind": "Container",
  "spec": {
    "name": "nginx",
    "image": "nginx:latest"
  }
}`;
const result2 = await configurationManager.loadFromString(config);
```

### Working with KCL Files

```typescript
import { kclFileManager } from "./config/index.js";

// Load schema files
const coreSchema = await kclFileManager.loadCoreSchema();
const extensionSchema = await kclFileManager.loadExtensionSchema();

// Parse KCL file metadata
const fileInfo = await kclFileManager.parseKCLFile("examples/fleet-webapp.k");
console.log("Imports:", fileInfo.imports);
console.log("Schemas:", fileInfo.schemas);

// Find all KCL files in a directory
const kclFiles = await kclFileManager.findKCLFiles("examples");
```

### Pretty-Printing Configurations

```typescript
import { configurationPrinter } from "./config/index.js";

// Print in different formats
const kclOutput = printer.print(config, { format: "kcl" });
const jsonOutput = printer.print(config, { format: "json" });
const yamlOutput = printer.print(config, { format: "yaml" });

// Parameterize configurations
const { config: parameterized, parameters } = printer.parameterize(config, {
  extractValues: ["core.spec.image", "core.spec.env.NODE_ENV"]
});
```

## KCL Schema Structure

### Core Schema (`schemas/core.k`)

Defines the runtime-agnostic container orchestration schema:

- `RACOConfiguration` - Top-level configuration
- `ContainerSpec` - Individual container specification
- `FleetSpec` - Multi-container fleet specification
- Supporting schemas for ports, volumes, resources, etc.

### Extension Schema (`schemas/extensions.k`)

Defines runtime-specific extensions:

- `RuntimeExtension` - Base extension interface
- `PodmanExtensions` - Podman-specific features
- `KubernetesExtensions` - Kubernetes-specific features
- `AppleContainerExtensions` - Apple Container-specific features

### Module Entry Point (`schemas/main.k`)

Re-exports all schemas for easy access:

```kcl
# Import and re-export core schemas
import .core
import .extensions

# Re-export all schemas for easy access
RACOConfiguration = core.RACOConfiguration
ContainerSpec = core.ContainerSpec
FleetSpec = core.FleetSpec
# ... other exports
```

## Example Configurations

### Simple Container (`examples/container-simple.k`)

```kcl
import .schemas.core

config: core.RACOConfiguration = {
    version = "v1.0.0"
    kind = "Container"
    spec = {
        name = "nginx-web"
        image = "nginx:latest"
        ports = [{ containerPort = 80 }]
    }
}
```

### Fleet Configuration (`examples/fleet-webapp.k`)

```kcl
import .schemas.core

config: core.RACOConfiguration = {
    version = "v1.0.0"
    kind = "Fleet"
    spec = {
        name = "webapp-stack"
        containers = [
            { name = "web", image = "nginx:latest" },
            { name = "api", image = "node:18-alpine" },
            { name = "db", image = "postgres:13" }
        ]
    }
}
```

### Container with Extensions (`examples/container-with-extensions.k`)

```kcl
import .schemas.core
import .schemas.extensions

config: core.RACOConfiguration = {
    # ... container config
}

podmanExtensions: extensions.PodmanExtensions = {
    systemdGenerate = True
    cgroupsMode = "enabled"
}
```

## Benefits of KCL Modules

1. **Proper Module Structure** - Follows KCL best practices with `kcl.mod`
2. **Maintainability** - Schemas are easier to edit and version
3. **IDE Support** - Better syntax highlighting and validation
4. **Reusability** - Schemas can be imported across configurations
5. **Modularity** - Core and extension schemas are separated
6. **Validation** - KCL provides strong typing and validation
7. **Documentation** - Self-documenting schema definitions
8. **CLI Compatibility** - Works with both KCL CLI and WASM library

## Module Limitations

**Note**: The `@kcl-lang/wasm-lib` has some limitations compared to the full KCL CLI:

- Cross-directory imports may not work in WASM (hence local schema copies in examples)
- Module resolution is more limited in the browser/WASM environment
- Full KCL CLI provides better module support and import resolution

For production use, consider using the full KCL CLI for validation and the WASM library for runtime parsing.

## Testing

The configuration system includes comprehensive tests:

- **Parser Tests** - Configuration parsing and validation
- **Printer Tests** - Pretty-printing in multiple formats
- **Round-trip Tests** - Configuration consistency
- **KCL Utils Tests** - File management and utilities

Run tests with:
```bash
bun test src/config/ --run
```

## Demo

Run the demo script to see all features in action:
```bash
bun run scripts/demo-kcl.ts
```