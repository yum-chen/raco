import { load, invokeKCLFmt } from "@kcl-lang/wasm-lib";
import { basename, dirname, join } from "node:path";
import { cwd } from "node:process";
import { argv, file, Glob, write } from "bun";

const inst = await load();

export async function format(entryPath: string = "./main.k") {
	const directory = dirname(entryPath);
	const filename = basename(entryPath);

	const appDir = join(cwd(), directory);
	const mainEntry = join(appDir, filename);

	// If given a directory, use Glob to match all KCL source files
	if (!(await file(mainEntry).exists())) {
		const glob = new Glob("**/*.{k,kcl}");
		for (const file of glob.scanSync(mainEntry)) {
			format(file);
		}
		return;
	}

	try {
		const original = await Bun.file(mainEntry).text();
		const formatted = invokeKCLFmt(inst, { source: original });
		if (original !== formatted) {
			console.log(`Fixed ${mainEntry}`);

			await write(mainEntry, formatted);
		}
	} catch (error) {
		console.error("KCL Execution failed:", error);
		throw error;
	}
}

await format(argv[2] || ".");
