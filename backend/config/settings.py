from pathlib import Path
import os
from pathlib import Path
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")

SECRET_KEY = os.getenv("DJANGO_SECRET_KEY", "dev-only-fallback-key")
DEBUG = os.getenv("DEBUG", "False").lower() == "true"

ROUTING_API_KEY = os.getenv("ROUTING_API_KEY", "")
WEATHER_API_KEY = os.getenv("WEATHER_API_KEY", "")
GEOCODING_API_KEY = os.getenv("GEOCODING_API_KEY", "")

BASE_DIR = Path(__file__).resolve().parent.parent
SECRET_KEY = "change-this-in-production-via-env-var"
DEBUG = True
ALLOWED_HOSTS = ["*"]

INSTALLED_APPS = [
    "django.contrib.contenttypes",
    "django.contrib.staticfiles",
    "rest_framework",
    "corsheaders",
    "router_api",
]

MIDDLEWARE = [
    "corsheaders.middleware.CorsMiddleware",
    "django.middleware.common.CommonMiddleware",
]

ROOT_URLCONF = "config.urls"
WSGI_APPLICATION = "config.wsgi.application"

DATABASES = {}  # Stateless API; add SQLite/Postgres if saving trip history

CORS_ALLOW_ALL_ORIGINS = True
DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"
STATIC_URL = "static/"

REST_FRAMEWORK = {
    "UNAUTHENTICATED_USER": None,
    "DEFAULT_RENDERER_CLASSES": [
        "rest_framework.renderers.JSONRenderer",
    ],
}
