/**
 * Tests for KCL parser integration
 */

import { describe, test, expect, beforeAll } from "bun:test";
import { KCLParser } from "./parser.js";
import { RACO_CORE_SCHEMA_VERSION } from "./schema.js";

describe("KCL Parser", () => {
  let parser: KCLParser;

  beforeAll(() => {
    parser = new KCLParser();
  });

  test("should initialize successfully", async () => {
    await parser.initialize();
    // If we get here without throwing, initialization was successful
    expect(true).toBe(true);
  });

  test("should parse valid container configuration", async () => {
    const validConfig = JSON.stringify({
      version: RACO_CORE_SCHEMA_VERSION,
      kind: "Container",
      metadata: {
        name: "test-container"
      },
      spec: {
        name: "test-container",
        image: "nginx:latest",
        ports: [{
          containerPort: 80,
          protocol: "tcp"
        }],
        env: {
          "NODE_ENV": "production"
        }
      }
    });

    const result = await parser.parseString(validConfig);
    
    expect(result.config.core.version).toBe(RACO_CORE_SCHEMA_VERSION);
    expect(result.config.core.kind).toBe("Container");
    expect(result.config.core.spec.name).toBe("test-container");
    expect(result.config.core.spec.image).toBe("nginx:latest");
    expect(result.warnings).toHaveLength(0);
    expect(result.metadata.schemaVersion).toBe(RACO_CORE_SCHEMA_VERSION);
  });

  test("should parse valid fleet configuration", async () => {
    const validFleetConfig = JSON.stringify({
      version: RACO_CORE_SCHEMA_VERSION,
      kind: "Fleet",
      metadata: {
        name: "test-fleet"
      },
      spec: {
        name: "test-fleet",
        containers: [{
          name: "web",
          image: "nginx:latest",
          ports: [{
            containerPort: 80
          }]
        }, {
          name: "db",
          image: "postgres:13",
          env: {
            "POSTGRES_DB": "myapp"
          }
        }]
      }
    });

    const result = await parser.parseString(validFleetConfig);
    
    expect(result.config.core.version).toBe(RACO_CORE_SCHEMA_VERSION);
    expect(result.config.core.kind).toBe("Fleet");
    expect(result.config.core.spec.name).toBe("test-fleet");
    expect(result.config.core.spec.containers).toHaveLength(2);
    expect(result.warnings).toHaveLength(0);
  });

  test("should reject configuration with missing required fields", async () => {
    const invalidConfig = JSON.stringify({
      version: RACO_CORE_SCHEMA_VERSION,
      kind: "Container",
      spec: {
        // Missing required 'name' field
        image: "nginx:latest"
      }
    });

    await expect(parser.parseString(invalidConfig)).rejects.toThrow();
  });

  test("should reject configuration with invalid kind", async () => {
    const invalidConfig = JSON.stringify({
      version: RACO_CORE_SCHEMA_VERSION,
      kind: "InvalidKind",
      spec: {
        name: "test",
        image: "nginx:latest"
      }
    });

    await expect(parser.parseString(invalidConfig)).rejects.toThrow();
  });

  test("should validate port mappings", async () => {
    const configWithInvalidPort = JSON.stringify({
      version: RACO_CORE_SCHEMA_VERSION,
      kind: "Container",
      spec: {
        name: "test",
        image: "nginx:latest",
        ports: [{
          // Missing required containerPort
          protocol: "tcp"
        }]
      }
    });

    await expect(parser.parseString(configWithInvalidPort)).rejects.toThrow();
  });

  test("should validate volume mounts", async () => {
    const configWithInvalidVolume = JSON.stringify({
      version: RACO_CORE_SCHEMA_VERSION,
      kind: "Container",
      spec: {
        name: "test",
        image: "nginx:latest",
        volumes: [{
          type: "invalid-type",
          source: "/host/path",
          target: "/container/path"
        }]
      }
    });

    await expect(parser.parseString(configWithInvalidVolume)).rejects.toThrow();
  });
});