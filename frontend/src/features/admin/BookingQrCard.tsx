import { useEffect, useMemo, useState } from 'react'
import { Check, Copy, Download, QrCode } from 'lucide-react'
import QRCode from 'qrcode'

export function BookingQrCard({ branchId }: { branchId: string }) {
  const bookingUrl = useMemo(() => new URL(`/reservar/${branchId}`, window.location.origin).toString(), [branchId])
  const [imageUrl, setImageUrl] = useState('')
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    let active = true
    setImageUrl('')
    setError('')
    void QRCode.toDataURL(bookingUrl, {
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
  }, [bookingUrl])

  async function copyBookingLink() {
    try {
      await navigator.clipboard.writeText(bookingUrl)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2200)
    } catch {
      setError('No se pudo copiar el enlace. Puedes seleccionarlo y copiarlo manualmente.')
    }
  }

  return (
    <article className="panel-card settings-card booking-qr-card">
      <div className="module-icon"><QrCode size={20}/></div>
      <h2>QR para reservar</h2>
      <p>Compártelo o imprímelo para que tus clientes abran directamente las reservas.</p>
      {imageUrl ? <img className="booking-qr-image" src={imageUrl} alt="Código QR para abrir las reservas de Mercier Barberi"/> : <div className="booking-qr-placeholder" role="status">{error || 'Generando código QR…'}</div>}
      <a className="booking-qr-link" href={bookingUrl} target="_blank" rel="noreferrer">{bookingUrl}</a>
      <div className="booking-qr-actions">
        <a className="button button-dark" href={imageUrl || undefined} download="mercier-barberi-reservas.png" aria-disabled={!imageUrl}>
          <Download size={15}/>Descargar QR
        </a>
        <button className="button button-light" type="button" onClick={() => void copyBookingLink()}>
          {copied ? <Check size={15}/> : <Copy size={15}/>} {copied ? 'Enlace copiado' : 'Copiar enlace'}
        </button>
      </div>
      {error && imageUrl && <small className="booking-qr-error" role="alert">{error}</small>}
    </article>
  )
}
