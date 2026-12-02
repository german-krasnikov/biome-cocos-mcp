"""Keep local Creator settings out of isolated tests and their subprocesses."""

import os

import pytest


@pytest.fixture(autouse=True)
def isolate_cocos_environment(request: pytest.FixtureRequest, monkeypatch: pytest.MonkeyPatch) -> None:
    if request.node.get_closest_marker("live") is None:
        for name in tuple(os.environ):
            if name.startswith("COCOS_MCP_"):
                monkeypatch.delenv(name)
