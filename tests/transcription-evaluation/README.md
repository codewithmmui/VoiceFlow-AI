# Speech evaluation protocol

The fixture manifest contains original, synthetic scripts. It does not contain human recordings. Use eSpeak NG with the listed language voices and ffmpeg to generate WAV clips.

```sh
python3 scripts/evaluate_transcription.py generate /tmp/voiceflow-evaluation
```

For each recording, send it through the chosen provider and save an array of objects with fixture `id`, `raw`, `formatted`, and measured `latency_ms` in JSON. Record the provider, model, hardware, and environment alongside the results.

```sh
python3 scripts/evaluate_transcription.py evaluate /path/to/results.json
```

The evaluator reports whitespace-based WER, normalized CER, named-term recall, numeric-token preservation, exact match against explicitly formatted targets, failure rate, language-group WER, and nearest-rank latency. The normalization retains letters, marks, and numbers and collapses punctuation. It treats missing results as failures. Use consenting speakers for accent and noise validation. The synthetic voices are regression fixtures and cannot establish human-accent accuracy or hallucination rates. No provider results have been published.
