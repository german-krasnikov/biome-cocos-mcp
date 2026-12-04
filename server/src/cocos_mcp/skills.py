"""Installed Cocos Creator batch guide."""

from importlib.resources import files

from biome_mcp.mcp.skills import BatchSkill

BATCH_SKILL = BatchSkill(
    "cocos-batch",
    "Inspect and edit a Cocos Creator scene using execute_batch.",
    files(__package__).joinpath("batch-guide.md").read_text(encoding="utf-8"),
)
