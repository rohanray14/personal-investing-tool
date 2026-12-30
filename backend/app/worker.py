from celery import Celery

from app.core.config import settings

celery_app = Celery(
    "investing_tool",
    broker=settings.redis_url,
    backend=settings.redis_url,
)

celery_app.conf.update(
    task_serializer="json",
    accept_content=["json"],
    result_serializer="json",
    timezone="UTC",
    enable_utc=True,
    task_track_started=True,
    task_default_queue="default",
)

celery_app.autodiscover_tasks(["app.tasks"])
