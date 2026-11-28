# FoodTrip assistant — model service (Render)

Reads a FoodTrip chat message for the Edge Function `assistant`:

- `POST /predict`: the intent and slots.
- `POST /answer`: the closest FAQ entries.

Both need `Authorization: Bearer <ASSISTANT_MODEL_TOKEN>`. The service keeps only the
token's SHA-256 (`token.sha256`), so nothing secret lives in this public repo or on Render.

The models are the 2026-11-27 Colab run, shrunk to int8 so the service fits Render's free plan (512 MB):

| | full size | int8 (served) |
|---|---|---|
| Intent, rules first (test / hand-written) | 97.9% / 98.4% | 97.1% / 98.4% |
| FAQ retriever top-1 (held-out) | 78.6% | 73.8% (word matching: 48.5%) |
| Peak memory, both models | — | ~465 MB |

The free plan sleeps after 15 idle minutes and takes about a minute to wake. Meanwhile
FoodTrip answers with its rules, so the user never waits on this service.

Built from `ml/assistant` in the FoodTrip repo (`node scripts/prepare-assistant-render.js`).
