"""Bound time on the candidate path, including provider connection setup."""
from concurrent.futures import ThreadPoolExecutor, TimeoutError
from contextvars import ContextVar, copy_context
from threading import BoundedSemaphore
from time import monotonic


# No unbounded backlog if an upstream connection hangs. Only the pure model
# call runs here. It never receives an attempt, session or mutable report.
_workers = ThreadPoolExecutor(max_workers=2, thread_name_prefix="assessment")
_slots = BoundedSemaphore(2)
LIMIT = 3.0
deadline = ContextVar("assessment_deadline",default=None)


def bounded(call, budget=None):
    start = monotonic()
    if budget is None:
        budget = LIMIT
    if deadline.get() is not None:
        budget = min(budget, deadline.get() - start)
    if budget <= 0 or not _slots.acquire(blocking=False):
        return None
    try:
        context = copy_context()
        context.run(deadline.set, start + budget)
        future = _workers.submit(context.run, call)
    except RuntimeError:
        _slots.release()
        return None
    future.add_done_callback(lambda _: _slots.release())
    try:
        return future.result(timeout=max(0, budget - (monotonic() - start)))
    except TimeoutError:
        future.cancel()
        return None
