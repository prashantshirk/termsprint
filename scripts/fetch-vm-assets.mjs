/* Downloads the VM assets the browser needs at runtime into client/public/vm/.
   They are multi-megabyte binaries, so they are gitignored and fetched instead
   of committed. Run automatically via the `prebuild` script; safe to re-run
   (existing files of the right size are left alone). */

import { createWriteStream } from "node:fs";
import { mkdir, stat, copyFile } from "node:fs/promises";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outDir = path.join(root, "client", "public", "vm");

/* Pinned to a commit, not a branch: a Vercel build months from now must fetch
   the same bytes this was tested against, and a v86 state snapshot is only valid
   against matching BIOS/kernel assets. */
const V86_REF = "bbb2a5b4fd44e85d902792f9b93ec3e0d42e1b0f";
const gh = (file) => [
  `https://raw.githubusercontent.com/copy/v86/${V86_REF}/${file}`,
  `https://cdn.jsdelivr.net/gh/copy/v86@${V86_REF}/${file}`,
];

/* `size` is what we tested with. It is a tripwire, not a checksum: without it a
   403 page or a truncated stream lands on disk as a "kernel" and the failure
   surfaces as an unbootable VM in the browser instead of a failed build. */
const downloads = [
  { name: "seabios.bin", urls: gh("bios/seabios.bin"), size: 131072 },
  { name: "vgabios.bin", urls: gh("bios/vgabios.bin"), size: 36352 },
  {
    // Buildroot kernel with an embedded initramfs. Used for the engine spike
    // only: BusyBox lacks shadow-utils, acl and attr, so the real content needs
    // the Alpine image built by scripts/build-vm-image.sh.
    name: "buildroot-bzimage68.bin",
    urls: ["https://i.copy.sh/buildroot-bzimage68.bin"],
    size: 10068480,
  },
];

const copies = [
  { from: path.join(root, "node_modules", "v86", "build", "v86.wasm"), name: "v86.wasm" },
  {
    // Served as a static asset and loaded with a runtime dynamic import rather
    // than bundled. libv86 has guarded `import("node:fs/promises")` calls for
    // its Node path that Vite would try to resolve at build time, and keeping
    // it out of the bundle also means the 350KB only downloads once a learner
    // actually opens a terminal.
    from: path.join(root, "node_modules", "v86", "build", "libv86.mjs"),
    name: "libv86.mjs",
  },
  {
    // Same script the smoke test injects, so there is one copy to keep correct.
    from: path.join(root, "scripts", "vm-agent.sh"),
    name: "agent.sh",
  },
];

const sizeOf = async (file) => {
  try {
    return (await stat(file)).size;
  } catch {
    return -1;
  }
};

const mb = (bytes) => `${(bytes / 1024 / 1024).toFixed(1)} MB`;

await mkdir(outDir, { recursive: true });

for (const { from, name } of copies) {
  const dest = path.join(outDir, name);
  const [srcSize, destSize] = await Promise.all([sizeOf(from), sizeOf(dest)]);
  if (srcSize < 0) throw new Error(`missing ${from}`);
  if (srcSize === destSize) {
    console.log(`  = ${name} (${mb(destSize)})`);
    continue;
  }
  await copyFile(from, dest);
  console.log(`  + ${name} (${mb(srcSize)}) copied from ${path.relative(root, from)}`);
}

for (const { name, urls, size } of downloads) {
  const dest = path.join(outDir, name);
  const existing = await sizeOf(dest);
  if (existing === size) {
    console.log(`  = ${name} (${mb(existing)})`);
    continue;
  }

  let saved = -1;
  const tried = [];
  for (const url of urls) {
    try {
      const res = await fetch(url, { redirect: "follow" });
      if (!res.ok || !res.body) throw new Error(`${res.status} ${res.statusText}`);
      await pipeline(Readable.fromWeb(res.body), createWriteStream(dest));
      saved = await sizeOf(dest);
      if (saved !== size) throw new Error(`got ${mb(saved)}, expected ${mb(size)}`);
      console.log(`  + ${name} (${mb(saved)}) from ${new URL(url).host}`);
      break;
    } catch (error) {
      tried.push(`${new URL(url).host}: ${error.message}`);
      saved = -1;
    }
  }
  if (saved !== size) throw new Error(`could not fetch ${name} — ${tried.join("; ")}`);
}

console.log(`VM assets ready in ${path.relative(root, outDir)}`);
