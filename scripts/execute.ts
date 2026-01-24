import { load, invokeKCLRun } from "@kcl-lang/wasm-lib";
import { basename, dirname, join } from "node:path";
import { cwd } from "node:process";
import { argv } from "bun";

const inst = await load();

export async function execute(entryPath: string = "./main.k") {
	const directory = dirname(entryPath);
	const filename = basename(entryPath);

	const appDir = join(cwd(), directory);
	const mainEntry = join(appDir, filename);

	try {
		return invokeKCLRun(inst, {
			filename,
			source: await Bun.file(mainEntry).text(),
		});
	} catch (error) {
		console.error("KCL Execution failed:", error);
		throw error;
	}
}

const entry = argv[2];

if (!entry) {
	console.error("Error: Please provide an entry file.");
	console.log("Usage: execute <entry>");
	process.exit(1);
}

const result = await execute(entry);
console.log(result);
