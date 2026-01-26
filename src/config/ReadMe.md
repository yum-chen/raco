# RACO Configuration Management

This module provides configuration management for RACO using external KCL (Kusion Configuration Language) files.

## Architecture

### External KCL Schema Files

Instead of embedding KCL schemas as strings, RACO uses external `.k` files for better maintainability:

- **`schemas/core.k`** - Core RACO schema definitions (runtime-agnostic)
- **`schemas/extensions.k`** - Runtime-specific extension schemas
- **`examples/*.k`** - Example configurations demonstrating usage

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

## Example Configurations

### Simple Container (`examples/container-simple.k`)

```kcl
import .src.config.schemas.core

config: RACOConfiguration = {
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
import .src.config.schemas.core

config: RACOConfiguration = {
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

## Benefits of External KCL Files

1. **Maintainability** - Schemas are easier to edit and version
2. **IDE Support** - Better syntax highlighting and validation
3. **Reusability** - Schemas can be imported across configurations
4. **Modularity** - Core and extension schemas are separated
5. **Validation** - KCL provides strong typing and validation
6. **Documentation** - Self-documenting schema definitions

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