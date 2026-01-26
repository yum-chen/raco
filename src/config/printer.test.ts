/**
 * Tests for configuration pretty-printer
 */

import { describe, test, expect } from "bun:test";
import { ConfigurationPrinter } from "./printer.js";
import { RACO_CORE_SCHEMA_VERSION } from "./schema.js";
import type { RACOConfiguration } from "./schema.js";

describe("Configuration Printer", () => {
  const printer = new ConfigurationPrinter();

  const sampleConfig: RACOConfiguration = {
    core: {
      version: RACO_CORE_SCHEMA_VERSION,
      kind: "Container",
      metadata: {
        name: "test-container",
        labels: {
          "app": "nginx",
          "version": "1.0"
        }
      },
      spec: {
        name: "test-container",
        image: "nginx:latest",
        ports: [{
          containerPort: 80,
          protocol: "tcp"
        }],
        env: {
          "NODE_ENV": "production",
          "DEBUG": "false"
        },
        resources: {
          limits: {
            cpu: "500m",
            memory: "512Mi"
          }
        }
      }
    },
    extensions: []
  };

  test("should print configuration in KCL format", () => {
    const result = printer.print(sampleConfig, { format: "kcl" });
    
    expect(result).toContain(`version = "${RACO_CORE_SCHEMA_VERSION}"`);
    expect(result).toContain('kind = "Container"');
    expect(result).toContain('name = "test-container"');
    expect(result).toContain('image = "nginx:latest"');
    expect(result).toContain('containerPort = 80');
    expect(result).toContain('protocol = "tcp"');
  });

  test("should print configuration in JSON format", () => {
    const result = printer.print(sampleConfig, { format: "json" });
    
    const parsed = JSON.parse(result);
    expect(parsed.version).toBe(RACO_CORE_SCHEMA_VERSION);
    expect(parsed.kind).toBe("Container");
    expect(parsed.spec.name).toBe("test-container");
    expect(parsed.spec.image).toBe("nginx:latest");
  });

  test("should print configuration in YAML format", () => {
    const result = printer.print(sampleConfig, { format: "yaml" });
    
    expect(result).toContain(`version: "${RACO_CORE_SCHEMA_VERSION}"`);
    expect(result).toContain('kind: "Container"');
    expect(result).toContain('name: test-container');
    expect(result).toContain('image: "nginx:latest"'); // Image is quoted in YAML
  });

  test("should include comments when requested", () => {
    const result = printer.print(sampleConfig, { 
      format: "kcl", 
      includeComments: true 
    });
    
    expect(result).toContain("# RACO Configuration");
    expect(result).toContain("# Generated on");
    expect(result).toContain(`# Schema version: ${RACO_CORE_SCHEMA_VERSION}`);
  });

  test("should sort keys when requested", () => {
    const result = printer.print(sampleConfig, { 
      format: "kcl", 
      sortKeys: true 
    });
    
    // Check that env variables are sorted
    const envSection = result.substring(result.indexOf('env = {'));
    const debugIndex = envSection.indexOf('DEBUG');
    const nodeEnvIndex = envSection.indexOf('NODE_ENV');
    expect(debugIndex).toBeLessThan(nodeEnvIndex);
  });

  test("should parameterize configuration", () => {
    const { config: parameterized, parameters } = printer.parameterize(sampleConfig, {
      extractValues: ["core.spec.image", "core.spec.env.NODE_ENV"],
      parameterPrefix: "app"
    });
    
    expect(parameters).toHaveProperty("app_core_spec_image", "nginx:latest");
    expect(parameters).toHaveProperty("app_core_spec_env_NODE_ENV", "production");
    expect(parameterized.core.spec.image).toBe("${app_core_spec_image}");
    expect(parameterized.core.spec.env?.NODE_ENV).toBe("${app_core_spec_env_NODE_ENV}");
  });

  test("should apply parameters to parameterized configuration", () => {
    const parameterizedConfig: RACOConfiguration = {
      core: {
        version: RACO_CORE_SCHEMA_VERSION,
        kind: "Container",
        spec: {
          name: "test-container",
          image: "${image}",
          env: {
            "NODE_ENV": "${environment}"
          }
        }
      },
      extensions: []
    };

    const parameters = {
      image: "nginx:1.21",
      environment: "staging"
    };

    const result = printer.applyParameters(parameterizedConfig, parameters);
    
    expect(result.core.spec.image).toBe("nginx:1.21");
    expect(result.core.spec.env?.NODE_ENV).toBe("staging");
  });

  test("should check backward compatibility", () => {
    const result1 = printer.checkBackwardCompatibility("v1.0.0", "v1.0.0");
    expect(result1.compatible).toBe(true);
    expect(result1.warnings).toHaveLength(0);

    const result2 = printer.checkBackwardCompatibility("v1.1.0", "v1.0.0");
    expect(result2.compatible).toBe(true);
    expect(result2.warnings.length).toBeGreaterThan(0);

    const result3 = printer.checkBackwardCompatibility("v2.0.0", "v1.0.0");
    expect(result3.compatible).toBe(false);
  });

  test("should handle fleet configurations", () => {
    const fleetConfig: RACOConfiguration = {
      core: {
        version: RACO_CORE_SCHEMA_VERSION,
        kind: "Fleet",
        spec: {
          name: "test-fleet",
          containers: [
            {
              name: "web",
              image: "nginx:latest",
              ports: [{ containerPort: 80 }]
            },
            {
              name: "db",
              image: "postgres:13",
              env: { "POSTGRES_DB": "myapp" }
            }
          ]
        }
      },
      extensions: []
    };

    const result = printer.print(fleetConfig, { format: "kcl" });
    
    expect(result).toContain('kind = "Fleet"');
    expect(result).toContain('name = "test-fleet"');
    expect(result).toContain('containers = [');
    expect(result).toContain('name = "web"');
    expect(result).toContain('name = "db"');
  });

  test("should handle custom indentation", () => {
    const result = printer.print(sampleConfig, { 
      format: "kcl", 
      indent: 4 
    });
    
    // Check that nested objects use 4-space indentation
    const lines = result.split('\n');
    const metadataLine = lines.find(line => line.includes('name = "test-container"'));
    expect(metadataLine?.startsWith('    ')).toBe(true);
  });
});