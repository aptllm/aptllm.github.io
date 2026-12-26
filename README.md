# AptLLM public site

[Website](https://aptllm.com/) · [Agent guide](./llms.txt) · [Brand kit](./brand/README.md)

This static site introduces reproducible experiments. Start with the [runner challenges](https://github.com/aptllm/aptllm-runner/blob/main/CHALLENGES.md) or [add a benchmark](https://github.com/aptllm/aptllm-cli). Local evaluation is open to everyone. Hosted workspaces require an invitation.

## Preview and publish

Run `python3 -m http.server 8080 --bind 127.0.0.1` here and open http://127.0.0.1:8080/. Check the quickstart, favicon and brand download. Keep the links in `index.html` and `llms.txt` consistent with the [project directory](https://github.com/aptllm/.github/blob/main/projects.json).

GitHub Pages publishes the root of main. Preserve the custom domain in CNAME. Check the apex and www over HTTPS after publication. Keep credentials and private workspace data out of this repository.
