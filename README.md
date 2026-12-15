# DepthCam Review

A Vite site for checking DepthCam deliveries. It lists the captures in the `depthcam-captures` R2 bucket after Cloudflare Access sign-in. Filter by capture date or device, compare color photos with depth maps, and accept or reject each capture. Rejections require a reason. **Export review CSV** includes every capture in the list, including those still pending.

The Worker streams color and depth images through authenticated read-only endpoints. It does not serve RAW files or capture metadata. Locally selected folders are processed in the browser without uploading files. Decisions are saved in the browser; reopen the same folder or R2 list to resume. Export the CSV to share results or keep a backup.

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

Deploy to Cloudflare Workers using an authorized account. For a different deployment, protect the site's hostname with a Cloudflare Access application, set its team URL and audience in `wrangler.jsonc`, and bind the intended R2 bucket. The Worker checks the Access token before listing or reading images.

```sh
CLOUDFLARE_ACCOUNT_ID=<account-id> npm run deploy
```
