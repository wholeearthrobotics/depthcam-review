export const captureImages = {
  "rgb.jpg": "image/jpeg",
  "rgb.heic": "image/heic",
  "depth.png": "image/png",
  "depth_color.png": "image/png",
} as const;

export type CaptureImage = keyof typeof captureImages;
export type R2Capture = {
  device: string;
  capture: string;
  rgb: CaptureImage;
  depth?: CaptureImage;
};
