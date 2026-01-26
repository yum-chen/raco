/**
 * Configuration pretty-printer for RACO
 * Converts RACO configurations back to readable KCL format
 */

import type { RACOConfiguration, RACOCoreSchema } from "./schema.js";
import { RACO_CORE_SCHEMA_VERSION } from "./schema.js";

export interface PrettyPrintOptions {
  indent?: number;
  format?: "kcl" | "json" | "yaml";
  includeComments?: boolean;
  sortKeys?: boolean;
  parameterize?: boolean;
  parameters?: Record<string, any>;
}

export interface ParameterizationOptions {
  extractValues?: string[]; // Paths to extract as parameters
  parameterPrefix?: string;
  defaultValues?: Record<string, any>;
}

export class ConfigurationPrinter {
  private indent: number;
  private format: string;
  private includeComments: boolean;
  private sortKeys: boolean;

  constructor(options: PrettyPrintOptions = {}) {
    this.indent = options.indent || 2;
    this.format = options.format || "kcl";
    this.includeComments = options.includeComments || false;
    this.sortKeys = options.sortKeys || true;
  }

  /**
   * Pretty-print a RACO configuration
   */
  print(config: RACOConfiguration, options: PrettyPrintOptions = {}): string {
    const mergedOptions = { ...options };
    const format = mergedOptions.format || this.format;

    switch (format) {
      case "json":
        return this.printJSON(config, mergedOptions);
      case "yaml":
        return this.printYAML(config, mergedOptions);
      case "kcl":
      default:
        return this.printKCL(config, mergedOptions);
    }
  }

  /**
   * Print configuration in KCL format
   */
  private printKCL(config: RACOConfiguration, options: PrettyPrintOptions): string {
    const lines: string[] = [];
    const indent = " ".repeat(options.indent || this.indent);

    if (this.includeComments || options.includeComments) {
      lines.push("# RACO Configuration");
      lines.push(`# Generated on ${new Date().toISOString()}`);
      lines.push(`# Schema version: ${config.core.version}`);
      lines.push("");
    }

    // Print core configuration
    lines.push(`version = "${config.core.version}"`);
    lines.push(`kind = "${config.core.kind}"`);
    lines.push("");

    // Print metadata if present
    if (config.core.metadata) {
      lines.push("metadata = {");
      lines.push(...this.printObjectKCL(config.core.metadata, 1, options));
      lines.push("}");
      lines.push("");
    }

    // Print spec
    lines.push("spec = {");
    lines.push(...this.printObjectKCL(config.core.spec, 1, options));
    lines.push("}");

    // Print extensions if present
    if (config.extensions && config.extensions.length > 0) {
      lines.push("");
      lines.push("extensions = [");
      for (const extension of config.extensions) {
        lines.push(`${indent}{`);
        lines.push(`${indent}${indent}runtime = "${extension.runtime}"`);
        lines.push(`${indent}${indent}version = "${extension.version}"`);
        lines.push(`${indent}${indent}extensions = {`);
        lines.push(...this.printObjectKCL(extension.extensions, 3, options));
        lines.push(`${indent}${indent}}`);
        lines.push(`${indent}}`);
      }
      lines.push("]");
    }

    return lines.join("\n");
  }

  /**
   * Print object in KCL format
   */
  private printObjectKCL(obj: any, indentLevel: number, options: PrettyPrintOptions): string[] {
    const lines: string[] = [];
    const indent = " ".repeat((options.indent || this.indent) * indentLevel);
    
    const keys = this.sortKeys || options.sortKeys ? Object.keys(obj).sort() : Object.keys(obj);

    for (const key of keys) {
      const value = obj[key];
      
      if (value === null || value === undefined) {
        continue;
      }

      if (Array.isArray(value)) {
        lines.push(`${indent}${key} = [`);
        for (const item of value) {
          if (typeof item === "object" && item !== null) {
            lines.push(`${indent}${" ".repeat(options.indent || this.indent)}{`);
            lines.push(...this.printObjectKCL(item, indentLevel + 2, options));
            lines.push(`${indent}${" ".repeat(options.indent || this.indent)}}`);
          } else {
            lines.push(`${indent}${" ".repeat(options.indent || this.indent)}${this.formatValue(item)}`);
          }
        }
        lines.push(`${indent}]`);
      } else if (typeof value === "object" && value !== null) {
        lines.push(`${indent}${key} = {`);
        lines.push(...this.printObjectKCL(value, indentLevel + 1, options));
        lines.push(`${indent}}`);
      } else {
        lines.push(`${indent}${key} = ${this.formatValue(value)}`);
      }
    }

    return lines;
  }

  /**
   * Format a value for KCL output
   */
  private formatValue(value: any): string {
    if (typeof value === "string") {
      return `"${value.replace(/"/g, '\\"')}"`;
    }
    if (typeof value === "boolean") {
      return value ? "True" : "False";
    }
    if (typeof value === "number") {
      return value.toString();
    }
    return String(value);
  }

  /**
   * Print configuration in JSON format
   */
  private printJSON(config: RACOConfiguration, options: PrettyPrintOptions): string {
    const indent = options.indent || this.indent;
    return JSON.stringify(config.core, null, indent);
  }

  /**
   * Print configuration in YAML format (simplified)
   */
  private printYAML(config: RACOConfiguration, options: PrettyPrintOptions): string {
    const lines: string[] = [];
    const indent = " ".repeat(options.indent || this.indent);

    lines.push(`version: "${config.core.version}"`);
    lines.push(`kind: "${config.core.kind}"`);

    if (config.core.metadata) {
      lines.push("metadata:");
      lines.push(...this.printObjectYAML(config.core.metadata, 1, options));
    }

    lines.push("spec:");
    lines.push(...this.printObjectYAML(config.core.spec, 1, options));

    return lines.join("\n");
  }

  /**
   * Print object in YAML format
   */
  private printObjectYAML(obj: any, indentLevel: number, options: PrettyPrintOptions): string[] {
    const lines: string[] = [];
    const indent = " ".repeat((options.indent || this.indent) * indentLevel);
    
    const keys = this.sortKeys || options.sortKeys ? Object.keys(obj).sort() : Object.keys(obj);

    for (const key of keys) {
      const value = obj[key];
      
      if (value === null || value === undefined) {
        continue;
      }

      if (Array.isArray(value)) {
        lines.push(`${indent}${key}:`);
        for (const item of value) {
          if (typeof item === "object" && item !== null) {
            lines.push(`${indent}- `);
            const itemLines = this.printObjectYAML(item, indentLevel + 1, options);
            lines.push(...itemLines.map((line, index) => 
              index === 0 ? line.replace(/^\s+/, `${indent}  `) : line
            ));
          } else {
            lines.push(`${indent}- ${this.formatYAMLValue(item)}`);
          }
        }
      } else if (typeof value === "object" && value !== null) {
        lines.push(`${indent}${key}:`);
        lines.push(...this.printObjectYAML(value, indentLevel + 1, options));
      } else {
        lines.push(`${indent}${key}: ${this.formatYAMLValue(value)}`);
      }
    }

    return lines;
  }

  /**
   * Format a value for YAML output
   */
  private formatYAMLValue(value: any): string {
    if (typeof value === "string") {
      // Simple string quoting for YAML
      if (value.includes(":") || value.includes("#") || value.includes("'") || value.includes('"')) {
        return `"${value.replace(/"/g, '\\"')}"`;
      }
      return value;
    }
    if (typeof value === "boolean") {
      return value.toString();
    }
    if (typeof value === "number") {
      return value.toString();
    }
    return String(value);
  }

  /**
   * Parameterize a configuration by extracting values as parameters
   */
  parameterize(
    config: RACOConfiguration, 
    options: ParameterizationOptions = {}
  ): { config: RACOConfiguration; parameters: Record<string, any> } {
    const parameters: Record<string, any> = { ...options.defaultValues };
    const parameterPrefix = options.parameterPrefix || "param";
    const extractPaths = options.extractValues || [];

    // Clone the configuration
    const parameterizedConfig = JSON.parse(JSON.stringify(config));

    // Extract values at specified paths
    for (const path of extractPaths) {
      const value = this.getValueAtPath(config, path);
      if (value !== undefined) {
        const paramName = `${parameterPrefix}_${path.replace(/\./g, "_")}`;
        parameters[paramName] = value;
        this.setValueAtPath(parameterizedConfig, path, `\${${paramName}}`);
      }
    }

    return {
      config: parameterizedConfig,
      parameters,
    };
  }

  /**
   * Apply parameters to a parameterized configuration
   */
  applyParameters(
    config: RACOConfiguration, 
    parameters: Record<string, any>
  ): RACOConfiguration {
    const configStr = JSON.stringify(config);
    let result = configStr;

    // Replace parameter placeholders
    for (const [key, value] of Object.entries(parameters)) {
      const placeholder = `\${${key}}`;
      const replacement = typeof value === "string" ? value : JSON.stringify(value);
      result = result.replace(new RegExp(placeholder.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g'), replacement);
    }

    return JSON.parse(result);
  }

  /**
   * Get value at a dot-notation path
   */
  private getValueAtPath(obj: any, path: string): any {
    const parts = path.split('.');
    let current = obj;
    
    for (const part of parts) {
      if (current && typeof current === 'object' && part in current) {
        current = current[part];
      } else {
        return undefined;
      }
    }
    
    return current;
  }

  /**
   * Set value at a dot-notation path
   */
  private setValueAtPath(obj: any, path: string, value: any): void {
    const parts = path.split('.');
    let current = obj;
    
    for (let i = 0; i < parts.length - 1; i++) {
      const part = parts[i];
      if (!(part in current) || typeof current[part] !== 'object') {
        current[part] = {};
      }
      current = current[part];
    }
    
    current[parts[parts.length - 1]] = value;
  }

  /**
   * Check backward compatibility between schema versions
   */
  checkBackwardCompatibility(
    currentVersion: string, 
    targetVersion: string
  ): { compatible: boolean; warnings: string[] } {
    const warnings: string[] = [];
    
    // Simple version comparison (in a real implementation, this would be more sophisticated)
    const current = this.parseVersion(currentVersion);
    const target = this.parseVersion(targetVersion);
    
    if (current.major !== target.major) {
      return {
        compatible: false,
        warnings: [`Major version mismatch: ${currentVersion} vs ${targetVersion}`]
      };
    }
    
    if (current.minor > target.minor) {
      warnings.push(`Minor version downgrade: ${currentVersion} to ${targetVersion} may lose features`);
    }
    
    if (current.patch > target.patch) {
      warnings.push(`Patch version downgrade: ${currentVersion} to ${targetVersion}`);
    }
    
    return {
      compatible: true,
      warnings
    };
  }

  /**
   * Parse semantic version string
   */
  private parseVersion(version: string): { major: number; minor: number; patch: number } {
    const match = version.match(/^v?(\d+)\.(\d+)\.(\d+)/);
    if (!match) {
      throw new Error(`Invalid version format: ${version}`);
    }
    
    return {
      major: parseInt(match[1], 10),
      minor: parseInt(match[2], 10),
      patch: parseInt(match[3], 10),
    };
  }
}

// Export a default printer instance
export const configurationPrinter = new ConfigurationPrinter();