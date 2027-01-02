# Contributing

**Something does not work?** [Open an issue](https://github.com/guillaumevele/pelote/issues/new/choose). Say what you ran, what Pelote said, and your versions. It is public: leave out the address of the page, which holds a key, and the names of your projects. For a security flaw, [write in private](SECURITY.md).

**An idea?** Say when you needed it. Before a large change, open an issue first, so that we agree before you start.

## Change the code

You need macOS or Linux, and Node.js 20.19 or later. The code is in `mcp`.

```sh
cd mcp
npm ci --ignore-scripts
npm test
node check.mjs
```

To try your copy, run `node pelote.mjs demo --ask` in the same folder.

- Before you correct a bug, add a test that shows it.
- The rules that never change are in [AGENTS.md](AGENTS.md#extend-the-server): Pelote never answers for the person, a hook never blocks a tool, and nothing leaves the computer by itself.
- In tests, logs and pictures, use made-up projects, never your own.

The code is under the [Apache License 2.0](LICENSE), and so is what you contribute. The name, the cat and the artwork are [not covered by it](ARTWORK.md).
