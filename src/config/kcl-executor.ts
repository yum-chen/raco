/**
 * KCL Execution utility for testing
 * Separate from the CLI script to avoid side effects
 */

import { load, invokeKCLRun } from "@kcl-lang/wasm-lib";
import { basename, dirname, join } from "node:path";
import { cwd } from "node:process";

let kclInstance: any = null;

export async function executeKCL(entryPath: string): Promise<string> {
	// Initialize KCL instance if not already done
	if (!kclInstance) {
		kclInstance = await load();
	}

	try {
		const source = await Bun.file(entryPath).text();
		const filename = basename(entryPath);

		return invokeKCLRun(kclInstance, {
			filename,
			source,
		});
	} catch (error) {
		throw new Error(`KCL Execution failed: ${error}`);
	}
}
