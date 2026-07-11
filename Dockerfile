FROM python:3.11-slim

WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1

COPY pyproject.toml README.md ./
COPY aileron ./aileron
RUN pip install --no-cache-dir .

COPY app ./app
COPY scripts ./scripts
COPY data/synthetic ./data/synthetic

EXPOSE 8000
CMD ["uvicorn", "aileron.api:app", "--host", "0.0.0.0", "--port", "8000"]
