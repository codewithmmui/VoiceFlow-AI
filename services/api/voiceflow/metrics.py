from collections import defaultdict
from threading import Lock
from time import perf_counter

from fastapi import Request
from fastapi.responses import PlainTextResponse

BUCKETS = (0.025, 0.05, 0.1, 0.25, 0.5, 1, 2, 5, 10, 30, 60, 120, 240)
lock = Lock()
requests: dict[tuple[str, int], int] = defaultdict(int)
observations: dict[str, list[float]] = {}


async def timed_request(request: Request, call_next):
    started = perf_counter()
    response = await call_next(request)
    route = getattr(request.scope.get("route"), "path", None)
    if not isinstance(route, str) or not route.startswith("/api/v1/"):
        return response
    latency = perf_counter() - started
    with lock:
        requests[(route, response.status_code)] += 1
        totals = observations.setdefault(route, [0] * (len(BUCKETS) + 2))
        for index, limit in enumerate(BUCKETS):
            totals[index] += int(latency <= limit)
        totals[-2] += 1
        totals[-1] += latency
    return response


def scrape_metrics():
    lines = [
        "# HELP voiceflow_http_requests_total Completed HTTP requests by API route and status.",
        "# TYPE voiceflow_http_requests_total counter",
    ]
    with lock:
        for (route, status), count in sorted(requests.items()):
            lines.append(f'voiceflow_http_requests_total{{route="{route}",status="{status}"}} {count}')
        lines += [
            "# HELP voiceflow_http_request_duration_seconds HTTP request elapsed time in seconds.",
            "# TYPE voiceflow_http_request_duration_seconds histogram",
        ]
        for route, totals in sorted(observations.items()):
            for limit, count in zip(BUCKETS, totals[:-2], strict=True):
                lines.append(
                    f'voiceflow_http_request_duration_seconds_bucket{{route="{route}",le="{limit}"}} {count}'
                )
            lines += [
                f'voiceflow_http_request_duration_seconds_bucket{{route="{route}",le="+Inf"}} {totals[-2]}',
                f'voiceflow_http_request_duration_seconds_count{{route="{route}"}} {totals[-2]}',
                f'voiceflow_http_request_duration_seconds_sum{{route="{route}"}} {totals[-1]:.6f}',
            ]
    return PlainTextResponse("\n".join(lines) + "\n", media_type="text/plain; version=0.0.4")
