import os, sys, tempfile
os.environ.setdefault("DATA_DIR", tempfile.mkdtemp())
sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))
import pytest
from backend.db import SQLiteStore
from backend.tools import ToolBox

@pytest.fixture
def store():
    return SQLiteStore(":memory:")

@pytest.fixture
def tb(store):
    return ToolBox(store)
