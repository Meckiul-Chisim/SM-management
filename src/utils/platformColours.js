// Colours people already link with each platform, used for small dots and tints only.
// Platforms are labels in this app: nothing here connects to them.
export const PLATFORM_COLOURS = {
  Instagram: '#e1306c',
  Facebook: '#1877f2',
  TikTok: '#fe2c55',
  YouTube: '#ff0000',
  LinkedIn: '#0a66c2',
  X: '#4b5563',
  Pinterest: '#e60023',
}

export const platformColour = (platform) => PLATFORM_COLOURS[platform] || '#2f7a5b'
