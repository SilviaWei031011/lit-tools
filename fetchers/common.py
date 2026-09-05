"""Bounded HTTP requests and explicit, non-secret source errors."""
import os
import time
import requests

class SourceError(RuntimeError):
    def __init__(self, source, message, partial=None):
        super().__init__(f"{source}: {message}")
        self.source = source
        self.partial = partial or []

def get_json(url, *, params, source, headers=None):
    req_headers = {"User-Agent": "LitTools/0.2 (bibliographic research)", **(headers or {})}
    for attempt in range(2):
        try:
            response = requests.get(url, params=params, headers=req_headers, timeout=(5, 20))
            if response.status_code in (429, 503) and attempt == 0:
                try:
                    wait = float(response.headers.get("Retry-After", "2"))
                except ValueError:
                    wait = 2
                if wait > 10:
                    raise SourceError(source, "服务繁忙，请稍后重试")
                time.sleep(max(1, wait))
                continue
            response.raise_for_status()
            data = response.json()
            if not isinstance(data, dict):
                raise ValueError("Expected an object")
            return data
        except requests.RequestException as exc:
            status = getattr(getattr(exc, "response", None), "status_code", None)
            raise SourceError(source, f"请求失败（HTTP {status}）" if status else "连接超时或网络不可用") from None
        except ValueError:
            raise SourceError(source, "数据格式异常") from None
    raise SourceError(source, "服务繁忙，请稍后重试")

def validate(query, limit):
    if not isinstance(query, str) or not 1 <= len(query.strip()) <= 200:
        raise ValueError("检索词须为 1–200 个字符")
    if not isinstance(limit, int) or isinstance(limit, bool) or not 1 <= limit <= 500:
        raise ValueError("结果条数须为 1–500 的整数")
    return query.strip()

def auth_headers(env_name):
    key = os.environ.get(env_name, "").strip()
    return {"Authorization": f"Bearer {key}"} if key else {}


def records_field(data, key, source, partial=None):
    if not isinstance(data, dict) or not isinstance(data.get(key), list):
        raise SourceError(source, "Invalid response schema", partial)
    if any(not isinstance(item, dict) for item in data[key]):
        raise SourceError(source, "Invalid record schema", partial)
    return data[key]
