FROM python:3.12-slim
WORKDIR /app
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1
COPY api/requirements.txt /tmp/requirements.txt
RUN pip install --no-cache-dir -r /tmp/requirements.txt
COPY constants.py market_core.py live_data.py research_core.py sec_core.py ./
COPY api/__init__.py api/service.py ./api/
RUN useradd --create-home --uid 10001 alpha
USER alpha
EXPOSE 8080
CMD ["sh","-c","exec uvicorn api.service:app --host 0.0.0.0 --port ${PORT:-8080} --workers 1"]
