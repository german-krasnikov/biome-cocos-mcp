# Changelog

## [Unreleased]

- Added a Cocos Creator extension with a Status panel, bridge restart, and project-local endpoint discovery.
- Expanded `cocos-mcp` from 11 to 129 tools across editor controls, scene and asset operations, scene assertions, animation, timelines, materials, particles, and serialized UI events.
- Mapped 80 core editor contract members to distinct tools and implemented the 24 infrastructure members in the Python bridge and plugin classes.
- Generated the MCP bindings, editor specifications, tool catalog, and project access policy from pinned Biome DSL inputs.
- Exercised all 129 tools in native Creator and through an MCP SDK stdio session. Added fixture coverage for asset persistence, policy rejections, and batch edits.
