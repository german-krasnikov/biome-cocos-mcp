# Changelog

## [Unreleased]

- Added a Cocos Creator extension with a Status panel, bridge restart, and project-local endpoint discovery.
- Expanded `cocos-mcp` from 11 to 129 tools across editor controls, scene and asset operations, scene assertions, animation, timelines, materials, particles, and serialized UI events.
- Mapped 80 core editor contract members to distinct tools and implemented the 24 infrastructure members in the Python bridge and plugin classes.
- Generated the MCP bindings, editor specifications, tool catalog, and project access policy from pinned Biome DSL inputs.
- Exercised all 129 tools in native Creator and through an MCP SDK stdio session. Added fixture coverage for asset persistence, policy rejections, and batch edits.
- Added eight native 3D tools and a separate Observatory fixture for persistent primitives, camera and light edits, mesh bounds, projection, and triangle picking.
- Made the four-tool compact MCP profile the default. Use `cocos-mcp serve --profile full` for the individual typed tools. The CLI adds filtered discovery, single-tool help, bounded scene trees, and JSON tool calls.
