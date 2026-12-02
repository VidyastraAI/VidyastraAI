"""Worker-wide inference settings, bounded response caching, and measured token use."""
import hashlib
import json
import threading
import time
from collections import OrderedDict
from pathlib import Path


class RuntimeControls:
    def __init__(self, path):
        self.path = path
        self.lock = threading.RLock()
        self.settings = {"cacheResponses": True, "fallbackToPro": True}
        if path.is_file():
            saved = json.loads(path.read_text(encoding="utf-8"))
            self.settings.update({k: saved[k] for k in self.settings if isinstance(saved.get(k), bool)})
        self.cache = OrderedDict()
        self.epoch = 0
        self.tokens = 0
        self.calls = {"gemini": 0, "local": 0, "whisper": 0}

    def snapshot(self):
        with self.lock:
            return {**self.settings, "tokensUsed": self.tokens, "cacheEntries": len(self.cache), "calls": dict(self.calls)}

    def update(self, changes):
        with self.lock:
            values = {**self.settings, **changes}
            self.path.parent.mkdir(parents=True, exist_ok=True)
            temporary = self.path.with_suffix(".tmp")
            temporary.write_text(json.dumps(values), encoding="utf-8")
            temporary.replace(self.path)
            self.settings = values
            self.clear()
            return self.snapshot()

    def clear(self):
        with self.lock:
            count = len(self.cache)
            self.cache.clear()
            self.epoch += 1
            return count

    def record_call(self, engine, count=0):
        with self.lock:
            self.calls[engine] += 1
            self.tokens += count or 0

    def generate(self, key_fields, generate):
        key = hashlib.sha256(repr(key_fields).encode("utf-8")).digest()
        with self.lock:
            epoch = self.epoch
            entry = self.cache.get(key)
            if entry and entry[0] > time.monotonic():
                self.cache.move_to_end(key)
                return entry[1]
        value = generate()
        with self.lock:
            if self.settings["cacheResponses"] and self.epoch == epoch and len(value) <= 32768:
                self.cache[key] = (time.monotonic() + 900, value)
                self.cache.move_to_end(key)
                while len(self.cache) > 128:
                    self.cache.popitem(last=False)
        return value


runtime = RuntimeControls(Path(__file__).resolve().parents[1] / "outputs" / "admin-runtime.json")
