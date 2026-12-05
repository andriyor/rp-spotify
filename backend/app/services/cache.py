"""Look-up results kept in memory and, when given a SQLite file, on disk, so restarts and deploys keep them."""

import json
import sqlite3
import threading
import time
from collections import OrderedDict

# Genius notes and credits grow over time, so a saved answer is looked up again after this long.
MAX_AGE_S = 30 * 24 * 3600
MISS = object()  # "not cached", since None is a valid cached answer ("nothing found")


class Store:
    """One SQLite file shared by every cache, one table row per (kind, key)."""

    def __init__(self, path: str, clock=time.time):
        self.clock = clock
        self.lock = threading.Lock()  # one connection shared by the server's worker threads
        self.db = sqlite3.connect(path, check_same_thread=False)
        self.db.execute(
            "CREATE TABLE IF NOT EXISTS cache (kind TEXT, key TEXT, value TEXT, saved_at REAL, PRIMARY KEY (kind, key))"
        )
        self.db.commit()

    def get(self, kind: str, key: str):
        with self.lock:
            row = self.db.execute(
                "SELECT value, saved_at FROM cache WHERE kind = ? AND key = ?", (kind, key)
            ).fetchone()
        if not row or self.clock() - row[1] > MAX_AGE_S:
            return MISS
        return json.loads(row[0])

    def put(self, kind: str, key: str, value) -> None:
        with self.lock:
            self.db.execute("REPLACE INTO cache VALUES (?, ?, ?, ?)", (kind, key, json.dumps(value), self.clock()))
            self.db.commit()

    def delete(self, kind: str, key: str) -> None:
        with self.lock:
            self.db.execute("DELETE FROM cache WHERE kind = ? AND key = ?", (kind, key))
            self.db.commit()


class Cache:
    """The last `size` answers in memory, backed by the store when there is one."""

    def __init__(self, kind: str, size: int, store: Store | None = None):
        self.kind, self.size, self.store = kind, size, store
        self.memory: OrderedDict[str, object] = OrderedDict()

    def get(self, key: str):
        if key in self.memory:
            self.memory.move_to_end(key)
            return self.memory[key]
        value = self.store.get(self.kind, key) if self.store else MISS
        if value is not MISS:
            self._remember(key, value)
        return value

    def put(self, key: str, value) -> None:
        self._remember(key, value)
        if self.store:
            self.store.put(self.kind, key, value)

    def _remember(self, key: str, value) -> None:
        self.memory[key] = value
        self.memory.move_to_end(key)
        if len(self.memory) > self.size:
            self.memory.popitem(last=False)
