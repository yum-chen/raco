/**
 * Utilities for working with external KCL files
 */

import { join, dirname } from "path";
import {
	KCL_CORE_SCHEMA_PATH,
	KCL_RUNTIME_EXTENSION_SCHEMA_PATH,
	loadKCLSchema,
} from "./schema.js";

export interface KCLFileInfo {
	path: string;
	content: string;
	imports: string[];
	schemas: string[];
}

export class KCLFileManager {
	private schemaCache = new Map<string, string>();
	private workspaceRoot: string;

	constructor(workspaceRoot: string = process.cwd()) {
		this.workspaceRoot = workspaceRoot;
	}

	/**
	 * Load and cache a KCL schema file
	 */
	async loadSchema(schemaPath: string): Promise<string> {
		const fullPath = join(this.workspaceRoot, schemaPath);

		if (this.schemaCache.has(fullPath)) {
			return this.schemaCache.get(fullPath)!;
		}

		const content = await loadKCLSchema(fullPath);
		this.schemaCache.set(fullPath, content);
		return content;
	}

	/**
	 * Load core RACO schema
	 */
	async loadCoreSchema(): Promise<string> {
		return this.loadSchema(KCL_CORE_SCHEMA_PATH);
	}

	/**
	 * Load runtime extension schema
	 */
	async loadExtensionSchema(): Promise<string> {
		return this.loadSchema(KCL_RUNTIME_EXTENSION_SCHEMA_PATH);
	}

	/**
	 * Parse KCL file and extract metadata
	 */
	async parseKCLFile(filePath: string): Promise<KCLFileInfo> {
		const fullPath = join(this.workspaceRoot, filePath);
		const content = await Bun.file(fullPath).text();

		const imports = this.extractImports(content);
		const schemas = this.extractSchemas(content);

		return {
			path: fullPath,
			content,
			imports,
			schemas,
		};
	}

	/**
	 * Extract import statements from KCL content
	 */
	private extractImports(content: string): string[] {
		const imports: string[] = [];
		const lines = content.split("\n");

		for (const line of lines) {
			const trimmed = line.trim();
			if (trimmed.startsWith("import ")) {
				const importMatch = trimmed.match(/import\s+(.+)/);
				if (importMatch) {
					imports.push(importMatch[1].trim());
				}
			}
		}

		return imports;
	}

	/**
	 * Extract schema definitions from KCL content
	 */
	private extractSchemas(content: string): string[] {
		const schemas: string[] = [];
		const lines = content.split("\n");

		for (const line of lines) {
			const trimmed = line.trim();
			if (trimmed.startsWith("schema ")) {
				const schemaMatch = trimmed.match(/schema\s+(\w+)/);
				if (schemaMatch) {
					schemas.push(schemaMatch[1]);
				}
			}
		}

		return schemas;
	}

	/**
	 * Validate KCL file syntax (basic validation)
	 */
	async validateKCLFile(
		filePath: string,
	): Promise<{ valid: boolean; errors: string[] }> {
		const errors: string[] = [];

		try {
			const fileInfo = await this.parseKCLFile(filePath);

			// Check for basic syntax issues
			const lines = fileInfo.content.split("\n");
			for (let i = 0; i < lines.length; i++) {
				const line = lines[i].trim();
				const lineNum = i + 1;

				// Check for unmatched braces (simplified)
				const openBraces = (line.match(/\{/g) || []).length;
				const closeBraces = (line.match(/\}/g) || []).length;

				if (
					openBraces !== closeBraces &&
					!line.endsWith("{") &&
					!line.startsWith("}")
				) {
					errors.push(`Line ${lineNum}: Potential unmatched braces`);
				}

				// Check for invalid characters in schema names
				const schemaMatch = line.match(/schema\s+(\w+)/);
				if (schemaMatch && !/^[A-Z][a-zA-Z0-9]*$/.test(schemaMatch[1])) {
					errors.push(
						`Line ${lineNum}: Schema name '${schemaMatch[1]}' should start with uppercase letter`,
					);
				}
			}
		} catch (error) {
			errors.push(
				`Failed to parse file: ${error instanceof Error ? error.message : String(error)}`,
			);
		}

		return {
			valid: errors.length === 0,
			errors,
		};
	}

	/**
	 * Get all KCL files in a directory
	 */
	async findKCLFiles(directory: string): Promise<string[]> {
		const fullPath = join(this.workspaceRoot, directory);
		const files: string[] = [];

		try {
			const entries = await Array.fromAsync(
				new Bun.Glob("**/*.k").scan({ cwd: fullPath }),
			);

			for (const entry of entries) {
				files.push(join(directory, entry));
			}
		} catch (error) {
			// Directory might not exist or be accessible
		}

		return files;
	}

	/**
	 * Clear schema cache
	 */
	clearCache(): void {
		this.schemaCache.clear();
	}

	/**
	 * Get schema cache statistics
	 */
	getCacheStats(): { size: number; keys: string[] } {
		return {
			size: this.schemaCache.size,
			keys: Array.from(this.schemaCache.keys()),
		};
	}
}

// Export a default file manager instance
export const kclFileManager = new KCLFileManager();
