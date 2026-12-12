FROM python:3.12-slim

RUN useradd -m -u 1000 app
WORKDIR /home/app
COPY --chown=app requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# The int8 models (intent + FAQ retriever, ~250 MB) come from this repo's GitHub
# release, checked against the hash recorded when they were published.
COPY --chown=app models.url models.sha256 ./
RUN python -c "import hashlib, pathlib, urllib.request, zipfile; \
url = pathlib.Path('models.url').read_text().strip(); \
urllib.request.urlretrieve(url, 'models.zip'); \
digest = hashlib.sha256(pathlib.Path('models.zip').read_bytes()).hexdigest(); \
assert digest == pathlib.Path('models.sha256').read_text().strip(), 'models.zip hash mismatch'; \
zipfile.ZipFile('models.zip').extractall('.'); pathlib.Path('models.zip').unlink()" \
 && chown -R app /home/app

COPY --chown=app . .
USER app
# One malloc arena: measured under a 512 MB limit after 40 calls, 450 MB instead of 486 MB.
ENV PYTHONUNBUFFERED=1 OMP_NUM_THREADS=1 MALLOC_ARENA_MAX=1
# Render sets PORT; 10000 is its default.
CMD ["sh", "-c", "uvicorn app:app --host 0.0.0.0 --port ${PORT:-10000}"]
