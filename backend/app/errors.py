"""An error the API answers with its own status and message, raised from anywhere in the app."""

from fastapi import Request
from fastapi.responses import JSONResponse


class AppError(Exception):
    def __init__(self, status: int, detail: str):
        super().__init__(detail)
        self.status = status
        self.detail = detail


def app_error_handler(_: Request, e: AppError) -> JSONResponse:
    return JSONResponse({"detail": e.detail}, status_code=e.status)
