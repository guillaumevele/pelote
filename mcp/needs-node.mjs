// Imported first, so that an old Node.js gets a sentence instead of a stack trace.
const [major, minor] = process.versions.node.split('.').map(Number);
if (major < 20 || major === 20 && minor < 19) {
  console.error(`Pelote needs Node.js 20.19 or later. This is ${process.versions.node}.`);
  process.exit(1);
}
