"""Read a Relay v1 snapshot using the Python standard library."""
import json
from urllib.request import HTTPRedirectHandler, Request, build_opener


class _NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def snapshots(base: str, secret: str) -> list[dict]:
    request = Request(base.rstrip("/") + "/snapshot",
                      headers={"Authorization": "Bearer " + secret})
    with build_opener(_NoRedirect).open(request, timeout=15) as result:
        return json.load(result)
