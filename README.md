# Pasar Angka

**[Play Pasar Angka](https://indonesian-numbers.gabledmarch8.chatgpt.site)**

Learn Indonesian numbers at a Balinese fruit stall. Hear a price like *delapan ribu lima ratus* and pick **8.500**, or practice saying and writing it yourself. Mixed practice adapts to your accuracy. At the end of a run, you can replay just the numbers you missed.

![A rupiah price question and its answer choices at the Pasar Angka fruit stall](docs/game.jpg)

## Run locally

Run `python3 -m http.server 8000 --directory public` and open `http://localhost:8000`. Pronunciation clips are included. Progress is saved in your browser.

Live microphone transcription uses the hosted Worker, a D1 database, and a server-side `ELEVENLABS_API_KEY`. The public game shares 60 voice starts per UTC day, capped at two minutes each. All other exercises remain available when the limit is reached.

Run the tests with `node --test` on Node.js 24 or later.
