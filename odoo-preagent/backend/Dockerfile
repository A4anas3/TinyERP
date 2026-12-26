FROM python:3.12-slim

WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends \
    libcairo2 libffi8 libgdk-pixbuf-2.0-0 libglib2.0-0 libharfbuzz0b \
    libpango-1.0-0 libpangocairo-1.0-0 libpangoft2-1.0-0 shared-mime-info \
    fonts-dejavu-core fonts-liberation && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
RUN apt-get update && apt-get install -y --no-install-recommends gcc pkg-config libcairo2-dev \
    && pip install --no-cache-dir -r requirements.txt \
    && apt-get purge -y --auto-remove gcc pkg-config libcairo2-dev \
    && rm -rf /var/lib/apt/lists/*

RUN useradd -m -u 1000 user && mkdir -p /app/generated_pdfs/drafts /app/sessions && chown -R user:user /app
USER user
COPY --chown=user . .
EXPOSE 8000
CMD gunicorn main:app --workers 1 --worker-class uvicorn.workers.UvicornWorker --bind 0.0.0.0:${PORT:-8000}
