"""Verify the application's virtual key without logging credentials or sending a prompt."""

import json
import subprocess
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import HTTPRedirectHandler, ProxyHandler, Request, build_opener


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def register_first_key(client, key, master):
    # Registration requires a one-time opt-in on the production host.
    marker = Path("litellm/.bootstrap-key")
    if not marker.is_file():
        raise SystemExit("Virtual key rejected. Check registration.")
    count = subprocess.check_output([
        "docker", "compose", "exec", "-T", "postgres", "psql", "-U", "litellm",
        "-d", "litellm", "-Atqc", 'SELECT count(*) FROM "LiteLLM_VerificationToken"',
    ], text=True).strip()
    if count != "0":
        raise SystemExit("Virtual key rejected. Check the existing LiteLLM key registry.")
    request = Request(
        "http://127.0.0.1:4001/key/generate",
        data=json.dumps({"key": key, "key_alias": "ssb-python-api"}).encode(),
        headers={"Authorization": f"Bearer {master}", "Content-Type": "application/json"},
    )
    marker.unlink()
    with client.open(request, timeout=15) as response:
        if json.load(response).get("key") != key:
            raise SystemExit("Unexpected virtual key response.")


def check_proxy():
    config = subprocess.check_output(
        ["docker", "compose", "config", "--format", "json"]
    )
    services = json.loads(config)["services"]
    app = services["python-api"]["environment"]
    key = app.get("LITELLM_VIRTUAL_KEY")
    if not key or key == services["litellm"]["environment"]["LITELLM_MASTER_KEY"]:
        raise SystemExit("Configure a dedicated LiteLLM virtual key for python-api.")
    if app.get("LITELLM_PROXY_URL") != "http://litellm:4000/v1":
        raise SystemExit("Check the application's internal LiteLLM URL.")
    request = Request(
        "http://127.0.0.1:4001/v1/models", headers={"Authorization": f"Bearer {key}"}
    )
    client = build_opener(ProxyHandler({}), NoRedirect())
    try:
        try:
            result = client.open(request, timeout=15)
        except HTTPError as exc:
            if exc.code != 401:
                raise
            register_first_key(client, key, services["litellm"]["environment"]["LITELLM_MASTER_KEY"])
            result = client.open(request, timeout=15)
        with result as response:
            if not json.load(response).get("data"):
                raise SystemExit("No LiteLLM models available to python-api.")
    except HTTPError as exc:
        raise SystemExit(
            f"LiteLLM returned HTTP {exc.code}. Check virtual key registration before retrying."
        ) from None
    except URLError:
        raise SystemExit("LiteLLM is unreachable on the local proxy port.") from None


if __name__ == "__main__":
    check_proxy()
