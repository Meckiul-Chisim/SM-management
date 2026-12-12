import { useEffect, useState } from 'react'
import { ExternalLink, ImagePlus, Upload } from 'lucide-react'
import Button from '../ui/Button.jsx'
import Modal from '../ui/Modal.jsx'

function YouTubeThumbnailModal({ post, busy, onSave, onClose }) {
  const [file, setFile] = useState(null)
  const [selectedPreview, setSelectedPreview] = useState('')
  useEffect(() => {\n    if (!file) { setSelectedPreview(''); return undefined }\n    const url = URL.createObjectURL(file)\n    setSelectedPreview(url)\n    return () => URL.revokeObjectURL(url)\n  }, [file])
  const videoId = post.youtube.videoId
  const previewUrl = post.youtube.thumbnailUrl || `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`
  const studioUrl = `https://studio.youtube.com/video/${encodeURIComponent(videoId)}/edit`

  function submit(event) {
    event.preventDefault()
    if (file && !busy) onSave(file)
  }

  return (
    <Modal
      title="Manage YouTube thumbnail"
      description="Upload a custom image or open YouTube Studio to switch back to an automatically generated thumbnail."
      onClose={onClose}
      wide
      dismissOnBackdrop={!busy}
    >
      <div className="grid gap-5 sm:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <div className="min-w-0">
          <div className="overflow-hidden rounded-xl border border-line bg-surface">
            <img
              src={selectedPreview || previewUrl}
              alt="Current YouTube video thumbnail"
              className="aspect-video w-full object-cover"
              onError={(event) => { event.currentTarget.style.visibility = 'hidden' }}
            />
          </div>
          <p className="mt-2 text-xs text-muted">Current thumbnail preview. YouTube may take a short time to display an update everywhere.</p>
        </div>
        <form onSubmit={submit} className="flex flex-col gap-3">
          <div>
            <h3 className="text-sm font-semibold text-ink">Apply or replace</h3>
            <p className="mt-1 text-sm leading-5 text-muted">Choose a JPG or PNG image. Uploading it will replace the current custom thumbnail on YouTube.</p>
          </div>
          <label className="flex min-h-28 cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-line bg-surface px-4 py-5 text-center hover:border-brand-700">
            <ImagePlus size={22} aria-hidden="true" className="text-muted" />
            <span className="text-sm font-medium text-ink">{file ? file.name : 'Choose thumbnail image'}</span>
            <span className="text-xs text-muted">JPG or PNG · up to 50 MB</span>
            <input
              type="file"
              accept="image/jpeg,image/png,.jpg,.jpeg,.png"
              className="sr-only"
              onChange={(event) => setFile(event.target.files?.[0] || null)}
              disabled={busy}
            />
          </label>
          <Button type="submit" disabled={!file || busy}>
            <Upload size={15} aria-hidden="true" /> {busy ? 'Uploading…' : 'Apply thumbnail'}
          </Button>
          <div className="my-1 border-t border-line" />
          <div>
            <h3 className="text-sm font-semibold text-ink">Remove custom thumbnail</h3>
            <p className="mt-1 text-xs leading-5 text-muted">YouTube does not provide an API to clear a custom thumbnail. In YouTube Studio, choose one of YouTube's generated thumbnails to replace it.</p>
          </div>
          <a
            href={studioUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-line px-3 text-sm font-medium text-ink hover:bg-surface"
          >
            Open YouTube Studio <ExternalLink size={14} aria-hidden="true" />
          </a>
        </form>
      </div>
    </Modal>
  )
}

export default YouTubeThumbnailModal
