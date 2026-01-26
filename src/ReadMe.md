# RACO Source Code

This directory contains the TypeScript source code for RACO (Runtime-Agnostic Container Orchestrator).

## Structure

```
src/
├── types/           # Core type definitions
│   ├── core.ts      # Container and fleet specifications
│   ├── runtime.ts   # Runtime adapter interfaces
│   ├── state.ts     # State management types
│   └── index.ts     # Type exports
├── errors/          # Error handling system
│   ├── codes.ts     # Standardized error codes
│   ├── RACOError.ts # Error class implementation
│   └── index.ts     # Error exports
├── test/            # Test utilities and setup
│   └── setup.ts     # Property-based testing arbitraries
└── index.ts         # Main library entry point
```

## Key Components

### Types System
- **ContainerSpec**: Declarative container configuration
- **FleetSpec**: Multi-container deployment specification
- **RuntimeAdapter**: Interface for container runtime implementations
- **ErrorCode**: Standardized error classification

### Error Handling
- **RACOError**: Standardized error class with correlation IDs
- **ERROR_CODES**: Comprehensive error taxonomy
- **Classification**: User errors, runtime errors, and system faults

### Testing Framework
- **Property-based testing**: Using fast-check for universal properties
- **Unit testing**: Bun's built-in test runner
- **Test utilities**: Arbitraries for generating valid test data

## Usage

```typescript
import { ContainerSpec, FleetSpec, RACOError } from './src/index.js';

// Create a container specification
const container: ContainerSpec = {
  name: 'web-server',
  image: 'nginx:latest',
  ports: [{
    containerPort: 80,
    hostPort: 8080,
    protocol: 'tcp'
  }]
};

// Handle errors with proper classification
try {
  // Some operation
} catch (error) {
  if (error instanceof RACOError) {
    console.log(`Error: ${error.toUserMessage()}`);
    console.log(`Retryable: ${error.isRetryable()}`);
    console.log(`Correlation ID: ${error.getCorrelationId()}`);
  }
}
```

## Testing

Run all tests:
```bash
bun test --run
```

Run tests in watch mode:
```bash
bun test --watch
```

## Next Steps

This foundation provides:
1. ✅ Core type definitions for containers and fleets
2. ✅ Runtime adapter interface for pluggable runtimes
3. ✅ Standardized error handling with correlation tracking
4. ✅ Property-based testing framework setup
5. ✅ Comprehensive test coverage

The next tasks will build upon this foundation to implement:
- Configuration management with KCL integration
- Runtime adapter implementations (Podman, Apple Container, Kubernetes)
- Fleet management and orchestration
- Resource management and security policies