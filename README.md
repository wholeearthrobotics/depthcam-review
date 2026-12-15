# DepthCam Review

A Vite site for checking DepthCam deliveries. Open a local capture folder, compare color photos with depth maps, and accept or reject each capture. Rejections require a reason. **Export review CSV** includes every capture, including those still pending.

Photos stay on the reviewer's device. The website has no upload endpoint, analytics, or access to R2. Decisions are saved in that browser; reopen the same folder to resume. Export the CSV to share results or keep a backup.

## Folder formats

- DepthCam capture directories containing `rgb.jpg` and, if available, `depth_color.png` or `depth.png`.
- Preview files named `<capture-id>-rgb.jpg` and `<capture-id>-depth.jpg`.
- A folder of ordinary JPEG, PNG, or WebP photos without depth.

The site ignores RAW captures and JSON metadata. For reviewing focus or small details, open a folder with the original RGB photos rather than resized previews. The demo contains drawn illustrations.

With focus inside the review panel, use **← / →** to move through the current filter, **A** to accept, or **R** to reject. Notes are saved when you choose a decision.

## Development

```sh
npm ci
npm run dev
npm run build
```

Deploy the static build to Cloudflare Workers using an authorized account:

```sh
CLOUDFLARE_ACCOUNT_ID=<account-id> npm run deploy
```
