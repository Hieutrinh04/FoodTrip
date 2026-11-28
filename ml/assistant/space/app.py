"""FoodTrip assistant on a Hugging Face Space (Docker SDK).

POST /predict {"text": "..."} → {"intent", "confidence", "intents", "slots", "tokens", "ms"}
POST /answer  {"text": "..."} → {"hits": [{"id", "score"}], "threshold", "ms"}   (when the retriever is present)
GET  /        → {"ok": true, "intents": N, "retriever": bool}

Both POSTs need  Authorization: Bearer <ASSISTANT_TOKEN>. Only FoodTrip's Edge
Function `assistant` calls them. The models read the message and find the
closest FAQ entry; the answer itself is FoodTrip's text, not generated here.
"""
import hashlib
import hmac
import os
import time
from pathlib import Path

from fastapi import FastAPI, Header, HTTPException
from pydantic import BaseModel, Field

from assistant_infer import Assistant, Retriever

# Either the token itself (a host secret, e.g. on a Hugging Face Space) or only its
# SHA-256 (a file in the image, for hosts deployed from a public repo: the hash of a
# long random token reveals nothing, and no secret has to be typed into the host).
TOKEN = os.environ.get('ASSISTANT_TOKEN', '')
TOKEN_SHA256 = os.environ.get('ASSISTANT_TOKEN_SHA256', '') or (Path('token.sha256').read_text().strip() if Path('token.sha256').exists() else '')
if not TOKEN and len(TOKEN_SHA256) != 64:
    raise SystemExit('Set the ASSISTANT_TOKEN secret (or ship token.sha256)')

model = Assistant('model')
# The answer retriever is optional: a Space can serve the intent model alone.
retriever = Retriever('retriever', 'faq_entries.jsonl') if Path('retriever/retriever.onnx').exists() else None
app = FastAPI(title='FoodTrip assistant', docs_url=None, redoc_url=None)


class Message(BaseModel):
    text: str = Field(min_length=1, max_length=600)


def authorise(header):
    given = header.removeprefix('Bearer ').strip()
    ok = hmac.compare_digest(given, TOKEN) if TOKEN else hmac.compare_digest(hashlib.sha256(given.encode()).hexdigest(), TOKEN_SHA256)
    if not given or not ok:
        raise HTTPException(status_code=401, detail='unauthorized')


@app.get('/')
def health():
    return {'ok': True, 'intents': len(model.intents), 'retriever': retriever is not None}


@app.post('/predict')
def predict(message: Message, authorization: str = Header(default='')):
    authorise(authorization)
    started = time.perf_counter()
    result = model.predict(message.text)
    result['ms'] = round((time.perf_counter() - started) * 1000)
    return result


@app.post('/answer')
def answer(message: Message, authorization: str = Header(default='')):
    authorise(authorization)
    if retriever is None:
        raise HTTPException(status_code=404, detail='no retriever')
    started = time.perf_counter()
    result = retriever.answer(message.text)
    result['ms'] = round((time.perf_counter() - started) * 1000)
    return result
