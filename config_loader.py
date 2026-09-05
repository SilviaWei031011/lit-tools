"""config_loader

Load project configuration from YAML and provide a typed-ish dictionary.

- Looks for config.yaml at project root (alongside this file).
- If missing, suggests copying config.example.yaml.
- Validates required keys with friendly Chinese error messages.
"""
from __future__ import annotations

from pathlib import Path
from typing import Any, Dict

import yaml
import os

PROJECT_ROOT = Path(__file__).resolve().parent
CONFIG_PATH = Path(os.environ.get("LITTOOLS_CONFIG", str(Path.cwd() / "config.yaml")))
EXAMPLE_PATH = PROJECT_ROOT / "config.example.yaml"


class ConfigError(RuntimeError):
    pass


def _ensure_keys(d: Dict[str, Any], path: list[str]) -> Dict[str, Any]:
    cur = d
    for key in path:
        if not isinstance(cur, dict) or key not in cur:
            dotted = ".".join(path)
            raise ConfigError(f"配置缺失或格式错误：{dotted}. 请检查 {CONFIG_PATH}。")
        cur = cur[key]  # type: ignore[index]
    if not isinstance(cur, dict):
        dotted = ".".join(path)
        raise ConfigError(f"配置项类型错误：{dotted} 应为映射（字典）。")
    return cur


def get_config() -> Dict[str, Any]:
    """Load and validate config.yaml. Returns a structured dict.

    Expected structure:
    llm:
      backend: "local" | "openai" | "deepseek"
      local:
        base_url: str
        model: str
        temperature: float
        max_tokens: int
      openai:
        api_key: str
        base_url: str
        model: str
        temperature: float
        max_tokens: int
      deepseek:
        api_key: str
        base_url: str
        model: str
        temperature: float
        max_tokens: int
    """
    if not CONFIG_PATH.exists():
        msg = (
            f"未找到配置文件：{CONFIG_PATH}.\n"
            f"请复制 {EXAMPLE_PATH.name} 为 {CONFIG_PATH.name} 并按需填写。"
        )
        raise ConfigError(msg)

    try:
        raw = yaml.safe_load(CONFIG_PATH.read_text(encoding="utf-8"))
    except yaml.YAMLError as e:
        raise ConfigError("配置文件解析失败：请检查 YAML 格式。") from None

    if not isinstance(raw, dict):
        raise ConfigError("配置文件格式错误：顶层应为字典（mapping）。")

    llm = raw.get("llm")
    if not isinstance(llm, dict):
        raise ConfigError("配置文件缺少 llm 块或类型错误。")

    backend = llm.get("backend", "local")
    if backend not in ("local", "openai", "deepseek"):
        raise ConfigError(f"不支持的 llm.backend：{backend}. 允许值：local, openai, deepseek。")

    # Validate blocks exist
    local_cfg = _ensure_keys({"llm": llm}, ["llm"])  # reuse
    local_cfg = llm.get("local", {}) if isinstance(llm.get("local"), dict) else {}
    openai_cfg = llm.get("openai", {}) if isinstance(llm.get("openai"), dict) else {}
    deepseek_cfg = llm.get("deepseek", {}) if isinstance(llm.get("deepseek"), dict) else {}

    # Minimal field checks per backend (do not force keys for unused backends)
    def _require(cfg: Dict[str, Any], keys: list[str], name: str) -> None:
        for k in keys:
            if k not in cfg:
                raise ConfigError(f"配置项缺失：llm.{name}.{k}")

    if backend == "local":
        _require(local_cfg, ["base_url", "model"], "local")
    elif backend == "openai":
        _require(openai_cfg, ["api_key", "model"], "openai")
    elif backend == "deepseek":
        _require(deepseek_cfg, ["api_key", "model"], "deepseek")

    return {
        "llm": {
            "backend": backend,
            "local": local_cfg,
            "openai": openai_cfg,
            "deepseek": deepseek_cfg,
        }
    }
