from django.urls import path
from .views import health_check, plan_routes

urlpatterns = [
    path("health/", health_check, name="health"),
    path("routes/plan/", plan_routes, name="plan-routes"),
]