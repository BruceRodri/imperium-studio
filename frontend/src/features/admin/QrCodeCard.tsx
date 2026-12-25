import { useEffect, useMemo, useState } from 'react'
import { Check, Copy, Download, QrCode } from 'lucide-react'
import QRCode from 'qrcode'

type QrCodeCardProps = {
  title: string
  description: string
  path: string
  filename: string
  imageAlt: string
}

export function QrCodeCard({ title, description, path, filename, imageAlt }: QrCodeCardProps) {
  const shareUrl = useMemo(() => new URL(path, window.location.origin).toString(), [path])
  const [imageUrl, setImageUrl] = useState('')
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    let active = true
    setImageUrl('')
    setError('')
    void QRCode.toDataURL(shareUrl, {
      errorCorrectionLevel: 'H',
      margin: 2,
      width: 360,
      color: { dark: '#202322', light: '#ffffff' },
    }).then(url => {
      if (active) setImageUrl(url)
    }).catch(() => {
      if (active) setError('No se pudo generar el código QR. Vuelve a cargar la página.')
    })
    return () => { active = false }
  }, [shareUrl])

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(shareUrl)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2200)
    } catch {
      setError('No se pudo copiar el enlace. Puedes seleccionarlo y copiarlo manualmente.')
    }
  }

  return (
    <article className="panel-card settings-card share-qr-card">
      <div className="module-icon"><QrCode size={20}/></div>
      <h2>{title}</h2>
      <p>{description}</p>
      {imageUrl ? <img className="share-qr-image" src={imageUrl} alt={imageAlt}/> : <div className="share-qr-placeholder" role="status">{error || 'Generando código QR…'}</div>}
      <a className="share-qr-link" href={shareUrl} target="_blank" rel="noreferrer">{shareUrl}</a>
      <div className="share-qr-actions">
        <a className="button button-dark" href={imageUrl || undefined} download={filename} aria-disabled={!imageUrl}>
          <Download size={15}/>Descargar QR
        </a>
        <button className="button button-light" type="button" onClick={() => void copyLink()}>
          {copied ? <Check size={15}/> : <Copy size={15}/>} {copied ? 'Enlace copiado' : 'Copiar enlace'}
        </button>
      </div>
      {error && imageUrl && <small className="share-qr-error" role="alert">{error}</small>}
    </article>
  )
}
