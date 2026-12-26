# AptLLM brand kit

Use mark.svg for the three-stripe symbol and micro.svg for compact layouts. Below 40 pixels use the square favicon.svg or the matching PNG. The avatar has extra room for circular crops. Keep the arch, proportions and spacing intact.

Use lockup.svg on light backgrounds and lockup-dark.svg on dark surfaces. Both include custom outlined lettering. Standalone wordmark.svg contains only the lettering. The -black and -white SVG variants support single-color printing. Transparent assets have no background.

- Turquoise #00D9B0
- Midnight #060B1A

The paths in build.mjs are the source of truth. Run node brand/build.mjs from this repository with Node.js, librsvg and ImageMagick installed. Copy avatar.png to ../aptllm.png relative to this directory for the legacy site URL. Check the small icons at native size and compare the lockups against both backgrounds. Keep the public profile, organization avatar and application assets in sync when updating the geometry.
