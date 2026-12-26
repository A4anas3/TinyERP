import os
import socket
import sys
import warnings
from pathlib import Path

from dotenv import load_dotenv

PROJECT_ROOT = Path(__file__).resolve().parent.parent
load_dotenv(PROJECT_ROOT / "litellm" / ".env")
load_dotenv(PROJECT_ROOT / "AiAnalysis" / ".env")

os.environ["PYTHONIOENCODING"] = "utf-8"
os.environ["LITELLM_TELEMETRY"] = "False"
os.environ["STORE_MODEL_IN_DB"] = "True"
os.environ.setdefault("EXPERIMENTAL_UI_LOGIN", "True")
os.environ.setdefault("LITELLM_MASTER_KEY", "sk-litellm-master-key")
os.environ.setdefault("UI_USERNAME", "admin")
os.environ.setdefault("UI_PASSWORD", "admin")
warnings.filterwarnings("ignore", category=FutureWarning)

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")

original_getaddrinfo = socket.getaddrinfo


def getaddrinfo_ipv4(host, port, family=0, type=0, proto=0, flags=0):
    if host and isinstance(host, str) and host not in ("localhost", "127.0.0.1", "::1"):
        if family == 0 or family == socket.AF_UNSPEC:
            family = socket.AF_INET
    return original_getaddrinfo(host, port, family, type, proto, flags)


socket.getaddrinfo = getaddrinfo_ipv4

config_path = Path(__file__).with_name("config.yaml")
sys.argv = [
    "litellm",
    "--config",
    str(config_path),
    "--port",
    "4001",
    "--host",
    "127.0.0.1",
]


def set_prisma_engine(prisma_client, engine):
    prisma_client._engine = engine


if __name__ == "__main__":
    import prisma._builder
    from litellm.proxy.db.prisma_client import PrismaWrapper
    from litellm import run_server

    # LiteLLM's UI session and Prisma 0.15 compatibility both use local auth paths.
    sys.modules.setdefault("prisma.builder", prisma._builder)
    PrismaWrapper._write_engine = staticmethod(set_prisma_engine)

    print("Starting LiteLLM proxy")
    print(f"Config: {config_path}")
    print("Proxy URL: http://localhost:4001")
    print("Dashboard UI: http://localhost:4001/ui")
    sys.stdout.flush()
    run_server()
