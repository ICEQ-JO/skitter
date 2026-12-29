import '@fontsource-variable/onest'
import './style.css'
import './gallery.css'
import { createRoot } from 'react-dom/client'

const lines = import.meta.glob('../../gallery/*/line.txt', { query: '?raw', import: 'default', eager: true })
const pictures = import.meta.glob('../../gallery/*/picture.png', { query: '?url', import: 'default', eager: true })
const files = import.meta.glob('../../gallery/*/canvas.html', { query: '?url', import: 'default', eager: true })

const name = (file: string) => file.split('/').at(-2) ?? ''
const entries = Object.entries(lines).flatMap(([file, line]) => {
  const picture = pictures[file.replace('line.txt', 'picture.png')]
  const canvas = files[file.replace('line.txt', 'canvas.html')]
  const text = String(line).trim()
  return picture && canvas && text ? [{ id: name(file), line: text, picture: String(picture), canvas: String(canvas) }] : []
}).sort((a, b) => a.id.localeCompare(b.id))

createRoot(document.getElementById('list')!).render(
  <>
    <h1>Gallery</h1>
    <p className="fine">Canvases you can open in Skitter.</p>
    <ul className="shelf">
      {entries.map((e) => (
        <li key={e.id}>
          <img src={e.picture} alt="" />
          <p>{e.line}</p>
          <a className="line" href={e.canvas}>Open the file</a>
        </li>
      ))}
    </ul>
  </>,
)
