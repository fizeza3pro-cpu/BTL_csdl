import asyncio
import logging
from datetime import UTC, datetime, timedelta

from ..config import CLEANUP_ENABLED, CLEANUP_UTC_HOUR
from ..db import rows
from .storage import purge_storage

log = logging.getLogger(__name__)


def run_cleanup():
    """Run the SQL retention procedure, then remove its returned storage keys."""
    keys = rows("usp_DonDep_TuDong")
    purge_storage(keys)
    log.info("Automatic document cleanup completed; removed %d storage objects", len(keys))
    return len(keys)


async def cleanup_loop():
    while True:
        now = datetime.now(UTC)
        next_run = now.replace(hour=CLEANUP_UTC_HOUR, minute=0, second=0, microsecond=0)
        if next_run <= now:
            next_run += timedelta(days=1)
        await asyncio.sleep((next_run - now).total_seconds())
        try:
            await asyncio.to_thread(run_cleanup)
        except Exception:
            log.exception("Automatic document cleanup failed")


async def start_cleanup_worker(app):
    if not CLEANUP_ENABLED:
        return
    task = asyncio.create_task(cleanup_loop(), name="daily-document-cleanup")
    app.state.cleanup_task = task


async def stop_cleanup_worker(app):
    task = getattr(app.state, "cleanup_task", None)
    if task is None:
        return
    task.cancel()
    try:
        await task
    except asyncio.CancelledError:
        pass
