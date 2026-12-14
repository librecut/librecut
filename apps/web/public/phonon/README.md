# Phonon runtime (prebuilt, single-threaded)

`host/loader.js` and `web-single*/phonon_runtime*` are the browser runtime of
[fusor-rs/phonon-wasm](https://github.com/fusor-rs/phonon-wasm) (MIT) with
Gradium's Phonon 31M ([gradium/phonon-31m-en](https://huggingface.co/gradium/phonon-31m-en),
Apache-2.0), copied unmodified from the project's hosted build. Only the
single-threaded builds are vendored: the threaded ones need cross-origin
isolation (COOP/COEP), which this site does not set.

The 46 MB model bundle is not in git. `scripts/fetch-phonon.mjs` downloads it
into `model/` (git-ignored) and re-splits it into parts below Cloudflare's
25 MiB static-asset limit.
